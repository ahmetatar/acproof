import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AcproofError, UsageError, readJson } from './core.js';
import { buildOrder, phases } from './docs.js';
import { currentBranch, git, gitPath, hasOwnWork, refExists } from './git.js';
import { LEDGER } from './guard.js';
import { loadPlan, loadProject } from './project.js';
import { featureState } from './state.js';
import { runningAcproof, swapPending } from './testroots.js';

/**
 * A phase: the features of the plan at one dependency depth (docs.js phases). Phase 0 depends on nothing; the
 * features of one phase never depend on each other. The specs are written and approved on the base; each feature is
 * built on its own branch, so a phase's state is read from each feature's branch, not from the checked-out one.
 *
 * A phase run (acproof start --phase) is the agent building a phase in one session: the Stop hook, once the feature of
 * the checked-out branch lets it stop, sends it on to the next feature of the phase it can move on (hook.js).
 */

const RUN = 'acproof-phase-run';
const BUILDS = 'acproof-builds';

/** @typedef {import('./project.js').Project} Project */

/**
 * The phase argument, checked.
 * @param {string} value
 * @returns {number}
 */
export function phaseArg(value) {
  if (!/^\d+$/.test(value)) throw new UsageError(`"${value}" is not a phase: a number, 0 for the features that depend on nothing (acproof plan lists them).`);
  return Number(value);
}

/**
 * The features of phase `n`, in build order. Throws without a plan, or when the plan has no such phase.
 * @param {Project} project
 * @param {number} n
 * @returns {string[]}
 */
export function phaseFeatures(project, n) {
  const plan = loadPlan(project);
  if (!plan) throw new AcproofError(`phases come from ${project.planPath}, which lists no features yet.`);
  const phase = phases(plan);
  const ids = buildOrder(plan).map((f) => f.id).filter((id) => phase.get(id) === n);
  if (!ids.length) throw new AcproofError(`${project.planPath} has no phase ${n}: its phases are 0 to ${Math.max(...phase.values())} (acproof plan).`);
  return ids;
}

/**
 * Where a feature's state is read: its branch, or the base while the branch has nothing of its own (not created yet, or
 * merged), or nowhere yet. The checked-out branch counts as it is: work on it may be uncommitted.
 * @param {Project} project
 * @param {string} id
 * @returns {string | null} a branch name; null when neither exists
 */
export function featureRef(project, id) {
  const branch = `${project.config.featureBranch}${id}`;
  if (refExists(`refs/heads/${branch}`, project.root) && (currentBranch(project.root) === branch || hasOwnWork(project, id))) return branch;
  return refExists(`refs/heads/${project.config.base}`, project.root) ? project.config.base : null;
}

/**
 * The state of each feature, each read on its own branch as acproof status <id> reads it there (strict): the answer is
 * the same whatever branch is checked out. A feature read on the base (merged, its branch gone) is not strict: other
 * features merged after it change files too, and CI's regression run holds it done. The checked-out branch is read from
 * the working tree, uncommitted changes and all; any other from its last commit, in one throwaway worktree per branch.
 * @param {Project} project
 * @param {string[]} ids
 * @returns {Array<{ id: string, ref: string | null, state: string, reasons: string[] }>} in the order of `ids`
 */
export function featureStates(project, ids) {
  const byRef = new Map();
  for (const id of ids) {
    const ref = featureRef(project, id);
    byRef.set(ref, [...(byRef.get(ref) ?? []), id]);
  }
  const states = new Map();
  for (const [ref, group] of byRef) {
    const read = (p) => group.map((id) => [id, featureState(p, id, { strict: ref !== project.config.base })]);
    const rows = ref ? readAt(project, ref, read) : group.map((id) => [id, { state: 'no-spec', reasons: [`no branch ${project.config.featureBranch}${id} yet`] }]);
    for (const [id, state] of rows) states.set(id, { id, ref, ...state });
  }
  return ids.map((id) => states.get(id));
}

/**
 * The state of each feature of phase `n` (featureStates), in build order.
 * @param {Project} project
 * @param {number} n
 */
export function phaseStates(project, n) {
  return featureStates(project, phaseFeatures(project, n));
}

/** `fn` on the project at `ref`: the working tree when it is checked out, else atRef. */
export function readAt(project, ref, fn) {
  return ref === currentBranch(project.root) ? fn(project) : atRef(project, ref, fn);
}

/**
 * Opens a phase run: the Stop hook of the next session that stops builds the phase (hook.js).
 * @param {Project} project
 * @param {number} n
 */
export function openPhaseRun(project, n) {
  writeFileSync(gitPath(RUN, project.root), `${JSON.stringify({ phase: n })}\n`);
}

