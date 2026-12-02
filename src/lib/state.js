import { EXIT } from './errors.js';
import { designState } from './design.js';
import { changedSince } from './git.js';
import { lockHash, lockProblems, readLock } from './lock.js';
import { effectiveVerdict, readReport } from './report.js';
import { missingObjects } from './testroots.js';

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

/** What moves each state on, and who does it. */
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

export const NEEDS_HUMAN_STATES = new Set(['draft', 'needs-human']);

/**
 * strict: the report must be for exactly the code in the working tree (used by `fw status <id>`).
 * Otherwise a passing report for the current approval is enough (earlier features in the plan).
 */
export function featureState(project, id, { strict = false } = {}) {
  const f = project.feature(id);
  if (!project.exists(f.spec)) return { state: 'no-spec', reasons: [] };
  const lock = readLock(project, id);
  if (!lock) return { state: 'draft', reasons: [] };

  const broken = lockProblems(project, lock);
  if (strict) {
    const design = designState(project);
    if (design?.state === 'lock-broken') broken.push(...design.reasons);
  }
  if (broken.length) return { state: 'lock-broken', reasons: broken };
  if (strict && lock.tests) {
    const missing = missingObjects(project, lock.tests);
    if (missing.length) {
      return { state: 'needs-human', reasons: [`the approved test roots are not in this repository: ${missing.join(', ')}. Fetch the full history, or re-approve.`] };
    }
  }

  const report = readReport(project, id);
  if (!report) return { state: 'approved', reasons: [] };
  if (report.lockHash !== lockHash(project, id)) {
    return { state: 'stale', reasons: ['the report was made before the current approval'] };
  }
  if (strict) {
    const reportFiles = new Set([f.report, f.reportMd]);
    let changed;
    try {
      changed = changedSince(report.commit, project.root).filter((p) => !reportFiles.has(p));
    } catch {
      return { state: 'stale', reasons: [`the report's commit ${report.commit} is not in this repository`] };
    }
    if (changed.length) {
      return { state: 'stale', reasons: [`changed since the verified commit: ${summarise(changed)}`] };
    }
  }

  const gateFailures = report.gates.filter((g) => g.code !== 0).map((g) => `gate failed: ${g.command} (exit ${g.code})`);
  const failures = report.acs
    .filter((ac) => effectiveVerdict(report, ac) === 'fail')
    .map((ac) => `${ac.id}: ${ac.reason}`);
  if (gateFailures.length || failures.length) return { state: 'failing', reasons: [...gateFailures, ...failures] };

  if (report.acs.some((ac) => ac.verdict === 'pending')) {
    return { state: 'unevaluated', reasons: ['the tests pass; the evaluator has not judged the ACs yet'] };
  }

  const open = report.acs
    .filter((ac) => effectiveVerdict(report, ac) === 'needs-human')
    .map((ac) => `${ac.id}: ${ac.reason}`);
  if (open.length) return { state: 'needs-human', reasons: open };

  return { state: 'done', reasons: [] };
}

export function exitCodeFor(state) {
  if (state === 'done') return EXIT.OK;
  if (state === 'no-spec' || NEEDS_HUMAN_STATES.has(state)) return EXIT.NEEDS_HUMAN;
  return EXIT.NOT_DONE;
}

function summarise(paths, max = 5) {
  return paths.length <= max ? paths.join(', ') : `${paths.slice(0, max).join(', ')} and ${paths.length - max} more`;
}
