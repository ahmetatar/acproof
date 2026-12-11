import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { EXIT, FwError, bullets, print, printJson, readJson } from '../lib/core.js';
import { gitPath, head } from '../lib/git.js';
import { loadProject, requireFeatureId } from '../lib/project.js';
import { NEXT_ACTION, exitCodeFor, featureState } from '../lib/state.js';

/**
 * fw pr: after the feature is done locally and its PR is open, waits for the PR's checks on its head commit and says
 * what they mean, so the agent's PR loop is decided here, not by the agent:
 *   green    every check passed                                     → done (exit 0)
 *   pending  checks still running                                   → fw pr again (exit 1)
 *   rerun    a first failure on this commit: fw reran the failed jobs once, to tell a flaky test from a real failure
 *   failing  fw check failed twice on this commit                   → fix, verify, push, fw pr (exit 1)
 *   flaky    failed, then passed on the rerun with no change        → a human looks at the test (exit 2)
 *   infra    a job failed outside fw check, or a command did not run (exit 124, 126, 127, 128+) → a human (exit 2)
 *   stuck    the same failure after two fixes, or more fix rounds than maxIterations → a human (exit 2)
 * It talks to GitHub through the gh CLI (FW_GH overrides the binary) and keeps its record in .git/fw-pr.json.
 */

/** Checks of the head commit that end a wait (gh pr checks' bucket). */
const SETTLED = new Set(['pass', 'fail', 'skipping', 'cancel']);
/** A command that did not run, rather than failed an assertion: as fw approve tells them apart. */
const NOT_RUN = /\(exit (?:12[467]|1[3-9]\d|2[0-5]\d)\)/;

export const pr = {
  name: 'pr',
  summary: 'After the PR is open: wait for its checks on the head commit and say what to do next',
  usage: 'fw pr <id> [--wait <seconds>] [--json]',
  description: [
    'Run it once the feature is done (fw status <id> exits 0), pushed, and its PR is open (gh pr create).',
    'Waits up to --wait seconds (default 540, under a Bash call\'s 10 minutes; 0: look once) for the',
    'checks of the PR\'s head commit, which must be HEAD here, then:',
    '  exit 0  every check passed: the PR is ready for the human to review and merge.',
    '  exit 1  still running (run fw pr again), or fw check failed: fix it, commit, fw verify, the',
    '          evaluator, commit the report, push, fw pr again. The first failure on a commit is',
    '          rerun once (gh run rerun --failed): a test that then passes is flaky, not your bug.',
    '  exit 2  a human: a flaky test, a failure outside fw check or a command that did not run',
    '          (setup, runner), or the same failure after two fixes, or more than maxIterations',
    '          rounds of fixes.',
    'Uses the gh CLI, signed in; FW_GH names another binary.',
  ],
  options: {
    wait: { type: 'string', description: 'seconds to wait for the checks (default 540; 0: look once)' },
    json: { type: 'boolean', description: 'print machine-readable output' },
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    const wait = parseWait(values.wait);
    const result = prState(project, id, wait);
    const code = result.state === 'green' ? EXIT.OK : result.human ? EXIT.NEEDS_HUMAN : EXIT.NOT_DONE;
    if (values.json) {
      printJson({ id, state: result.state, done: code === EXIT.OK, reasons: result.reasons, next: result.next, ...(result.url ? { url: result.url } : {}) });
      return code;
    }
    print(`${id} PR${result.url ? ` (${result.url})` : ''}: ${result.state.toUpperCase()}`, ...bullets(result.reasons));
    if (result.next) print(`Next: ${result.next}`);
    return code;
  },
};

function parseWait(value) {
  if (value === undefined) return 540;
  const n = Number(value);
  if (!/^\d+$/.test(value) || !Number.isFinite(n)) throw new FwError('--wait takes whole seconds, such as 540 (0: look once).', EXIT.USAGE);
  return n;
}

/**
 * Where the feature's PR stands.
 * @returns {{ state: string, reasons: string[], next: string, human?: boolean, url?: string }}
 */
