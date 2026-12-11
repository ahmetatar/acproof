import { designLint, designState } from './design.js';
import { EXIT, FwError, print, runShell, tail } from './core.js';
import { changedSince } from './git.js';
import { effectiveVerdict, lockHash, lockProblems, readLock, readReport } from './approval.js';
import { flaggedAtHead } from './guard.js';
import { CONFIG_FILE, loadSpec } from './project.js';
import { AC_TYPES } from './schemas.js';
import { withApprovedTests } from './testroots.js';

/**
 * Where a feature stands, and the checks that decide it:
 *   state  a feature's state, computed from its files, and what moves it on
 *   gates  the project-wide commands every verification runs first, and the done features' AC tests
 */

/** @typedef {import('./project.js').Project} Project */

// ── state ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A feature's state, computed from its files. Nothing stores it.
 *
 *   no-spec      in the plan, no spec.md yet               → agent writes the spec
 *   draft        spec.md, not approved                     → human approves (fw approve)
 *   approved     locked, not verified yet                  → agent implements, then fw verify
 *   lock-broken  a locked file changed or is missing       → agent restores it
 *                (strict: also a locked file of the design system)
 *   stale        the report is for other code or another approval → fw verify again
 *   failing      the report has a failed check             → agent fixes, then fw verify
 *   unevaluated  tests pass, the evaluator has not judged  → the evaluator agent runs fw judge
 *   needs-human  a manual AC or an evaluator question      → human signs off (fw signoff)
 *   done         every AC passes for this approval
 */
export const STATES = ['no-spec', 'draft', 'approved', 'lock-broken', 'stale', 'failing', 'unevaluated', 'needs-human', 'done'];

/** What moves each state on, and who does it. `<id>` stands for the feature's id. */
export const NEXT_ACTION = {
  'no-spec': 'write the spec: fw new <id>, then the spec skill',
  draft: 'human: review the spec, then fw approve <id>',
  approved: 'implement, then fw verify <id>',
  'lock-broken': 'restore the locked files (git checkout), or a human reopens the spec',
  stale: 'fw verify <id>',
  failing: 'fix what failed, commit, then fw verify <id>',
  unevaluated: 'start the feature-workflow:evaluator agent with "Evaluate <id>"',
  'needs-human': 'human: check the listed ACs, then fw signoff <id> <AC>',
  done: '—',
};

/** The states only a human can move on. */
export const NEEDS_HUMAN_STATES = new Set(['draft', 'needs-human']);

/**
 * A feature's state and why.
 * @param {Project} project
 * @param {string} id
 * @param {{ strict?: boolean }} [options] strict: the report must be for exactly the code in the working tree (used by
 *   `fw status <id>`); the feature's notes (report, progress.md, tasks.md) may change after it. Otherwise a passing
 *   report for the current approval is enough (earlier features in the plan).
 * @returns {{ state: string, reasons: string[] }} state: one of STATES
 */
export function featureState(project, id, { strict = false } = {}) {
  const f = project.feature(id);
  if (!project.exists(f.spec)) return { state: 'no-spec', reasons: [] };
  const lock = readLock(project, id);
  if (!lock) return { state: 'draft', reasons: [] };

  const broken = [...lockProblems(project, lock), ...tampered(project, id, lock)];
  if (strict) {
    const design = designState(project);
    if (design?.state === 'lock-broken') broken.push(...design.reasons);
  }
  if (broken.length) return { state: 'lock-broken', reasons: broken };

  const report = readReport(project, id);
  if (!report) return { state: 'approved', reasons: [] };
  if (report.lockHash !== lockHash(project, id)) {
    return { state: 'stale', reasons: ['the report was made before the current approval'] };
  }
  if (strict) {
    const notes = new Set(noteFiles(project, id));
    let changed;
    try {
      changed = changedSince(report.commit, project.root).filter((p) => !notes.has(p));
    } catch {
      return { state: 'stale', reasons: [`the report's commit ${report.commit} is not in this repository`] };
    }
    if (changed.length) {
      return { state: 'stale', reasons: [`changed since the verified commit: ${summarise(changed)}`] };
    }
  }

  // fw verify writes only pending and fail; pass and needs-human come from fw judge, which records its run
  const judged = report.acs.filter((ac) => ac.verdict === 'pass' || ac.verdict === 'needs-human');
  if (judged.length && !report.evaluator?.ran) {
    return { state: 'stale', reasons: [`the report has verdicts no evaluator run gave (${judged.map((ac) => ac.id).join(', ')})`] };
  }

  const gateFailures = report.gates.filter((g) => g.code !== 0).map((g) => `gate failed: ${g.command} (exit ${g.code})`);
  const regressions = (report.regressions ?? []).filter((r) => r.code !== 0).map(regressionProblem);
  const failures = report.acs
    .filter((ac) => effectiveVerdict(report, ac) === 'fail')
    .map((ac) => `${ac.id}: ${ac.reason}`);
  if (gateFailures.length || regressions.length || failures.length) {
    return { state: 'failing', reasons: [...gateFailures, ...regressions, ...failures] };
  }

  if (report.acs.some((ac) => ac.verdict === 'pending')) {
    return { state: 'unevaluated', reasons: ['the tests pass; the evaluator has not judged the ACs yet'] };
  }

  const open = report.acs
    .filter((ac) => effectiveVerdict(report, ac) === 'needs-human')
    .map((ac) => `${ac.id}: ${ac.reason}`);
  if (open.length) return { state: 'needs-human', reasons: open };

  return { state: 'done', reasons: [] };
}

