// How long acproof hook takes for each Claude Code event, on a project with N approved features.
//
//   node test/bench/hook-latency.mjs [features=2] [extraFiles=0] [runs=30]
//
// The project is test/example/orders-api, with its `orders` feature copied until there are `features`, and
// `extraFiles` small source files added (a bigger repository). Every event runs `runs` times as its own process, as
// Claude Code runs the hook; the table gives the median and p95 in milliseconds. Not part of npm test.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const acproofRepo = join(dirname(fileURLToPath(import.meta.url)), '../..');
const [features, extraFiles, runs] = [2, 0, 30].map((d, i) => Number(process.argv[2 + i] ?? d));
const ACPROOF = join(acproofRepo, 'bin/acproof.js');
const root = mkdtempSync(join(tmpdir(), 'acproof-bench-'));
const proj = join(root, 'proj');
const fdir = join(proj, 'docs/features');

const sh = (cmd) => {
  const r = spawnSync('sh', ['-c', cmd], { cwd: proj, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd}\n${r.stderr}`);
  return r.stdout.trim();
};
const edit = (path, fn) => writeFileSync(path, fn(readFileSync(path, 'utf8')));

try {
  // ── the project
  cpSync(join(acproofRepo, 'test/example/orders-api'), proj, { recursive: true });
  let plan = readFileSync(join(fdir, 'PLAN.md'), 'utf8');
  for (let i = 3; i <= features; i++) {
    const id = `feat-${i}`;
    cpSync(join(fdir, 'orders'), join(fdir, id), { recursive: true });
    for (const f of ['lock.json', 'report.json']) {
      edit(join(fdir, id, f), (s) => s.replaceAll('docs/features/orders/', `docs/features/${id}/`).replace('"feature": "orders"', `"feature": "${id}"`));
    }
    plan += `\n### \`${id}\` Copy of orders ${i}\n\nGET /orders/:id, again.\n`;
  }
  writeFileSync(join(fdir, 'PLAN.md'), plan);
  for (let i = 0; i < extraFiles; i++) {
    const d = join(proj, 'src/gen', String(i % 50));
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, `m${i}.js`), `export const v${i} = ${i};\n`);
  }
  // the feature at hand's report is for a commit of this repository, so the Stop hook's strict check diffs real history
  sh('git init -q -b main && git config user.email bench@example.com && git config user.name bench');
  sh('git add -A && git reset -q docs/features/orders/report.json && git commit -qm init');
  const init = sh('git rev-parse HEAD');
  edit(join(fdir, 'orders/report.json'), (s) => s.replace(/"commit": "[0-9a-f]+"/, `"commit": "${init}"`));
  sh('git add -A && git commit -qm report && git switch -qc feature/orders');

  // ── the events
  const env = { ...process.env, HOME: join(root, 'home'), CLAUDE_PLUGIN_ROOT: acproofRepo };
  mkdirSync(env.HOME);
  const base = { session_id: 'bench', cwd: proj, transcript_path: '/dev/null' };
  const tool = (hook_event_name, tool_name, tool_input, extra = {}) => ({ ...base, hook_event_name, tool_name, tool_input, ...extra });
  const bash = (event) => tool(event, 'Bash', { command: 'ls' }, { tool_use_id: 'bench-bash' });
  const stop = { ...base, hook_event_name: 'Stop', stop_hook_active: false };

  const hook = (input) => {
    const t = process.hrtime.bigint();
    const r = spawnSync('node', [ACPROOF, 'hook'], { cwd: proj, input: JSON.stringify(input), encoding: 'utf8', env });
    return { ms: Number(process.hrtime.bigint() - t) / 1e6, code: r.status };
  };
  const timed = (fn) => {
    const t = process.hrtime.bigint();
    fn();
    return Number(process.hrtime.bigint() - t) / 1e6;
  };
  const measure = (fn) => {
    const ms = [];
    let code = null;
    for (let i = 0; i < runs; i++) {
      const r = fn();
      ms.push(r.ms ?? r);
      code = r.code ?? code;
    }
    ms.sort((a, b) => a - b);
    const q = (p) => ms[Math.min(ms.length - 1, Math.floor(p * ms.length))];
    return { med: q(0.5), p95: q(0.95), code };
  };
  const beforeStop = () => rmSync(join(proj, '.git/acproof-stop'), { force: true }); // each Stop is the session's first block

  const rows = [
    ['node -e 0 (process start)', measure(() => timed(() => spawnSync('node', ['-e', '0']))), null],
    ['acproof hook, empty input (module load)', measure(() => timed(() => spawnSync('node', [ACPROOF, 'hook'], { input: '{}', env })))],
    ['PreToolUse Edit, outside a project', measure(() => hook(tool('PreToolUse', 'Edit', { file_path: join(root, 'x.js') }, { cwd: root })))],
    ['PreToolUse Edit, code', measure(() => hook(tool('PreToolUse', 'Edit', { file_path: join(proj, 'src/app.js') })))],
    ['PreToolUse Edit, locked spec (blocks)', measure(() => hook(tool('PreToolUse', 'Edit', { file_path: join(fdir, 'orders/spec.md') })))],
    ['PostToolUse Write, code', measure(() => hook(tool('PostToolUse', 'Write', { file_path: join(proj, 'src/app.js') })))],
    ['PostToolUse Edit, progress.md (lint)', measure(() => hook(tool('PostToolUse', 'Edit', { file_path: join(fdir, 'orders/progress.md') })))],
  ];
  const post = [];
  rows.push(
    ['PreToolUse Bash (snapshot)', measure(() => { const r = hook(bash('PreToolUse')); post.push(hook(bash('PostToolUse'))); return r; })],
    ['PostToolUse Bash (compare)', measure(() => post.shift())],
    ['Stop, feature done (lets it stop)', measure(() => { beforeStop(); return hook(stop); })],
  );
  edit(join(proj, 'src/app.js'), (s) => `${s}\n// work in progress\n`);
  rows.push(['Stop, code changed (sends it back)', measure(() => { beforeStop(); return hook(stop); })]);

  const pad = (x) => x.toFixed(0).padStart(6);
  console.log(`features ${features}, tracked files ${sh('git ls-files | wc -l')}, ${runs} runs each`);
  console.log(`${'event'.padEnd(40)} median    p95  (ms)`);
  for (const [name, s] of rows) console.log(`${name.padEnd(40)} ${pad(s.med)} ${pad(s.p95)}${s.code == null ? '' : `  exit ${s.code}`}`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
