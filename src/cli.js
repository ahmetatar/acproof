import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import approve from './commands/approve.js';
import check from './commands/check.js';
import design from './commands/design.js';
import gates from './commands/gates.js';
import hook from './commands/hook.js';
import init from './commands/init.js';
import judge from './commands/judge.js';
import lint from './commands/lint.js';
import newFeature from './commands/new.js';
import next from './commands/next.js';
import plan from './commands/plan.js';
import reopen from './commands/reopen.js';
import signoff from './commands/signoff.js';
import start from './commands/start.js';
import status from './commands/status.js';
import verify from './commands/verify.js';
import { EXIT, FwError } from './lib/errors.js';
import { print, warn } from './lib/output.js';
import { interruptedExit } from './lib/testroots.js';

/** Grouped as they appear in `fw help`. */
const GROUPS = [
  ['Plan', [init, plan, next]],
  ['Design system', [design]],
  ['Spec', [newFeature, lint]],
  ['Human only', [approve, reopen, signoff]],
  ['Build and verify', [start, gates, verify, status, check]],
  ['Evaluator only', [judge]],
  ['Integration', [hook]],
];

export const COMMANDS = new Map(GROUPS.flatMap(([, cmds]) => cmds.map((c) => [c.name, c])));

const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

export async function main(argv, { cwd = process.cwd() } = {}) {
  const [first, ...rest] = argv;
  if (!first || first === 'help' || first === '--help' || first === '-h') {
    if (rest[0] && first === 'help') return commandHelp(rest[0]);
    print(overview());
    return EXIT.OK;
  }
  if (first === '--version' || first === '-v' || first === 'version') {
    print(VERSION);
    return EXIT.OK;
  }

  const command = COMMANDS.get(first);
  if (!command) {
    warn(`fw: unknown command "${first}".`, 'Run "fw help" for the list.');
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
    warn(`fw ${command.name}: ${e.message}`, `Usage: ${command.usage}`);
    return EXIT.USAGE;
  }
  if (parsed.values.help) return commandHelp(command.name);

  let code;
  try {
    code = await command.run({ positionals: parsed.positionals, values: parsed.values, cwd });
  } catch (e) {
    if (!(e instanceof FwError)) throw e;
    warn(`fw ${command.name}: ${e.message}`);
    code = e.code;
  }
  const signal = await interruptedExit();
  if (signal == null) return code;
  warn(`fw ${command.name}: interrupted; the test roots are back as they were.`);
  return signal;
}

function toParseOptions(options) {
  return Object.fromEntries(Object.entries(options).map(([name, o]) => [name, { type: o.type, ...(o.short ? { short: o.short } : {}) }]));
}

function overview() {
  const width = Math.max(...[...COMMANDS.keys()].map((n) => n.length));
  const lines = [
    `fw ${VERSION} — plan, spec, build and verify features with an agent that never grades its own work`,
    '',
    'Usage: fw <command> [options]',
  ];
  for (const [group, cmds] of GROUPS) {
    lines.push('', `${group}:`);
    for (const c of cmds) lines.push(`  ${c.name.padEnd(width)}  ${c.summary}`);
  }
  lines.push(
    '',
    'Flow:',
    '  fw init → (UI) fw design init → tokens → fw design build → (human) fw design approve',
    '  write PLAN.md → fw plan → fw next',
    '  fw new <id> (on feature/<id>) → spec + AC tests → fw lint <id> → (human) fw approve <id> → commit',
    '  fw start <id> → fw gates <id> → implement → commit → fw verify <id> → evaluator agent: fw judge <id> → fw status <id> (exit 0 = done)',
    '',
    'Exit codes: 0 ok/done, 1 not done or failed, 2 needs a human, 64 usage error.',
    'Run "fw help <command>" or "fw <command> --help" for details.',
  );
  return lines.join('\n');
}

function commandHelp(name) {
  const c = COMMANDS.get(name);
  if (!c) {
    warn(`fw: unknown command "${name}".`);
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