/**
 * The feature's guarded files whose content at HEAD a Bash command committed around fw (the hook flagged it). Empty
 * where the hook never ran (CI).
 * @param {Project} project
 * @param {string} id
 * @param {{ files?: Record<string, string> }} lock
 * @returns {string[]} reasons
 */
export function tampered(project, id, lock) {
  const f = project.feature(id);
  const paths = [f.lock, f.report, f.reportMd, CONFIG_FILE, ...Object.keys(lock.files || {})];
  return flaggedAtHead(project, paths).map((p) => `${p} at HEAD was committed around fw (the hook flagged it): commit it as fw wrote it (git checkout <that commit>^ -- <file>), or drop that commit`);
}

/**
 * The feature's files that are not code: a change to them after fw verify leaves the report valid.
 * @param {Project} project
 * @param {string} id
 * @returns {string[]} repo-relative
 */
export function noteFiles(project, id) {
  const f = project.feature(id);
  return [f.report, f.reportMd, f.progress, f.tasks];
}

/**
 * The exit code a command ends with for a state: 0 done, 2 a human must act, 1 the agent can move it on.
 * @param {string} state
 * @returns {number}
 */
export function exitCodeFor(state) {
  if (state === 'done') return EXIT.OK;
  if (state === 'no-spec' || NEEDS_HUMAN_STATES.has(state)) return EXIT.NEEDS_HUMAN;
  return EXIT.NOT_DONE;
}

/** The first `max` paths, and how many more. */
function summarise(paths, max = 5) {
  return paths.length <= max ? paths.join(', ') : `${paths.slice(0, max).join(', ')} and ${paths.length - max} more`;
}

// ── gates ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Runs the gates from config.json, and fw design lint when there is a design system; prints one line each.
 * @param {Project} project
 * @returns {Array<{ command: string, code: number, output: string }>} output only for a failure
 */
export function runGates(project) {
  const results = project.config.gates.map((command) => {
    const r = runShell(command, { cwd: project.root });
    print(`  gate  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${command}`);
    return { command, code: r.code, output: r.code === 0 ? '' : tail(r.output) };
  });
  if (project.designDir) {
    const { problems } = designLint(project);
    print(`  gate  ${problems.length ? 'FAIL' : 'ok  '}  fw design lint`);
    results.push({ command: 'fw design lint', code: problems.length ? 1 : 0, output: tail(problems.join('\n')) });
  }
  return results;
}

/**
 * The AC types of the done features that every verification runs again (`regression` in config.json).
 * @param {Project} project
 * @returns {string[]}
 */
export function regressionTypes(project) {
  const value = project.config.regression;
  const automated = AC_TYPES.filter((t) => t !== 'manual');
  if (!Array.isArray(value) || value.some((t) => !automated.includes(t))) {
    throw new FwError(`"regression" in ${CONFIG_FILE} is a list of AC types (${automated.join(', ')}), or [] for none; it is ${JSON.stringify(value)}.`);
  }
  return value;
}

/**
 * The AC tests of `types` of each done feature: a change that breaks one is a failure of the feature at hand (fw verify,
 * fw gates) or of the pull request (fw check --regression). Each runs with its own feature's test roots as approved.
 * A feature whose locked files changed is a failure too. Prints one line each.
 * @param {Project} project
 * @param {{ ids?: string[], exclude?: string[], types?: string[] }} [options] ids: the features to look at (default
 *   all); exclude: features to leave out (the one at hand); types: default `regression` in config.json
 * @returns {Array<{ feature: string, ac: string | null, type: string | null, run: string | null, code: number, output: string }>}
 *   ac null: the feature's locked files changed (output says which)
 */
export function runRegressions(project, { ids = project.featureIds(), exclude = [], types = regressionTypes(project) } = {}) {
  const results = [];
  if (!types.length) return results;
  for (const other of ids) {
    if (exclude.includes(other)) continue;
    const { state, reasons } = featureState(project, other);
    if (state === 'lock-broken') {
      print(`  regr  FAIL  ${other}  locked files changed`);
      results.push({ feature: other, ac: null, type: null, run: null, code: 1, output: tail(reasons.join('\n')) });
      continue;
    }
    if (state !== 'done') continue;
    const acs = loadSpec(project, other).spec.acs.filter((ac) => types.includes(ac.type));
    if (!acs.length) continue;
    const runAll = () => acs.map((ac) => {
      const r = runShell(ac.run, { cwd: project.root });
      print(`  regr  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${other} ${ac.id}  ${ac.run}`);
      return { feature: other, ac: ac.id, type: ac.type, run: ac.run, code: r.code, output: r.code === 0 ? '' : tail(r.output) };
    });
    // a lock from before test roots were recorded: its feature stays done, its tests run with the roots as they are
    const lock = readLock(project, other);
    results.push(...(lock.tests ? withApprovedTests(project, other, lock, runAll) : runAll()));
  }
  return results;
}

/** A failed entry of runRegressions, as a reason. */
export function regressionProblem(r) {
  return r.ac
    ? `regression: ${r.feature} ${r.ac} fails (exit ${r.code}): ${r.run}`
    : `regression: ${r.feature}'s locked files changed: ${r.output}`;
}
