import { readFileSync, writeFileSync } from 'node:fs';
import { protectedPaths } from '../lib/approval.js';
import { correctionsNote } from '../lib/calibration.js';
import { EXIT, AcproofError, UsageError, bullets, print, table } from '../lib/core.js';
import {
  MARKETPLACE, NAME, VERSION, allExtensions, installHint, installedExtensions, packageSpec, pluginName,
} from '../lib/extensions.js';
import { recordWrites } from '../lib/guard.js';
import { CONFIG_FILE, Project, findProject, loadProject } from '../lib/project.js';

/**
 * Commands about extensions (extensions.js):
 *   acproof ext    list the installed extensions, turn one on or off in this project, name what CI installs
 *   acproof notes  what the project's extensions add to an agent's or a skill's instructions (and the human's
 *                  overrules,
 *             to the evaluator's)
 */

// ── acproof ext ──────────────────────────────────────────────────────────────────────────────────────────────────────

const SUBCOMMANDS = ['list', 'add', 'remove', 'packages'];

/** acproof ext <list|add|remove|packages> [<name>]. */
export const ext = {
  name: 'ext',
  summary: 'List the installed extensions, turn one on or off in this project, or name what CI installs',
  usage: 'acproof ext <list|add|remove|packages> [<name>]',
  description: [
    'An extension adds what only some projects need (a design system, UI verification): its own acproof',
    'commands, gates, locked files and checks, slash commands and skills. Each is installed apart from',
    `acproof: in Claude Code its plugin, /plugin install acproof-<name>@${MARKETPLACE}; elsewhere (CI) its npm`,
    'package next to acproof. A project turns one on in "extensions" in config.json, with the version',
    'installed: every checkout and CI must have that version, or acproof stops.',
    '',
    '  list      every extension installed here, and whether this project uses it.',
    '  add       turn an installed one on (what it requires must be on first), or move the project to',
    '            the version installed, and set up what it needs; for one already on, only the setup.',
    '            Once config.json is locked (a feature or an extension is approved), only the human',
    '            changes "extensions" in it; acproof ext add then sets it up.',
    '  remove    turn one off. Refused once config.json is locked: then only the human changes it,',
    '            and a feature approved with the extension on is lock-broken until it is back on or',
    '            the spec is reopened.',
    '  packages  the npm install spec of every extension the project uses, one per line, for CI:',
    '            specs=$(acproof ext packages); [ -z "$specs" ] || npm install -g $specs',
  ],
  options: {},
  run({ positionals, cwd }) {
    const [sub, name, ...rest] = positionals;
    if (!SUBCOMMANDS.includes(sub)) throw new UsageError(`a subcommand is needed (${SUBCOMMANDS.join(', ')}). Usage: ${this.usage}`);
    if (sub === 'list' || sub === 'packages') {
      if (name) throw new UsageError(`acproof ext ${sub} takes no name. Usage: ${this.usage}`);
      return sub === 'list' ? list(cwd) : packages(cwd);
    }
    if (!name || rest.length || !NAME.test(name)) throw new UsageError(`one extension name is needed. Usage: ${this.usage}`);
    const project = loadProject(cwd);
    return sub === 'add' ? add(project, name) : remove(project, name);
  },
};

/** acproof ext list: every installed extension, on or off here, and the ones the project uses that are not installed. */
function list(cwd) {
  const project = findProject(cwd);
  const on = project ? Object.fromEntries(project.extensionNames.map((n) => [n, project.extensionConfig(n).version])) : {};
  const rows = installedExtensions().map((i) => {
    const here = !project ? '—' : !(i.name in on) ? 'off' : on[i.name] === i.version ? 'on' : `uses ${on[i.name]}`;
    if (i.error) return [i.name, i.version, here, `does not load: ${i.error}`];
    const needs = i.ext.requires.length ? ` (needs ${i.ext.requires.join(', ')})` : '';
    return [i.name, i.version, here, `${i.ext.summary}${needs}`];
  });
  for (const [name, version] of Object.entries(on)) {
    if (!installedExtensions().some((i) => i.name === name)) rows.push([name, '—', `uses ${version}`, `not installed here: ${installHint(name, version)}`]);
  }
  if (!rows.length) {
    print(`No extension is installed. Install one in Claude Code: /plugin install acproof-<name>@${MARKETPLACE} (/plugin lists the marketplace's).`);
    return EXIT.OK;
  }
  print(...table([['EXTENSION', 'VERSION', 'HERE', 'WHAT IT ADDS'], ...rows]));
  print('', 'Turn one on: acproof ext add <name>.');
  return EXIT.OK;
}

