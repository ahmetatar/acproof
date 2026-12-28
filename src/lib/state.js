import { EXIT, AcproofError, print, tail } from './core.js';
import { extensionGates, extensionLockProblems } from './extensions.js';
import { changedSince } from './git.js';
import { effectiveVerdict, featureLockProblems, lockHash, readLock, readReport } from './approval.js';
import { flaggedAtHead } from './guard.js';
import { CALIBRATION, CONFIG_FILE, loadPlan, loadSpec } from './project.js';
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
 *   draft        spec.md, not approved                     → human approves (acproof approve)
 *   approved     locked, not verified yet                  → agent implements, then acproof verify
 *   lock-broken  a locked file changed or is missing       → agent restores it
 *                (strict: also a file an extension locked)
 *   stale        the report is for other code or another approval, or does not record
 *                exactly the spec's ACs → acproof verify again
 *   failing      the report has a failed check             → agent fixes, then acproof verify
 *   unevaluated  tests pass, the evaluator has not judged  → the evaluator agent runs acproof judge
 *   needs-human  a manual AC or an evaluator question      → human signs off (acproof signoff)
 *   done         every AC passes for this approval
 */
export const STATES = ['no-spec', 'draft', 'approved', 'lock-broken', 'stale', 'failing', 'unevaluated', 'needs-human', 'done'];

/** What moves each state on, and who does it. `<id>` stands for the feature's id. */
export const NEXT_ACTION = {
  'no-spec': 'write the spec: acproof new <id>, then the spec skill',
  draft: 'human: review the spec, then acproof approve <id>',
  approved: 'implement, then acproof verify <id>',
  'lock-broken': 'restore the locked files (git checkout), or a human reopens the spec',
  stale: 'acproof verify <id>',
  failing: 'fix what failed, commit, then acproof verify <id>',
  unevaluated: 'start the acproof:evaluator agent with "Evaluate <id>"',
  'needs-human': 'human: check the listed ACs, then acproof signoff <id> <AC>; acproof reopen <id> when an AC test must change',
  done: '—',
};

/** The states only a human can move on. */
export const NEEDS_HUMAN_STATES = new Set(['draft', 'needs-human']);

/**
 * A feature's state and why.
 * @param {Project} project
 * @param {string} id
 * @param {{ strict?: boolean }} [options] strict: the report must be for exactly the code in the working tree (used by
 *   `acproof status <id>`); the feature's notes (report, progress.md) may change after it. Otherwise a
 *   passing report for the current approval is enough (earlier features in the plan).
 * @returns {{ state: string, reasons: string[] }} state: one of STATES
 */
