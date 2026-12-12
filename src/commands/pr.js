import { spawnSync } from 'node:child_process';
import { EXIT, FwError, bullets, print, printJson } from '../lib/core.js';
import { head } from '../lib/git.js';
import { loadProject, requireFeatureId } from '../lib/project.js';
import { NEXT_ACTION, exitCodeFor, featureState } from '../lib/state.js';

/**
 * fw pr: once the feature is done here and its PR is open, waits for the checks of the PR's head commit. It decides
 * only what it knows for certain: the feature is done for HEAD, HEAD is what the PR shows, and whether that commit's
 * checks passed, failed or still run. What a failed log means is the agent's to read (gh run view --log-failed).
 * It talks to GitHub through the gh CLI; FW_GH names another binary.
 */

/** gh pr checks' buckets that end a wait. */
const SETTLED = new Set(['pass', 'fail', 'skipping', 'cancel']);

export const pr = {
  name: 'pr',
  summary: 'After the PR is open: wait for the checks of its head commit',
  usage: 'fw pr <id> [--wait <seconds>] [--json]',
  description: [
    'Run it once the feature is done (fw status <id> exits 0), pushed, and its PR is open (gh pr create).',
    'Checks that the feature is done for HEAD and that HEAD is the PR\'s head commit, then waits up to',
    '--wait seconds (default 540, under a Bash call\'s 10 minutes; 0: look once) for that commit\'s checks.',
    '  exit 0  every check passed: the PR is ready for the human to review and merge.',
    '  exit 1  not done here, not pushed, checks still running (fw pr again), or a check failed: read',
    '          its log (gh run view <run> --log-failed), fix, commit, fw verify, the evaluator, commit',
    '          the report, push, fw pr again.',
    '  exit 2  a human: the feature needs one here, or the PR is closed.',
    'Uses the gh CLI, signed in; FW_GH names another binary.',
  ],
  options: {
    wait: { type: 'string', description: 'seconds to wait for the checks (default 540; 0: look once)' },
    json: { type: 'boolean', description: 'print machine-readable output' },
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    const result = prState(project, id, parseWait(values.wait));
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
  if (!/^\d+$/.test(value)) throw new FwError('--wait takes whole seconds, such as 540 (0: look once).', EXIT.USAGE);
  return Number(value);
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
      reasons: [`${id} is ${local.state} here, and CI fails what fw status does not call done`, ...local.reasons],
      next: NEXT_ACTION[local.state].replaceAll('<id>', id),
      human: exitCodeFor(local.state) === EXIT.NEEDS_HUMAN,
    };
  }

  const view = gh(project, ['pr', 'view', '--json', 'number,url,state,headRefOid']);
  if (!view.json) {
    return { state: 'no-pr', reasons: [view.error], next: 'push the branch and open its PR: git push -u origin HEAD, then gh pr create' };
  }
  const pull = view.json;
  if (pull.state === 'MERGED') return { state: 'green', reasons: ['merged'], next: '', url: pull.url };
  if (pull.state !== 'OPEN') {
    return { state: 'closed', reasons: [`the PR is ${String(pull.state).toLowerCase()}`], next: 'a human decides: reopen it or open a new one', human: true, url: pull.url };
  }
  const sha = head(project.root);
  if (pull.headRefOid !== sha) {
    return {
      state: 'not-pushed',
      reasons: [`the PR's head is ${String(pull.headRefOid).slice(0, 12)}, HEAD here is ${sha.slice(0, 12)}`],
      next: `git push, then fw pr ${id}`,
      url: pull.url,
    };
  }

  // gh pr checks reports the PR's head commit, which is HEAD: never an earlier push's results
  const checks = waitForChecks(project, pull.number, wait);
  const running = checks.filter((c) => !SETTLED.has(c.bucket));
  if (!checks.length || running.length) {
    return {
      state: 'pending',
      reasons: [checks.length ? `still running: ${running.map((c) => c.name).join(', ')}` : 'no checks reported for this commit yet'],
      next: `fw pr ${id} again`,
      url: pull.url,
    };
  }
  const failed = checks.filter((c) => c.bucket === 'fail' || c.bucket === 'cancel');
  if (failed.length) {
    return {
      state: 'failing',
      reasons: failed.map((c) => `${c.name}: ${c.bucket === 'cancel' ? 'cancelled' : 'failed'}${c.link ? ` ${c.link}` : ''}`),
      next: `read the failed logs (gh run view <run> --log-failed), fix the code (never a locked test), commit, fw verify ${id}, the evaluator, commit the report, git push, then fw pr ${id}`,
      url: pull.url,
    };
  }
  return { state: 'green', reasons: ['every check on the head commit passed'], next: '', url: pull.url };
}

/** Polls gh pr checks until every check settled or `wait` seconds passed. */
function waitForChecks(project, number, wait) {
  const every = Number(process.env.FW_PR_POLL_SECONDS ?? 20) * 1000;
  const deadline = Date.now() + wait * 1000;
  for (;;) {
    const r = gh(project, ['pr', 'checks', String(number), '--json', 'name,bucket,link']);
    const checks = Array.isArray(r.json) ? r.json : [];
    if (checks.length && checks.every((c) => SETTLED.has(c.bucket))) return checks;
    if (Date.now() + every > deadline) return checks;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, every);
  }
}

/** Runs gh, parsing its JSON stdout when there is any (gh pr checks exits non-zero for failed or pending checks). */
function gh(project, args) {
  const r = spawnSync(process.env.FW_GH || 'gh', args, { cwd: project.root, encoding: 'utf8' });
  if (r.error) throw new FwError(`gh is not available (${r.error.message}): install the GitHub CLI and sign in (gh auth login).`, EXIT.NEEDS_HUMAN);
  let json = null;
  try {
    json = r.stdout.trim() ? JSON.parse(r.stdout) : null;
  } catch {
    json = null;
  }
  return { json, error: (r.stderr || r.stdout).trim() || `gh ${args.join(' ')} exited ${r.status}` };
}
