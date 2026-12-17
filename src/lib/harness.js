import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readText } from './core.js';
import { extensionRoots, installedPluginsFile } from './extensions.js';

/**
 * The files that decide whether the workflow's hooks run at all: Claude Code's settings (a project's and the user's;
 * `disableAllHooks`, `hooks`, `enabledPlugins` and `env` live there, and a change applies to the running session) and
 * the plugin's own files (acproof, its hooks, the evaluator's definition). The agent may not change them.
 * One exception: Claude Code itself writes "permissions" into the settings when the human allows a command, so a
 * change to "permissions" alone is allowed.
 */

/** @typedef {import('./project.js').Project} Project */

/** A project's Claude Code settings files, repo-relative. */
export const PROJECT_SETTINGS = ['.claude/settings.json', '.claude/settings.local.json'];

/** The plugin's folder (the package root, holding bin/, src/, hooks/, agents/, skills/). */
export const PLUGIN_ROOT = real(resolve(dirname(fileURLToPath(import.meta.url)), '../..'));

/** A plugin run from a git checkout (its developer's): a change there is reported, never put back. */
export const PLUGIN_IS_CHECKOUT = existsSync(join(PLUGIN_ROOT, '.git'));

const SKIP = new Set(['.git', 'node_modules']);

/**
 * The user's Claude Code settings file.
 * @returns {string} absolute; under CLAUDE_CONFIG_DIR when it is set
 */
export function userSettings() {
  return join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'settings.json');
}

/**
 * The settings files that can turn the hooks off: the project's and the user's.
 * @param {Project} project
 * @returns {string[]} absolute, real paths
 */
export function settingsFiles(project) {
  return [...PROJECT_SETTINGS.map((p) => project.abs(p)), userSettings()].map(real);
}

/**
 * The folders whose files the agent may not change: acproof's own, and every installed extension's (their code runs in
 * the hook). Each with whether it is a git checkout (its developer's: a change there is reported, never put back).
 * @returns {Array<{ root: string, checkout: boolean }>}
 */
function pluginRoots() {
  return [{ root: PLUGIN_ROOT, checkout: PLUGIN_IS_CHECKOUT }, ...extensionRoots()];
}

/**
 * Every file of the plugin and of the installed extensions (.git and node_modules left out), and Claude Code's file of
 * installed plugins (it says where an extension's code is).
 * @returns {string[]} absolute, sorted
 */
export function pluginFiles() {
  const out = [];
  const walk = (dir) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(d.name)) continue;
      const abs = join(dir, d.name);
      if (d.isDirectory()) walk(abs);
      else if (d.isFile()) out.push(abs);
    }
  };
  for (const { root } of pluginRoots()) walk(root);
  out.push(real(installedPluginsFile()));
  return [...new Set(out)].sort();
}

/**
 * @param {string} abs
 * @returns {boolean} true for the plugin's folder, an installed extension's, anything in them, and Claude Code's file
 *   of installed plugins
 */
export function isPluginFile(abs) {
  const p = real(abs);
  return p === real(installedPluginsFile()) || pluginRoots().some(({ root }) => p === root || p.startsWith(`${root}/`));
}

/**
 * @param {string} abs
 * @returns {boolean} true for a file in a git checkout of acproof or of an extension: reported when changed, never put
 *   back
 */
export function isCheckoutFile(abs) {
  const p = real(abs);
  return pluginRoots().some(({ root, checkout }) => checkout && (p === root || p.startsWith(`${root}/`)));
}

/**
 * Why an Edit, Write or MultiEdit of `abs` may not happen: a plugin file, or a settings change beyond "permissions".
 * @param {Project} project
 * @param {string} abs the file the tool writes
 * @param {string} tool the tool's name
 * @param {Record<string, any>} args the tool's input
 * @returns {string | null} null when it may
 */
export function harnessEditProblem(project, abs, tool, args) {
  const p = real(abs);
  if (isPluginFile(p)) return `${p} is part of the acproof plugin: the agent does not change it.`;
  if (!settingsFiles(project).includes(p)) return null;
  const before = readText(p);
  const after = applyEdit(before, tool, args);
  if (after === undefined || onlyPermissions(before, after)) return null;
  return `${p} can turn the workflow's hooks off: only its "permissions" may change here. Ask the human for anything else.`;
}

/**
 * True when `after` differs from `before` in "permissions" only. Unparsable JSON is never "only permissions".
 * @param {string | null} before file text; null: absent
 * @param {string | null} after file text; null: absent
 * @returns {boolean}
 */
export function onlyPermissions(before, after) {
  const a = withoutPermissions(before);
  const b = withoutPermissions(after);
  return a !== undefined && b !== undefined && a === b;
}

/**
 * `after` with everything but "permissions" put back as `before` had it.
 * @param {string | null} before file text; null: absent
 * @param {string | null} after file text; null: absent
 * @returns {string | null} the text to write; null: the file should not exist
 */
export function keepPermissionsOnly(before, after) {
  const base = parse(before);
  const now = parse(after);
  const result = { ...(base && typeof base === 'object' ? base : {}) };
  delete result.permissions;
  if (now && typeof now === 'object' && 'permissions' in now) result.permissions = now.permissions;
  else if (base && typeof base === 'object' && 'permissions' in base) result.permissions = base.permissions;
  if (before == null && !Object.keys(result).length) return null;
  return `${JSON.stringify(result, null, 2)}\n`;
}

/** The text without "permissions", canonical; undefined when it is not a JSON object. null text: an empty object. */
function withoutPermissions(text) {
  const data = text == null ? {} : parse(text);
  if (!data || typeof data !== 'object' || Array.isArray(data)) return undefined;
  const { permissions, ...rest } = data;
  return canonical(rest);
}

/** JSON with the keys of every object sorted, so equal values give equal text. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** The file's text after the tool call; undefined when it cannot be worked out (the tool call fails on its own). */
function applyEdit(before, tool, args) {
  if (tool === 'Write') return String(args.content ?? '');
  const edits = tool === 'MultiEdit' ? args.edits || [] : [args];
  let text = before;
  for (const e of edits) {
    if (text == null || !text.includes(e.old_string)) return undefined;
    text = e.replace_all ? text.split(e.old_string).join(e.new_string) : text.replace(e.old_string, () => e.new_string);
  }
  return text;
}

/** The parsed JSON; null for no text, undefined when it is not JSON. */
function parse(text) {
  if (text == null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * The real path, also of a file that does not exist yet (its folder resolved).
 * @param {string} abs
 * @returns {string}
 */
export function real(abs) {
  try {
    return realpathSync(abs);
  } catch {
    const dir = dirname(abs);
    return dir === abs ? abs : join(real(dir), basename(abs));
  }
}
