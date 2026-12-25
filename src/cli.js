import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { approve, overrule, reopen, signoff } from './commands/approval.js';
import { ext, notes } from './commands/ext.js';
import { hook } from './commands/hook.js';
import { card, lint, next, plan, status } from './commands/info.js';
import { init, newFeature, start } from './commands/setup.js';
import { check, gates, judge, verify } from './commands/verify.js';
import { EXIT, AcproofError, print, warn } from './lib/core.js';
import { allExtensions, loadExtensions } from './lib/extensions.js';
import { findProject } from './lib/project.js';
import { takeRunLock } from './lib/testroots.js';

/** Grouped as they appear in `acproof help`. */
const GROUPS = [
  ['Plan', [init, plan, next]],
  ['Spec', [newFeature, card, lint]],
  ['Human only', [approve, reopen, signoff, overrule]],
  ['Build and verify', [start, gates, verify, status, check]],
  ['Evaluator only', [judge]],
  ['Extensions', [ext, notes]],
  ['Integration', [hook]],
];

/**
 * Every core command by name: { name, summary, usage, description, options, run, runLock? }.
 * runLock(values): true when the command runs the project's tests or swaps the test roots, so it holds the run lock.
 * The extensions a project uses add theirs (extensionCommands).
 */
export const COMMANDS = new Map(GROUPS.flatMap(([, cmds]) => cmds.map((c) => [c.name, c])));

/**
 * The commands of the extensions the project at `cwd` uses, by name.
 * @param {string} cwd
 * @returns {Map<string, any>} empty outside a project; throws (AcproofError) when the project or an extension does not
 *   load
 */
function extensionCommands(cwd) {
  const project = findProject(cwd);
  const out = new Map();
  for (const e of project?.extensions ?? []) {
    for (const c of e.commands) {
      if (COMMANDS.has(c.name) || out.has(c.name)) throw new Error(`internal: the ${e.name} extension's command "${c.name}" is taken`);
      out.set(c.name, c);
    }
  }
  return out;
}

/**
 * A command by name: the core's, or one of the extensions the project uses. Throws an AcproofError for a command of an
 * extension the project does not use, or when the project or an extension does not load.
 * @returns {any} undefined for a command no extension has
 */
function findCommand(name, cwd) {
  if (COMMANDS.has(name)) return COMMANDS.get(name);
  const own = extensionCommands(cwd).get(name);
  if (own) return own;
  const owner = allExtensions().find((e) => e.commands.some((c) => c.name === name));
  if (owner) throw new AcproofError(`acproof ${name} comes with the ${owner.name} extension, which this project does not use: acproof ext add ${owner.name} (acproof ext list).`);
  return undefined;
}

const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

/**
 * Runs acproof with its arguments: help, version, or a command, its options parsed.
 * @param {string[]} argv the arguments after `acproof`
 * @param {{ cwd?: string }} [options] where the command runs
 * @returns {Promise<number>} the exit code
 */
export async function main(argv, { cwd = process.cwd() } = {}) {
  await loadExtensions();
  const [first, ...rest] = argv;
  if (!first || first === 'help' || first === '--help' || first === '-h') {
    if (rest[0] && first === 'help') return commandHelp(rest[0], cwd);
    print(overview(cwd));
    return EXIT.OK;
  }
  if (first === '--version' || first === '-v' || first === 'version') {
    print(VERSION);
    return EXIT.OK;
  }

  let command;
  try {
    command = findCommand(first, cwd);
  } catch (e) {
    if (!(e instanceof AcproofError)) throw e;
    warn(`acproof ${first}: ${e.message}`);
    return e.code;
  }
  if (!command) {
    warn(`acproof: unknown command "${first}".`, 'Run "acproof help" for the list.');
    return EXIT.USAGE;
  }

  let parsed;
  try {
    parsed = parseArgs({
      args: rest,
      options: { ...toParseOptions(command.options), help: { type: 'boolean', short: 'h' } },
      allowPositionals: true,
      strict: true,
    });
  } catch (e) {
    warn(`acproof ${command.name}: ${e.message}`, `Usage: ${command.usage}`);
    return EXIT.USAGE;
  }
  if (parsed.values.help) return commandHelp(command.name, cwd);

  let release = null;
  try {
    const project = command.runLock?.(parsed.values) ? findProject(cwd) : null;
    if (project) release = takeRunLock(project, ['acproof', ...argv].join(' '));
    return await command.run({ positionals: parsed.positionals, values: parsed.values, cwd });
  } catch (e) {
    if (e instanceof AcproofError) {
      warn(`acproof ${command.name}: ${e.message}`);
      return e.code;
    }
    throw e;
  } finally {
    release?.();
  }
}