function prState(project, id, wait) {
  const local = featureState(project, id, { strict: true });
  if (local.state !== 'done') {
    return {
      state: 'not-done-here',
      reasons: [`${id} is ${local.state} here: CI checks only what fw status calls done`, ...local.reasons],
      next: NEXT_ACTION[local.state].replaceAll('<id>', id),
      human: exitCodeFor(local.state) === EXIT.NEEDS_HUMAN,
    };
  }

  const view = gh(project, ['pr', 'view', '--json', 'number,url,state,headRefOid']);
  if (!view.ok) {
    return { state: 'no-pr', reasons: [view.error], next: 'push the branch and open its PR: git push -u origin HEAD, then gh pr create' };
  }
  const pull = view.json;
  if (pull.state === 'MERGED') return { state: 'green', reasons: ['merged'], next: '', url: pull.url };
  if (pull.state !== 'OPEN') return { state: 'closed', reasons: [`the PR is ${pull.state.toLowerCase()}`], next: 'a human decides: reopen it or open a new one', human: true, url: pull.url };
  const sha = head(project.root);
  if (pull.headRefOid !== sha) {
    return {
      state: 'not-pushed',
      reasons: [`the PR's head is ${pull.headRefOid.slice(0, 12)}, HEAD here is ${sha.slice(0, 12)}`],
      next: `git push, then fw pr ${id}`,
      url: pull.url,
    };
  }

  const checks = waitForChecks(project, pull.number, wait);
  if (!checks.length || checks.some((c) => !SETTLED.has(c.bucket))) {
    const running = checks.filter((c) => !SETTLED.has(c.bucket)).map((c) => c.name);
    return {
      state: 'pending',
      reasons: [checks.length ? `still running: ${running.join(', ')}` : 'no checks reported for this commit yet'],
      next: `fw pr ${id} again`,
      url: pull.url,
    };
  }

  const record = readRecord(project);
  const entry = record.commits[sha] ?? { reruns: 0, failures: [] };
  const failed = checks.filter((c) => c.bucket === 'fail' || c.bucket === 'cancel');
  if (!failed.length) {
    if (entry.failures.length) {
      return {
        state: 'flaky',
        reasons: [`failed on this commit, then passed when rerun with no change:`, ...entry.failures],
        next: 'a human looks at the flaky test (only a human changes a locked test); the PR itself is green',
        human: true,
        url: pull.url,
      };
    }
    return { state: 'green', reasons: ['every check passed on the head commit'], next: '', url: pull.url };
  }

  const found = failures(project, failed);
  if (entry.reruns === 0) {
    for (const run of new Set(found.map((f) => f.run).filter(Boolean))) gh(project, ['run', 'rerun', run, '--failed']);
    record.commits[sha] = { reruns: 1, failures: found.map((f) => f.text) };
    writeRecord(project, record);
    return {
      state: 'rerun',
      reasons: ['failed on this commit; the failed jobs run once more, to tell a flaky test from a real failure:', ...found.map((f) => f.text)],
      next: `fw pr ${id} again`,
      url: pull.url,
    };
  }

  const outside = found.filter((f) => f.outside || NOT_RUN.test(f.text));
  if (outside.length) {
    return {
      state: 'infra',
      reasons: ['failed twice, outside what code fixes (setup, runner, a command that did not run):', ...outside.map((f) => f.text)],
      next: 'a human looks: the CI setup or the runner, not the feature\'s code',
      human: true,
      url: pull.url,
    };
  }

  const signature = found.map((f) => f.text).sort().join('\n');
  if (!entry.signature) {
    entry.signature = signature;
    record.commits[sha] = entry;
    writeRecord(project, record);
  }
  const rounds = Object.values(record.commits).filter((c) => c.signature);
  const same = rounds.filter((c) => c.signature === signature).length;
  if (same >= 3 || rounds.length > project.config.maxIterations) {
    return {
      state: 'stuck',
      reasons: [
        same >= 3 ? `the same failure on ${same} commits: two fixes did not change it` : `${rounds.length} commits failed in CI, more than maxIterations (${project.config.maxIterations})`,
        ...found.map((f) => f.text),
      ],
      next: `write what you tried under "Blocked on" in ${project.feature(id).progress}, commit, and stop: a human decides`,
      human: true,
      url: pull.url,
    };
  }
  return {
    state: 'failing',
    reasons: found.map((f) => f.text),
    next: `fix the code (never a locked test; another feature's AC that this spec contradicts is a stop), commit, fw verify ${id}, the evaluator, commit the report, git push, then fw pr ${id}`,
    url: pull.url,
  };
}

