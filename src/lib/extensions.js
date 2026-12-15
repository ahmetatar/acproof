import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FwError } from './core.js';

/**
 * Extensions: what a project adds on top of the core workflow, such as a design system or UI verification.
 *
 * An extension is installed apart from fw, and fw never loads code from the project (the hook runs it and the agent
 * writes the project). Each is a repository `fw-<name>` that is both a Claude Code plugin (its slash commands and
 * skills) and an npm package (its code, for CI). fw finds it only where it is installed:
 *   - Claude Code's installed plugins: `fw-<name>@feature-workflow` in installed_plugins.json, under
 *     CLAUDE_CONFIG_DIR (default ~/.claude);
 *   - an npm install next to fw's own (CI): `fw-<name>` in the node_modules folder holding fw.
 * A project turns one on with `fw ext add <name>`, which writes it into `"extensions"` in config.json with the
 * version installed: every checkout, CI included, must load that version (fw ext packages: what CI installs).
 *
 * Its extension.js exports `api` (the extension API it is written for, API below) and, by default, a function that
 * takes fw's sdk (src/sdk.js) and returns the extension object (every member but name and summary may be left out):
 *   name           its name: the package is fw-<name>
 *   summary        one line for fw ext list
 *   requires       the extensions it builds on; each must be on too
 *   commands       fw commands it adds, the same shape as the core's ({ name, summary, usage, description, options, run })
 *   humanCommands  its commands only a human runs, as typed after `fw` ('design approve'): the hook blocks them in the
 *                  agent's Bash calls, also as the plugin's slash command (`/fw-<name>:design-approve`)
 *   status(project)              { label, state, reasons, ready, next }: ready false holds back fw approve of a
 *                                feature; state 'lock-broken' makes the feature being built lock-broken
 *   protects(project)            { paths, config }: files only fw or a human writes (the hook blocks and puts back
 *                                the agent's writes); config true protects config.json too
 *   lockedMessage(project, rel)  why the agent may not edit one of those paths, and who can change it; null: the core's
 *   locks(project)               [{ label, path, files, dir }]: its lock files, for fw check (a commit changing one
 *                                is a human's; approvals are listed); files: what the lock holds, null when there is
 *                                none; dir: its own folder, not code
 *   gates(project)               [{ command, run() → { code, output } }]: run with the gates on every verification
 *   check(project)               { problems, notes }: fw check without feature ids; problems fail it
 *   specProblems(project, spec, text)  more problems of a spec.md, as fw lint reports them
 *   stop(project, { id, session, done })  the Stop hook on a feature branch, once the core lets the agent stop: why
 *                                it may not yet (a message for the agent), or null. id: the branch's feature; done:
 *                                fw status <id> exits 0. Called on every stop: no network, and it must not trap
 *                                the agent (ask once per commit and session)
 *   waiting(project)             what it waits on that wakes the agent when it ends (fw pr wait on CI), or null: a
 *                                phase run does not move on to the next feature meanwhile
 *   documents      { <kind>: { schema, match(project, rel), problems(project, text) } }: its typed-Markdown documents
 *                  (fw card <kind>, fw lint and the hook after an edit)
 *   notes          { <agent or skill>: text }: what it adds to their instructions (fw notes <name>)
 *   onAdd(project) after fw ext add: what it set up, one line each
 *
 * A project that names an extension not installed here, in another version, one that does not load, or one without
 * what it requires, is an error everywhere (fail closed): its checks are never skipped silently.
 */

/** @typedef {import('./project.js').Project} Project */
/** @typedef {{ name: string, version: string, root: string, from: 'plugin' | 'npm', ext?: any, error?: string }} Installed */

/**
 * The extension API this fw implements: the sdk (src/sdk.js), the extension object's members above and what fw passes
 * them. An extension written for another is refused. Adding to it keeps the version; removing or changing a member is
 * a new one.
 */
export const API = 1;

/** The marketplace the extensions' plugins come from (fw's own). */
export const MARKETPLACE = 'feature-workflow';

/** Where CI installs an extension from: its repository, at the tag of the version a project uses. */
const REPOSITORY = (name) => `ahmetatar/fw-${name}`;

/** An extension's name, and a version a project may pin. */
export const NAME = /^[a-z][a-z0-9-]*$/;
export const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/** fw's own package folder. */
const FW_ROOT = real(fileURLToPath(new URL('../../', import.meta.url)));

/** The functions an extension may define. */
const HOOKS = ['status', 'protects', 'lockedMessage', 'locks', 'gates', 'check', 'specProblems', 'stop', 'onAdd'];

/** Every installed extension, each version found: Installed, with `ext` once it loads or `error`. */
let installed = [];
let loaded = false;

/**
 * Claude Code's file of installed plugins.
 * @returns {string} absolute; under CLAUDE_CONFIG_DIR when it is set
 */
