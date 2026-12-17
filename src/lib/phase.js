import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AcproofError, UsageError, readJson } from './core.js';
import { buildOrder, phases } from './docs.js';
import { currentBranch, git, gitPath, refExists } from './git.js';
import { LEDGER } from './guard.js';
import { loadPlan, loadProject } from './project.js';
import { featureState } from './state.js';

/**
 * A phase: the features of the plan at one dependency depth (docs.js phases). Phase 0 depends on nothing; the
 * features of one phase never depend on each other. Each feature still lives on its own branch, so a phase's state is
 * read from each feature's branch, not from the checked-out one.
 *
 * A phase run (acproof start --phase) is the agent building a phase in one session: the Stop hook, once the feature of
 * the checked-out branch lets it stop, sends it on to the next feature of the phase it can move on (hook.js).
 */

const RUN = 'acproof-phase-run';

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
 * Where a feature's state is read: its branch, or the base once the branch is gone (merged and deleted), or nowhere
 * yet.
 * @param {Project} project
 * @param {string} id
 * @returns {string | null} a branch name; null when neither exists
 */
export function featureRef(project, id) {
  const branch = `${project.config.featureBranch}${id}`;
  if (refExists(`refs/heads/${branch}`, project.root)) return branch;
  return refExists(`refs/heads/${project.config.base}`, project.root) ? project.config.base : null;
}

/**
 * The state of each feature of phase `n`, each read on its own branch as acproof status <id> reads it there (strict).
 * The checked-out branch is read from the working tree, uncommitted changes and all; any other branch from its last
 * commit, in a throwaway worktree.
 * @param {Project} project
 * @param {number} n
 * @returns {Array<{ id: string, ref: string | null, state: string, reasons: string[] }>} in build order
 */
export function phaseStates(project, n) {
  const here = currentBranch(project.root);
  return phaseFeatures(project, n).map((id) => {
    const ref = featureRef(project, id);
    if (!ref) return { id, ref, state: 'no-spec', reasons: [`no branch ${project.config.featureBranch}${id} yet`] };
    const read = (p) => featureState(p, id, { strict: true });
    return { id, ref, ...(ref === here ? read(project) : atRef(project, ref, read)) };
  });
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