export function featureState(project, id, { strict = false } = {}) {
  const f = project.feature(id);
  if (!project.exists(f.spec)) return { state: 'no-spec', reasons: [] };
  const lock = readLock(project, id);
  if (!lock) return { state: 'draft', reasons: [] };

  const broken = [...featureLockProblems(project, lock), ...tampered(project, id, lock)];
  if (strict) broken.push(...extensionLockProblems(project));
  if (broken.length) return { state: 'lock-broken', reasons: broken };

  const report = readReport(project, id);
  if (!report) return { state: 'approved', reasons: [] };
  if (report.lockHash !== lockHash(project, id)) {
    return { state: 'stale', reasons: ['the report was made before the current approval'] };
  }
  const mismatch = reportMismatch(report, loadSpec(project, id).spec);
  if (mismatch.length) return { state: 'stale', reasons: mismatch };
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

  // acproof verify writes only pending and fail; pass and needs-human come from acproof judge, which records its run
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
 * How a report does not record the approved spec's ACs: acproof verify writes one entry per AC, with the AC's type and
 * the command it ran. A report with an AC missing, twice, unknown, or of another type or command cannot make a feature
 * done.
 * @param {any} report report.json's content
 * @param {{ acs: Array<{ id: string, type: string, run?: string }> }} spec the approved spec
 * @returns {string[]} reasons; empty when the report records exactly the spec's ACs
 */
export function reportMismatch(report, spec) {
  if (!Array.isArray(report.acs) || !Array.isArray(report.gates)) {
    return ['the report is not one acproof verify wrote: it has no list of ACs or gates'];
  }
  const problems = [];
  const counts = new Map();
  for (const ac of report.acs) counts.set(ac?.id, (counts.get(ac?.id) ?? 0) + 1);
  const approved = new Map(spec.acs.map((ac) => [ac.id, ac]));
  const missing = spec.acs.filter((ac) => !counts.has(ac.id)).map((ac) => ac.id);
  const twice = [...counts].filter(([, n]) => n > 1).map(([acId]) => acId);
  const unknown = [...counts.keys()].filter((acId) => !approved.has(acId));
  const changed = report.acs
    .filter((ac) => approved.has(ac?.id))
    .filter((ac) => {
      const want = approved.get(ac.id);
      return ac.type !== want.type || (ac.run ?? null) !== (want.type === 'manual' ? null : want.run);
    })
    .map((ac) => ac.id);
  if (missing.length) problems.push(`the report has no record of ${missing.join(', ')}`);
  if (twice.length) problems.push(`the report records ${twice.join(', ')} more than once`);
  if (unknown.length) problems.push(`the report records ACs the spec does not have: ${unknown.map(String).join(', ')}`);
  if (changed.length) problems.push(`the report's ${[...new Set(changed)].join(', ')} ran another type or command than the spec says`);
  return problems;
}

/**
 * The feature's guarded files whose content at HEAD a Bash command committed around acproof (the hook flagged it).
 * Empty where the hook never ran (CI).
 * @param {Project} project
 * @param {string} id
 * @param {{ files?: Record<string, string> }} lock
 * @returns {string[]} reasons
 */
export function tampered(project, id, lock) {
  const f = project.feature(id);
  const paths = [f.lock, f.report, f.reportMd, CONFIG_FILE, ...Object.keys(lock.files || {})];
  return flaggedAtHead(project, paths).map((p) => `${p} at HEAD was committed around acproof (the hook flagged it): commit it as acproof wrote it (git checkout <that commit>^ -- <file>), or drop that commit`);
}

/**
 * The feature's files that are not code: a change to them after acproof verify leaves the report valid.
 * calibration.json too: an overrule changes what later evaluators read, not the code or this report.
 * tasks.md: acproof wrote one per feature before 2.0; projects still have them.
 * @param {Project} project
 * @param {string} id
 * @returns {string[]} repo-relative
 */
export function noteFiles(project, id) {
  const f = project.feature(id);
  return [f.report, f.reportMd, f.progress, `${f.dir}/tasks.md`, CALIBRATION];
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
 * Runs the gates from config.json, then the extensions' gates; prints one line each.
 * @param {Project} project
 * @returns {Array<{ command: string, code: number, output: string }>} output only for a failure
 */
export function runGates(project) {
  const results = project.config.gates.map((command) => {
    const r = project.run(command);
    print(`  gate  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${command}`);
    return { command, code: r.code, output: r.code === 0 ? '' : tail(r.output) };
  });
  for (const gate of extensionGates(project)) {
    const r = gate.run();
    print(`  gate  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${gate.command}`);
    results.push({ command: gate.command, code: r.code, output: r.code === 0 ? '' : tail(r.output) });
  }
  return results;
}

/**
 * The AC types of the done features that every verification runs again (`regression` in config.json).
 * @param {Project} project
 * @returns {string[]}
 */
export function regressionTypes(project) {
  return typesSetting(project, 'regression');
}

/** The AC types a list in config.json names; throws when it is not such a list. */
export function typesSetting(project, key) {
  const value = project.config[key];
  const automated = AC_TYPES.filter((t) => t !== 'manual');
  if (!Array.isArray(value) || value.some((t) => !automated.includes(t))) {
    throw new AcproofError(`"${key}" in ${CONFIG_FILE} is a list of AC types (${automated.join(', ')}), or [] for none; it is ${JSON.stringify(value)}.`);
  }
  return value;
}

/**
 * The done features a local verification of `id` runs again: what it depends on in PLAN.md, directly or not, since a
 * change most likely breaks what it builds on. Every other done feature is CI's (acproof check --regression), so a
 * verification costs the same in a project of hundreds of features. Empty without a plan. Which types run is the
 * project's (`regression` in config.json): what is cheap here differs by stack.
 * @param {Project} project
 * @param {string} id
 * @returns {string[]}
 */
export function regressionScope(project, id) {
  const plan = loadPlan(project);
  if (!plan) return [];
  const byId = new Map(plan.features.map((f) => [f.id, f]));
  const seen = new Set();
  const visit = (f) => {
    for (const d of f?.dependsOn ?? []) {
      if (seen.has(d) || d === id) continue;
      seen.add(d);
      visit(byId.get(d));
    }
  };
  visit(byId.get(id));
  return [...seen].sort();
}

/**
 * The AC tests of `types` of each done feature: a change that breaks one is a failure of the feature at hand (acproof verify,
 * acproof gates) or of the pull request (acproof check --regression). Each runs with its own feature's test roots as
 * approved. A feature whose locked files changed is a failure too. Prints one line each.
 * @param {Project} project
 * @param {{ ids?: string[], exclude?: string[], types?: string[], shard?: { index: number, count: number }, env?: Record<string, string> }} [options]
 *   ids: the features to look at (default all); exclude: features to leave out (the one at hand); types: default
 *   `regression` in config.json; shard: run only every count-th AC test, from the index-th (1-based), counted over
 *   every feature in order, so `count` CI jobs with index 1..count together run each test once; env: variables for the
 *   tests (acproof check --fuzz)
 * @returns {Array<{ feature: string, ac: string | null, type: string | null, run: string | null, code: number, output: string }>}
 *   ac null: the feature's locked files changed (output says which)
 */
export function runRegressions(project, { ids = project.featureIds(), exclude = [], types = regressionTypes(project), shard = null, env } = {}) {
  const results = [];
  if (!types.length) return results;
  let position = 0;
  const mine = () => !shard || position++ % shard.count === shard.index - 1;
  for (const other of ids) {
    if (exclude.includes(other)) continue;
    const { state, reasons } = featureState(project, other);
    if (state === 'lock-broken') {
      print(`  regr  FAIL  ${other}  locked files changed`);
      results.push({ feature: other, ac: null, type: null, run: null, code: 1, output: tail(reasons.join('\n')) });
      continue;
    }
    if (state !== 'done') continue;
    const acs = loadSpec(project, other).spec.acs.filter((ac) => types.includes(ac.type)).filter(mine);
    if (!acs.length) continue;
    const runAll = () => acs.map((ac) => {
      const r = project.run(ac.run, env);
      print(`  regr  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${other} ${ac.id}  ${ac.run}`);
      return { feature: other, ac: ac.id, type: ac.type, run: ac.run, code: r.code, output: r.code === 0 ? '' : tail(r.output) };
    });
    results.push(...withApprovedTests(project, other, readLock(project, other), runAll));
  }
  return results;
}

/** A failed entry of runRegressions, as a reason. */
export function regressionProblem(r) {
  return r.ac
    ? `regression: ${r.feature} ${r.ac} fails (exit ${r.code}): ${r.run}`
    : `regression: ${r.feature}'s locked files changed: ${r.output}`;
}