/**
 * The open phase run of this session: one opened by acproof start --phase and not taken by another session yet is taken
 * by this one. Null when there is none, or it is another session's.
 * @param {Project} project
 * @param {string} session
 * @returns {{ phase: number, session: string, moves?: number, fingerprint?: string } | null}
 */
export function phaseRun(project, session) {
  const file = gitPath(RUN, project.root);
  const run = readJson(file);
  if (!run || !Number.isInteger(run.phase)) return null;
  if (run.session === undefined) {
    const taken = { ...run, session };
    writeFileSync(file, `${JSON.stringify(taken)}\n`);
    return taken;
  }
  return run.session === session ? run : null;
}

/**
 * Updates this session's phase run.
 * @param {Project} project
 * @param {object} run
 */
export function savePhaseRun(project, run) {
  writeFileSync(gitPath(RUN, project.root), `${JSON.stringify(run)}\n`);
}

/**
 * Ends the phase run: the agent may stop.
 * @param {Project} project
 */
export function closePhaseRun(project) {
  rmSync(gitPath(RUN, project.root), { force: true });
}

/**
 * Opens a feature's build (acproof start <id> --build): the Stop hook keeps the next session that stops on it at work
 * until it is done. The record is { <id>: <session>, or null until one takes it }.
 * @param {Project} project
 * @param {string} id
 */
export function openBuild(project, id) {
  writeBuilds(project, { ...readJson(gitPath(BUILDS, project.root)), [id]: null });
}

/**
 * Ends a feature's build, whichever session it belongs to: a new approval is not built until the human asks again.
 * @param {Project} project
 * @param {string} id
 */
export function closeBuild(project, id) {
  const { [id]: closed, ...others } = readJson(gitPath(BUILDS, project.root)) ?? {};
  if (closed !== undefined) writeBuilds(project, others);
}

/**
 * Whether this session builds the feature: its build is open and no other session's (one nobody took yet is taken by
 * this one), or the feature belongs to the phase this session runs.
 * @param {Project} project
 * @param {string} session
 * @param {string} id
 * @returns {boolean}
 */
export function isBuilding(project, session, id) {
  const builds = readJson(gitPath(BUILDS, project.root)) ?? {};
  if (builds[id] === null) {
    writeBuilds(project, { ...builds, [id]: session });
    return true;
  }
  if (builds[id] === session) return true;
  const run = phaseRun(project, session);
  return Boolean(run) && phaseFeatures(project, run.phase).includes(id);
}

function writeBuilds(project, builds) {
  writeFileSync(gitPath(BUILDS, project.root), `${JSON.stringify(builds)}\n`);
}

/**
 * Checks the base out again once the work on the checked-out feature branch is over, so the human does not have to.
 * Only from a feature branch whose feature is done, with nothing uncommitted or untracked and no acproof run going.
 * @param {Project} project
 * @returns {string | null} the base when it switched; null when it left the branch as it is
 */
export function returnToBase(project) {
  const { base, featureBranch } = project.config;
  const branch = currentBranch(project.root);
  if (!branch?.startsWith(featureBranch) || branch === base || !refExists(`refs/heads/${base}`, project.root)) return null;
  if (git(['status', '--porcelain'], project.root) || runningAcproof(project) || swapPending(project)) return null;
  if (featureState(project, branch.slice(featureBranch.length), { strict: true }).state !== 'done') return null;
  try {
    git(['switch', '-q', base], project.root);
  } catch {
    return null; // checked out in another worktree
  }
  return base;
}

/**
 * Runs `fn` on the project as it is at `ref`, in a worktree that is removed afterwards. The worktree gets this
 * repository's record of the files acproof wrote (guard.js), so a commit made around acproof is flagged there too.
 * @template T
 * @param {Project} project
 * @param {string} ref
 * @param {(project: Project) => T} fn
 * @returns {T}
 */
export function atRef(project, ref, fn) {
  const parent = gitPath('acproof-phase', project.root);
  mkdirSync(parent, { recursive: true });
  const dir = join(parent, `${process.pid}-${Date.now()}`);
  git(['worktree', 'add', '-q', '--detach', dir, ref], project.root);
  try {
    const ledger = gitPath(LEDGER, project.root);
    if (existsSync(ledger)) copyFileSync(ledger, gitPath(LEDGER, dir));
    return fn(loadProject(dir));
  } finally {
    try {
      git(['worktree', 'remove', '--force', dir], project.root);
    } catch {
      rmSync(dir, { recursive: true, force: true });
      git(['worktree', 'prune'], project.root);
    }
  }
}