export function installedPluginsFile() {
  return join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'plugins', 'installed_plugins.json');
}

/**
 * The extensions installed here, unloaded: Claude Code's fw-* plugins of fw's marketplace, then the fw-* packages
 * next to fw in node_modules. A folder whose package.json does not name it fw-<name> with a version is left out.
 * @returns {Installed[]}
 */
export function findInstalled() {
  const out = [];
  const add = (name, root, from) => {
    const pkg = readPackage(root);
    if (!pkg || pkg.name !== `fw-${name}` || typeof pkg.version !== 'string' || !existsSync(join(root, 'extension.js'))) return;
    const abs = real(root);
    if (!out.some((i) => i.root === abs)) out.push({ name, version: pkg.version, root: abs, from });
  };
  let plugins = {};
  try {
    plugins = JSON.parse(readFileSync(installedPluginsFile(), 'utf8')).plugins ?? {};
  } catch {
    // no plugins installed, or a file fw cannot read: none from Claude Code
  }
  for (const [key, entries] of Object.entries(plugins)) {
    const m = /^fw-([a-z][a-z0-9-]*)@(.+)$/.exec(key);
    if (!m || m[2] !== MARKETPLACE || !Array.isArray(entries)) continue;
    for (const e of entries) if (typeof e?.installPath === 'string') add(m[1], e.installPath, 'plugin');
  }
  // fw installed by npm (node_modules/feature-workflow): its fw-* neighbours; never a git checkout's neighbours
  const modules = dirname(FW_ROOT);
  if (basename(modules) === 'node_modules') {
    for (const d of safeDir(modules)) {
      const m = /^fw-([a-z][a-z0-9-]*)$/.exec(d);
      if (m) add(m[1], join(modules, d), 'npm');
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Loads every installed extension, once. fw's entry point calls it before any command; everything else reads what it
 * loaded synchronously. An extension that does not load is recorded with its error.
 * @returns {Promise<void>}
 */
export async function loadExtensions() {
  if (loaded) return;
  const { sdk } = await import('../sdk.js'); // here, not at the top: sdk.js imports the modules that import this one
  installed = findInstalled();
  for (const i of installed) {
    try {
      const mod = await import(pathToFileURL(join(i.root, 'extension.js')).href);
      if (mod.api !== API) throw new Error(`it is written for extension API ${JSON.stringify(mod.api)}; this fw has API ${API}`);
      if (typeof mod.default !== 'function') throw new Error('extension.js does not export a function that returns the extension (export default (sdk) => ({ ... }))');
      i.ext = checkExtension(i.name, mod.default(sdk));
    } catch (e) {
      i.error = e.message;
    }
  }
  loaded = true;
}

/**
 * An extension's object, checked against the API. Throws on anything else.
 * @param {string} name its package's name without fw-
 * @param {any} ext
 */
export function checkExtension(name, ext) {
  if (!ext || typeof ext !== 'object') throw new Error('its function does not return an extension object ({ name, summary, ... })');
  if (ext.name !== name) throw new Error(`its name is ${JSON.stringify(ext.name)}, not its package's name fw-${name}`);
  for (const hook of HOOKS) {
    if (ext[hook] !== undefined && typeof ext[hook] !== 'function') throw new Error(`${hook} is not a function`);
  }
  for (const list of ['requires', 'commands', 'humanCommands']) {
    if (ext[list] !== undefined && !Array.isArray(ext[list])) throw new Error(`${list} is not a list`);
  }
  for (const c of ext.commands ?? []) {
    if (!c?.name || typeof c.run !== 'function') throw new Error('a command has no name or run');
  }
  for (const h of ext.humanCommands ?? []) {
    if (!(ext.commands ?? []).some((c) => h === c.name || h.startsWith(`${c.name} `))) throw new Error(`human command "${h}" is not one of its commands`);
  }
  return Object.freeze({ requires: [], commands: [], humanCommands: [], documents: {}, notes: {}, ...ext });
}

/** Throws unless loadExtensions ran: a missed call would make every extension look off (fail open). */
function requireLoaded() {
  if (!loaded) throw new Error('internal: the extensions are not loaded (await loadExtensions() first)');
}

/**
 * Every installed extension, each version found.
 * @returns {Installed[]} sorted by name
 */
export function installedExtensions() {
  requireLoaded();
  return installed;
}

/**
 * Every installed extension that loaded, whether a project turns it on or not (one per version found).
 * @returns {Array<any>} sorted by name
 */
export function allExtensions() {
  return installedExtensions().filter((i) => i.ext).map((i) => i.ext);
}

/**
 * The folders of the installed extensions, for the hook to protect (harness.js).
 * @returns {Array<{ root: string, checkout: boolean }>} checkout: a git checkout (its developer's)
 */
export function extensionRoots() {
  if (!loaded) return [];
  return installed.map((i) => ({ root: i.root, checkout: existsSync(join(i.root, '.git')) }));
}

/**
 * What CI installs for an extension at a version: its repository at that version's tag.
 * @param {string} name
 * @param {string} version
 * @returns {string} an npm install spec
 */
export function packageSpec(name, version) {
  return `github:${REPOSITORY(name)}#v${version}`;
}

/**
 * How to install an extension, in Claude Code and elsewhere.
 * @param {string} name
 * @param {string} version
 * @returns {string}
 */
export function installHint(name, version) {
  return `in Claude Code, /plugin install ${pluginName(name)}@${MARKETPLACE} (at ${version}); elsewhere (CI), npm install -g ${packageSpec(name, version)}`;
}

/**
 * The extensions the project turns on, each checked: installed here in the version config.json names, it loads, what
 * it requires is on too. Throws an FwError otherwise, so no command runs without an extension's checks. Cached on the
 * project.
 * @param {Project} project
 * @returns {Array<any>} sorted by name
 */
export function enabledExtensions(project) {
  if (project.loadedExtensions) return project.loadedExtensions;
  requireLoaded();
  const names = project.extensionNames;
  const out = names.map((name) => {
    const version = project.extensionConfig(name).version;
    if (typeof version !== 'string' || !VERSION.test(version)) {
      throw new FwError(`"extensions"."${name}" in .feature-workflow/config.json has no "version" (such as "1.0.0"): fw ext add ${name} writes the one installed here, or ask the human to fix config.json.`);
    }
    const found = installed.filter((i) => i.name === name);
    const match = found.find((i) => i.version === version);
    if (!match) {
      const have = found.length ? `only ${found.map((i) => i.version).join(', ')} is installed here` : 'it is not installed here';
      throw new FwError(`this project uses the ${name} extension ${version} (.feature-workflow/config.json), and ${have}. Install it: ${installHint(name, version)}.`);
    }
    if (match.error) throw new FwError(`the ${name} extension ${version} this project uses does not load (${match.root}): ${match.error}`);
    for (const r of match.ext.requires) {
      if (!names.includes(r)) throw new FwError(`the ${name} extension needs the ${r} extension: fw ext add ${r}`);
    }
    return match.ext;
  });
  project.loadedExtensions = out;
  return out;
}

/**
 * The extensions that define `hook`, with the project's.
 * @param {Project} project
 * @param {string} hook a member of the extension object
 * @returns {Array<any>}
 */
export function withHook(project, hook) {
  return enabledExtensions(project).filter((e) => e[hook]);
}

/**
 * The extensions' states, for fw status, fw next and fw approve.
 * @param {Project} project
 * @returns {Array<{ name: string, label: string, state: string, reasons: string[], ready: boolean, next: string }>}
 */
export function extensionStates(project) {
  return withHook(project, 'status').map((e) => ({ name: e.name, ...e.status(project) }));
}

/**
 * Why the extensions' locked files make the project lock-broken.
 * @param {Project} project
 * @returns {string[]}
 */
export function extensionLockProblems(project) {
  return extensionStates(project).filter((s) => s.state === 'lock-broken').flatMap((s) => s.reasons);
}

/**
 * The extensions' gates, run with config.json's on every verification.
 * @param {Project} project
 * @returns {Array<{ command: string, run: () => { code: number, output: string } }>}
 */
export function extensionGates(project) {
  return withHook(project, 'gates').flatMap((e) => e.gates(project));
}

/**
 * The extensions' lock files, for fw check.
 * @param {Project} project
 * @returns {Array<{ label: string, path: string, files: Record<string, string> | null, dir: string | null }>}
 */
export function extensionLocks(project) {
  return withHook(project, 'locks').flatMap((e) => e.locks(project));
}

/**
 * Every command only a human runs, of the core and of every extension installed (on or not: the hook blocks them before
 * a project could turn one on), as `{ words, slash, plugin }`: `design approve`, `design-approve`, `fw-design`.
 * @param {string[]} core the core's human commands
 * @returns {Array<{ words: string, slash: string, plugin: string }>}
 */
export function humanCommands(core) {
  const out = core.map((c) => ({ words: c, slash: c.replaceAll(' ', '-'), plugin: MARKETPLACE }));
  for (const e of allExtensions()) {
    for (const c of e.humanCommands) {
      if (!out.some((o) => o.words === c)) out.push({ words: c, slash: c.replaceAll(' ', '-'), plugin: pluginName(e.name) });
    }
  }
  return out;
}

/**
 * The Claude Code plugin that carries an extension's slash commands and skills.
 * @param {string} name the extension's name
 * @returns {string}
 */
export function pluginName(name) {
  return `fw-${name}`;
}

/** package.json of the folder, or null. */
function readPackage(root) {
  try {
    return JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
}

/** The names in a folder, or none. */
function safeDir(dir) {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

/** The real path, or the resolved one when it does not exist. */
function real(p) {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
}