/** Polls gh pr checks until every check settled or `wait` seconds passed. */
function waitForChecks(project, number, wait) {
  const every = Number(process.env.FW_PR_POLL_SECONDS ?? 20) * 1000;
  const deadline = Date.now() + wait * 1000;
  for (;;) {
    const r = gh(project, ['pr', 'checks', String(number), '--json', 'name,state,bucket,link,workflow']);
    const checks = Array.isArray(r.json) ? r.json : [];
    if (checks.length && checks.every((c) => SETTLED.has(c.bucket))) return checks;
    if (Date.now() + every > deadline) return checks;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, every);
  }
}

/**
 * What failed, from the failed jobs' logs: fw check's problems, or the job's name when the failure is outside fw check.
 * @returns {Array<{ text: string, run: string | null, outside: boolean }>}
 */
function failures(project, failed) {
  const out = [];
  // a job that only joins others ("fw check" over "fw check (e2e 1/4)" ...) fails because they did: their logs say why
  const joining = (c) => failed.some((o) => o !== c && o.name.startsWith(`${c.name} (`));
  for (const check of failed.filter((c) => !joining(c))) {
    const run = /\/actions\/runs\/(\d+)/.exec(check.link ?? '')?.[1] ?? null;
    const log = run ? gh(project, ['run', 'view', run, '--log-failed']).stdout : '';
    const problems = fwProblems(log);
    if (problems.length) out.push(...problems.map((text) => ({ text, run, outside: false })));
    else out.push({ text: `${check.name}: ${check.bucket === 'cancel' ? 'cancelled' : 'failed'} outside fw check${check.link ? ` (${check.link})` : ''}`, run, outside: true });
  }
  return [...new Map(out.map((f) => [f.text, f])).values()];
}

/** The problems fw check printed under "fw check failed:" in a job log (gh's prefixes and timestamps removed). */
export function fwProblems(log) {
  const text = log.split('\n').map((l) => l.split('\t').pop().replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z ?/, ''));
  const problems = [];
  let inside = false;
  for (const line of text) {
    if (/fw check failed:/.test(line)) inside = true;
    else if (inside && /^\s+- /.test(line)) problems.push(line.replace(/^\s+- /, '').trim());
    else if (inside && line.trim() && !/^\s{4,}/.test(line)) inside = false;
  }
  return problems;
}

/** Runs gh; parses JSON stdout when there is any (gh pr checks exits non-zero for failed or pending checks). */
function gh(project, args) {
  const r = spawnSync(process.env.FW_GH || 'gh', args, { cwd: project.root, encoding: 'utf8' });
  if (r.error) throw new FwError(`gh is not available (${r.error.message}): install the GitHub CLI and sign in (gh auth login).`, EXIT.NEEDS_HUMAN);
  let json = null;
  try {
    json = r.stdout.trim() ? JSON.parse(r.stdout) : null;
  } catch {
    json = null;
  }
  const ok = r.status === 0 || json != null;
  return { ok, json, stdout: r.stdout, error: (r.stderr || r.stdout).trim() || `gh ${args.join(' ')} exited ${r.status}` };
}

/** .git/fw-pr.json: per head commit, whether fw reran its failed jobs, what failed first, and the failure it settled on. */
function readRecord(project) {
  const record = readJson(gitPath('fw-pr.json', project.root));
  return record?.commits ? record : { commits: {} };
}

function writeRecord(project, record) {
  writeFileSync(gitPath('fw-pr.json', project.root), `${JSON.stringify(record, null, 2)}\n`);
}