/** acproof ext add <name>: writes it into config.json with the version installed, then lets it set up what it needs. */
function add(project, name) {
  const found = installedExtensions().filter((i) => i.name === name);
  if (!found.length) throw new AcproofError(`the ${name} extension is not installed here. In Claude Code: /plugin install ${pluginName(name)}@${MARKETPLACE}; then acproof ext add ${name}.`);
  const settings = project.extensionNames.includes(name) ? project.extensionConfig(name) : null;
  const installed = found.find((i) => i.version === settings?.version) ?? found[0];
  if (installed.error) throw new AcproofError(`the ${name} extension ${installed.version} does not load (${installed.root}): ${installed.error}`);
  const extension = installed.ext;
  const missing = extension.requires.filter((r) => !project.extensionNames.includes(r));
  if (missing.length) throw new AcproofError(`the ${name} extension needs ${missing.join(', ')}: acproof ext add ${missing[0]} first.`);
  if (settings?.version === installed.version) {
    print(`The ${name} extension ${installed.version} is already on.`);
  } else {
    // acproof's write of config.json is vouched for as a whole: once it is locked, an edit made around this one would
    // pass. Asked of the project as it would be, so a version that is not installed any more does not stop the move.
    const next = { ...(project.config.extensions ?? {}), [name]: { ...(settings ?? {}), version: installed.version } };
    if (protectedPaths(new Project(project.root, { ...project.config, extensions: next })).has(CONFIG_FILE)) {
      throw new AcproofError(
        `${CONFIG_FILE} is locked (a feature or an extension is approved): only the human ${settings ? `moves the ${name} extension to ${installed.version}` : 'turns an extension on'}, by setting "${name}": { "version": "${installed.version}" } in "extensions" in it; then acproof ext add ${name} sets it up.`,
        EXIT.NEEDS_HUMAN,
      );
    }
    writeConfig(project, (config) => ({ ...config, extensions: { ...(config.extensions ?? {}), [name]: { ...(settings ?? {}), version: installed.version } } }));
    print(settings ? `Moved the ${name} extension from ${settings.version} to ${installed.version} in ${CONFIG_FILE}.` : `Turned on the ${name} extension ${installed.version} in ${CONFIG_FILE}.`);
  }
  const after = loadProject(project.root);
  after.extensions; // fails here, not later, if it does not load with the others
  const done = extension.onAdd?.(after) ?? [];
  if (done.length) print(...bullets(done));
  print(
    '',
    installed.from === 'plugin'
      ? `Its slash commands and skills come with its plugin, ${pluginName(name)}.`
      : `Its slash commands and skills come with its Claude Code plugin: /plugin install ${pluginName(name)}@${MARKETPLACE}`,
    `What it adds to the skills and agents: acproof notes <skill or agent>. Commit ${CONFIG_FILE}: CI installs what acproof ext packages names.`,
  );
  return EXIT.OK;
}

/** acproof ext remove <name>: takes it out of config.json, while config.json is not locked. Works when it is not installed. */
function remove(project, name) {
  const on = project.extensionNames;
  if (!on.includes(name)) throw new AcproofError(`the ${name} extension is not on here.`);
  const needed = [...new Set(allExtensions().filter((e) => on.includes(e.name) && e.requires.includes(name)).map((e) => e.name))];
  if (needed.length) throw new AcproofError(`${needed.join(', ')} needs the ${name} extension: remove ${needed.length === 1 ? 'it' : 'them'} first.`);
  if (protectedPaths(project).has(CONFIG_FILE)) {
    throw new AcproofError(
      `${CONFIG_FILE} is locked (a feature or an extension is approved): only the human turns an extension off, by editing it. A feature approved with it on is lock-broken until it is back on or the spec is reopened.`,
      EXIT.NEEDS_HUMAN,
    );
  }
  writeConfig(project, (config) => {
    const { [name]: _, ...rest } = config.extensions ?? {};
    return { ...config, extensions: rest };
  });
  print(`Turned off the ${name} extension in ${CONFIG_FILE}. Its files stay; commit ${CONFIG_FILE}.`);
  return EXIT.OK;
}

/**
 * acproof ext packages: what CI installs, read from config.json alone (nothing is loaded: they are not installed yet).
 * Only the extensions' own repositories, at a version's tag, so a branch can pick a version but never other code.
 */
function packages(cwd) {
  const project = loadProject(cwd);
  const specs = project.extensionNames.map((name) => {
    const version = project.extensionConfig(name).version;
    if (!NAME.test(name) || typeof version !== 'string' || !VERSION.test(version)) {
      throw new AcproofError(`"extensions"."${name}" in ${CONFIG_FILE} needs a "version" such as "1.0.0" (acproof ext add ${name} writes it).`);
    }
    return packageSpec(name, version);
  });
  if (specs.length) print(...specs);
  return EXIT.OK;
}

/** Rewrites config.json as acproof's write (the hook accepts it): `change` gets the file's JSON and returns the new one. */
function writeConfig(project, change) {
  const abs = project.abs(CONFIG_FILE);
  let config;
  try {
    config = JSON.parse(readFileSync(abs, 'utf8'));
  } catch (e) {
    throw new AcproofError(`${CONFIG_FILE} is not valid JSON: ${e.message}`);
  }
  writeFileSync(abs, `${JSON.stringify(change(config), null, 2)}\n`);
  recordWrites(project, [CONFIG_FILE]);
}

// ── acproof notes ────────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof notes <name>: the project's extensions' notes for a skill or agent. */
export const notes = {
  name: 'notes',
  summary: 'Print what the project\'s extensions add to a skill\'s or an agent\'s instructions',
  usage: 'acproof notes <skill or agent>',
  description: [
    'The skills and agents run it (acproof notes evaluator, acproof notes implement ...) and follow what it prints',
    'as part of their own instructions. It comes from the installed extensions, never from the project\'s files,',
    'except for the evaluator: it also gets the verdicts a human overruled (acproof overrule), from',
    '.acproof/calibration.json, which only acproof overrule writes.',
    'Prints nothing to add when no extension the project uses has notes for it (and, for the evaluator, no overrule).',
  ],
  options: {},
  run({ positionals, cwd }) {
    const [name, ...rest] = positionals;
    if (!name || rest.length || !/^[a-z][a-z-]*$/.test(name)) throw new UsageError(`one skill or agent name is needed. Usage: ${this.usage}`);
    const project = loadProject(cwd);
    const parts = project.extensions.filter((e) => e.notes[name]).map((e) => `## The ${e.name} extension\n\n${e.notes[name].trim()}`);
    const corrections = name === 'evaluator' ? correctionsNote(project) : null;
    if (corrections) parts.push(corrections);
    print(parts.length ? parts.join('\n\n') : `No extension this project uses adds to ${name}.`);
    return EXIT.OK;
  },
};