/** A command's options as node:util parseArgs takes them. */
function toParseOptions(options) {
  return Object.fromEntries(Object.entries(options).map(([name, o]) => [name, { type: o.type, ...(o.short ? { short: o.short } : {}) }]));
}

/** `acproof help`: every command by group (with the commands of the extensions the project uses), the flow and the exit codes. */
function overview(cwd) {
  let own = new Map();
  try {
    own = extensionCommands(cwd);
  } catch {
    // a project that does not load: its commands say why when they run
  }
  const groups = own.size ? [...GROUPS, ['This project\'s extensions', [...own.values()]]] : GROUPS;
  const width = Math.max(...groups.flatMap(([, cmds]) => cmds.map((c) => c.name.length)));
  const lines = [
    `acproof ${VERSION} — plan, spec, build and verify features with an agent that never grades its own work`,
    '',
    'Usage: acproof <command> [options]',
  ];
  for (const [group, cmds] of groups) {
    lines.push('', `${group}:`);
    for (const c of cmds) lines.push(`  ${c.name.padEnd(width)}  ${c.summary}`);
  }
  lines.push(
    '',
    'Flow:',
    '  acproof init → acproof ext add <name> for what this project needs (acproof ext list), and its setup',
    '  write PLAN.md → acproof plan → acproof next',
    '  acproof new <id> (on feature/<id>) → spec + AC tests → acproof lint <id> → (human) acproof approve <id> → commit',
    '  acproof start <id> --build → acproof gates <id> → implement → commit → acproof verify <id> → evaluator agent: acproof judge <id> → acproof status <id> (exit 0 = done)',
    '  a phase (acproof plan): specs → (human) acproof approve --phase <n> → acproof start --phase <n> → each feature as above; the Stop hook moves on',
    '',
    'Exit codes: 0 ok/done, 1 not done or failed, 2 needs a human, 64 usage error.',
    'Run "acproof help <command>" or "acproof <command> --help" for details.',
  );
  return lines.join('\n');
}

/** `acproof help <command>`: its usage, description and options. */
function commandHelp(name, cwd) {
  let c;
  try {
    c = findCommand(name, cwd);
  } catch (e) {
    if (!(e instanceof AcproofError)) throw e;
    warn(`acproof help ${name}: ${e.message}`);
    return e.code;
  }
  if (!c) {
    warn(`acproof: unknown command "${name}".`);
    return EXIT.USAGE;
  }
  const lines = [`Usage: ${c.usage}`, '', c.summary + '.'];
  if (c.description?.length) lines.push('', ...c.description);
  const opts = Object.entries(c.options);
  lines.push('', 'Options:');
  const flag = ([n, o]) => `${o.short ? `-${o.short}, ` : ''}--${n}${o.type === 'string' ? ' <value>' : ''}`;
  const all = [...opts, ['help', { type: 'boolean', short: 'h', description: 'show this help' }]];
  const width = Math.max(...all.map((o) => flag(o).length));
  for (const o of all) lines.push(`  ${flag(o).padEnd(width)}  ${o[1].description}`);
  print(lines.join('\n'));
  return EXIT.OK;
}
