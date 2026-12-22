import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { renderReport } from '../src/lib/approval.js';

const ACPROOF = new URL('../bin/acproof.js', import.meta.url).pathname;

/** A throwaway git repository with the workflow set up. */
export function makeRepo({ branch = 'main', setup = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'acproof-test-'));
  const claudeConfig = mkdtempSync(join(tmpdir(), 'acproof-test-claude-'));
  const repo = {
    dir,
    claudeConfig,
    git: (...args) => {
      const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
      if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
      return r.stdout.trim();
    },
    write(rel, content) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), content);
    },
    read: (rel) => readFileSync(join(dir, rel), 'utf8'),
    rm: (rel) => rmSync(join(dir, rel), { force: true }),
    acproof(args, { env = {}, input } = {}) {
      const r = spawnSync(process.execPath, [ACPROOF, ...args], {
        cwd: dir,
        encoding: 'utf8',
        input,
        env: { ...process.env, ACPROOF_LOOP: '', CLAUDE_CONFIG_DIR: claudeConfig, ...env },
      });
      return { code: r.status, out: r.stdout, err: r.stderr };
    },
    commit(msg = 'change') {
      repo.git('add', '-A');
      repo.git('commit', '-q', '-m', msg);
    },
    cleanup: () => {
      rmSync(dir, { recursive: true, force: true });
      rmSync(claudeConfig, { recursive: true, force: true });
    },
  };
  repo.git('init', '-q', '-b', branch);
  repo.git('config', 'user.name', 'Tester');
  repo.git('config', 'user.email', 'tester@example.com');
  if (!setup) return repo;
  repo.acproof(['init']);
  const configPath = '.acproof/config.json';
  repo.write(configPath, `${JSON.stringify({ ...JSON.parse(repo.read(configPath)), testRoots: ['tests'] }, null, 2)}\n`);
  repo.git('commit', '-q', '-a', '--amend', '--no-edit');
  return repo;
}

/**
 * A spec whose AC-01 passes once feature.txt contains "on".
 * contracts: the Contracts section's text; acs: more `###` AC entries after AC-01.
 */
export function specText(id, { type = 'integration', contracts = 'The file feature.txt.', acs = '' } = {}) {
  return `# Feature ${id}

## Goal

Something useful.

## Scope

- **In:** the feature
- **Out:** everything else

## Contracts

${contracts}

## Edge cases and errors

—

## Stop and ask

—

## Acceptance criteria

### \`AC-01\` The feature is on

- **Type:** \`${type}\`
- **Tests:** \`tests/${id}.sh\`
- **Run:** \`sh tests/${id}.sh\`

**Given** a fresh checkout

**When** the test runs

**Then** feature.txt says on
${acs}`;
}

/** A manual AC entry for specText's acs. */
export const MANUAL_AC = '\n### `AC-02` Works on a real phone\n\n- **Type:** `manual`\n\n**Given** a phone\n\n**When** I open it\n\n**Then** it works\n';

/** Writes a spec and its AC test; the test fails until feature.txt says "on". */
export function addFeature(repo, id, options) {
  repo.write(`docs/features/${id}/spec.md`, specText(id, options));
  repo.write(`tests/${id}.sh`, 'cat feature.txt 2>/dev/null | grep -q on\n');
}

/** A feature that is approved (acproof approve commits it), not built yet. */
export function approvedFeature(repo, id = 'search', options) {
  addFeature(repo, id, options);
  const r = repo.acproof(['approve', id]);
  if (r.code !== 0) throw new Error(`approve failed: ${r.out}${r.err}`);
}

export const PASS = [{ ac: 'AC-01', verdict: 'pass', reason: 'checked' }];

/** The evaluator's step: acproof judge with the verdicts on stdin. */
export function judge(repo, id = 'search', verdicts = PASS) {
  return repo.acproof(['judge', id], { input: JSON.stringify({ verdicts }) });
}

/** acproof verify, then the evaluator passes every AC. */
export function verifyAndPass(repo, id = 'search', verdicts = PASS) {
  const v = repo.acproof(['verify', id]);
  if (v.code !== 1) throw new Error(`verify: expected unevaluated (exit 1), got ${v.code}: ${v.out}${v.err}`);
  return judge(repo, id, verdicts);
}

/** A report that lies: it claims the current commit (as a forged one would), with report.md to match, committed. */
export function claimHead(repo, id = 'search') {
  const path = `docs/features/${id}/report.json`;
  const report = { ...JSON.parse(repo.read(path)), commit: repo.git('rev-parse', 'HEAD') };
  repo.write(path, JSON.stringify(report));
  repo.write(`docs/features/${id}/report.md`, renderReport(report));
  repo.commit('the report claims this commit');
}

export function hookInput(repo, tool, toolInput, extra = {}) {
  return JSON.stringify({ cwd: repo.dir, tool_name: tool, tool_input: toolInput, ...extra });
}

/** The Stop hook's input. background: the background_tasks Claude Code lists. */
export function stopInput(repo, session = 's1', background = []) {
  return JSON.stringify({ cwd: repo.dir, hook_event_name: 'Stop', session_id: session, stop_hook_active: false, background_tasks: background, session_crons: [] });
}

export function sessionStartInput(repo, session = 's1') {
  return JSON.stringify({ cwd: repo.dir, hook_event_name: 'SessionStart', session_id: session, source: 'startup' });
}

let toolUse = 0;

/**
 * A Bash call as Claude Code makes it: the PreToolUse hook, the command (a shell string, or a function), then the
 * PostToolUse hook. { pre, post }: each { code, out, err }; post is null when pre blocked the command.
 */
export function bashThroughHook(repo, command, extra = {}) {
  const ids = { session_id: `s-${repo.dir.split('/').pop()}`, tool_use_id: `toolu_${++toolUse}`, ...extra };
  const toolInput = { command: typeof command === 'string' ? command : 'acproof ...' };
  const pre = repo.acproof(['hook'], { input: hookInput(repo, 'Bash', toolInput, { hook_event_name: 'PreToolUse', ...ids }) });
  if (pre.code !== 0) return { pre, post: null };
  if (typeof command === 'string') spawnSync('sh', ['-c', command], { cwd: repo.dir, encoding: 'utf8' });
  else command();
  const post = repo.acproof(['hook'], { input: hookInput(repo, 'Bash', toolInput, { hook_event_name: 'PostToolUse', ...ids }) });
  return { pre, post };
}

/** The test extensions (test/fixtures/extensions/acproof-<name>). */
export const FIXTURES = new URL('fixtures/extensions/', import.meta.url).pathname;

/**
 * Installs extensions in the repo's Claude Code, as /plugin install does: { name: folder }, folder default the
 * fixture's. Replaces what was installed.
 */
export function installExtensions(repo, extensions) {
  const plugins = Object.fromEntries(Object.entries(extensions).map(([name, root]) => [
    `acproof-${name}@acproof`,
    [{ scope: 'user', installPath: root ?? join(FIXTURES, `acproof-${name}`), version: '1.0.0' }],
  ]));
  mkdirSync(join(repo.claudeConfig, 'plugins'), { recursive: true });
  writeFileSync(join(repo.claudeConfig, 'plugins/installed_plugins.json'), JSON.stringify({ version: 2, plugins }));
}
