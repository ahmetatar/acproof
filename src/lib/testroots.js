import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { EXIT, FwError } from './errors.js';
import { git, gitPath } from './git.js';
import { CONFIG_FILE } from './project.js';

/**
 * The test roots (`testRoots` in config.json): the folders and files that hold the tests and everything they rely on
 * (helpers, fixtures, runner config). `fw approve` records each root as one git object; `fw verify` runs the AC tests
 * with those objects in place of the working tree's, so changing a helper after approval cannot change a verdict.
 * A root's entry: { mode, object } (a tree for a folder, a blob for a file), or null when it did not exist.
 */

export function testRoots(project) {
  const roots = project.config.testRoots;
  if (!Array.isArray(roots)) return [];
  return [...new Set(roots.map((r) => String(r).trim().replace(/^\.\//, '').replace(/\/+$/, '')).filter(Boolean))];
}

/** True when `file` (repo-relative) is a root or inside one. */
export function inRoots(file, roots) {
  return roots.some((r) => file === r || file.startsWith(`${r}/`));
}

/** Each root as the working tree has it now (untracked files included, ignored ones not). Writes the objects. */
export function snapshotRoots(project, roots) {
  return withIndex(project, 'snapshot', (env) => {
    const present = roots.filter((r) => project.exists(r));
    if (present.length) git(['add', '-A', '--', ...present], project.root, env);
    const tree = git(['write-tree'], project.root, env);
    const entries = {};
    for (const r of roots) {
      const line = git(['ls-tree', tree, '--', r], project.root);
      const [mode, , object] = line.split(/\s+/);
      entries[r] = line ? { mode, object } : null;
    }
    return entries;
  });
}

/** Stages the roots as the working tree has them (what snapshotRoots records), so the commit holds the approved objects. */
export function stageRoots(project, roots) {
  const present = roots.filter((r) => project.exists(r) || git(['ls-files', '--', r], project.root));
  if (present.length) git(['add', '-A', '--', ...present], project.root);
}

/**
 * Runs `fn(swapped)` with the approved test roots of `lock` in the working tree, then puts the working tree's back
 * (uncommitted changes in them included). `swapped`: the roots that differed. Ignored files are left alone.
 * Ctrl-C or SIGTERM during the run stops the test, puts the roots back, then exits. A run killed outright (SIGKILL)
 * leaves a marker; the next run puts the roots back, if nothing touched them since.
 */
export function withApprovedTests(project, id, lock, fn) {
  restoreTests(project);
  const approved = approvedTests(project, id, lock);
  const roots = Object.keys(approved);
  const now = snapshotRoots(project, roots);
  const swapped = roots.filter((r) => !same(now[r], approved[r]));
  if (!swapped.length) return fn(swapped);

  const missing = missingObjects(project, pick(approved, swapped));
  if (missing.length) {
    throw new FwError(
      `${id}: the approved ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not in this repository: the roots were not committed as approved, or the history is missing. A human fetches the full history, or re-approves (fw reopen ${id}, fw approve ${id}).`,
      EXIT.NEEDS_HUMAN,
    );
  }
  const from = pick(now, swapped);
  const to = pick(approved, swapped);
  holdSignals();
  writeFileSync(markerPath(project), `${JSON.stringify({ pid: process.pid, from, to })}\n`);
  try {
    swap(project, from, to);
    return fn(swapped);
  } finally {
    swap(project, to, from);
    rmSync(markerPath(project), { force: true });
  }
}

/**
 * Puts the working tree's test roots back after a run that was killed mid-swap. True when it did.
 * Refuses while that run is still going, and when the swapped roots changed since: putting them back would overwrite that work.
 */
export function restoreTests(project) {
  const marker = readMarker(project);
  if (!marker) return false;
  const file = markerPath(project);
  if (marker.pid !== process.pid && alive(marker.pid)) {
    throw new FwError(`another fw run (pid ${marker.pid}) has the approved test roots in place; wait until it ends.`);
  }
  const roots = Object.keys(marker.to);
  const now = snapshotRoots(project, roots);
  const changed = roots.filter((r) => !same(now[r], marker.to[r]));
  if (changed.length) {
    const saved = roots.filter((r) => marker.from[r]).map((r) => `  ${r}: ${marker.from[r].mode === '040000' ? `git archive ${marker.from[r].object} | tar -x -C ${r}` : `git cat-file blob ${marker.from[r].object} > ${r}`}`);
    throw new FwError(
      [
        `an interrupted fw run left the approved test roots in place, and ${changed.join(', ')} changed since: fw will not overwrite that.`,
        'Sort it out, then delete the marker:',
        `  ${file}`,
        ...(saved.length ? ['The roots as they were before the run (uncommitted work included):', ...saved] : []),
      ].join('\n'),
      EXIT.NEEDS_HUMAN,
    );
  }
  swap(project, marker.to, marker.from);
  rmSync(file, { force: true });
  return true;
}

/** True when an fw run left (or has) the approved test roots in place of the working tree's. */
export function swapPending(project) {
  return existsSync(markerPath(project));
}

/** The approved roots of a lock; a lock made before test roots existed needs a new approval. */
export function approvedTests(project, id, lock) {
  if (!lock.tests || typeof lock.tests !== 'object') {
    throw new FwError(`${id} was approved before fw recorded the test roots: a human re-approves it (fw reopen ${id}, fw approve ${id}).`, EXIT.NEEDS_HUMAN);
  }
  return lock.tests;
}

/** The roots (root → entry) whose approved object this repository does not have. */
export function missingObjects(project, entries) {
  return Object.entries(entries)
    .filter(([, entry]) => entry && !objectExists(project, entry.object))
    .map(([root, entry]) => `${root} (${entry.object.slice(0, 12)})`);
}

/** Checks for fw approve: roots are set, do not overlap, and every AC test is inside one. */
export function requireRoots(project, spec) {
  const roots = testRoots(project);
  if (!roots.length) {
    throw new FwError(`no "testRoots" in ${CONFIG_FILE}: list the folders (or files) that hold the tests and what they rely on: helpers, fixtures, runner config.`);
  }
  const nested = roots.filter((r) => roots.some((o) => o !== r && r.startsWith(`${o}/`)));
  if (nested.length) {
    throw new FwError(`"testRoots" in ${CONFIG_FILE} overlap: ${nested.join(', ')} ${nested.length === 1 ? 'is' : 'are'} inside another root; keep only the outer one.`);
  }
  const outside = [...new Set(spec.acs.flatMap((ac) => ac.tests))].filter((t) => !inRoots(t, roots));
  if (outside.length) throw new FwError(`AC tests outside the test roots (${roots.join(', ')}): ${outside.join(', ')}`);
  return roots;
}

let signalsHeld = false;
let signalCode = null;

/**
 * Keeps Ctrl-C and SIGTERM from killing fw while the approved roots are in place: the finally block puts them back
 * first. Node delivers a signal that came during a running test only after the event loop turns: interruptedExit.
 */
function holdSignals() {
  if (signalsHeld) return;
  signalsHeld = true;
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
    process.on(signal, () => {
      signalCode ??= code;
    });
  }
}

/** The exit code of a stop signal fw held back while the roots were swapped, or null. Call once the command ends. */
export async function interruptedExit() {
  if (!signalsHeld) return null;
  await new Promise((resolve) => setImmediate(resolve));
  return signalCode;
}

function readMarker(project) {
  const file = markerPath(project);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new FwError(`${file} is not valid JSON: put the test roots back by hand (git status), then delete it.`, EXIT.NEEDS_HUMAN);
  }
}

function alive(pid) {
  if (!Number.isInteger(pid)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

/** Replaces the files of `from` (root → entry) in the working tree with those of `to`. */
function swap(project, from, to) {
  for (const [root, entry] of Object.entries(from)) {
    for (const file of files(project, root, entry)) rmSync(project.abs(file), { force: true });
  }
  const write = Object.entries(to).filter(([, entry]) => entry);
  if (!write.length) return;
  withIndex(project, 'swap', (env) => {
    for (const [root, entry] of write) {
      if (entry.mode === '040000') git(['read-tree', `--prefix=${root}/`, entry.object], project.root, env);
      else git(['update-index', '--add', '--cacheinfo', `${entry.mode},${entry.object},${root}`], project.root, env);
    }
    git(['checkout-index', '-a', '-f'], project.root, env);
  });
}

function files(project, root, entry) {
  if (!entry) return [];
  if (entry.mode !== '040000') return [root];
  const out = git(['ls-tree', '-r', '-z', '--name-only', entry.object], project.root);
  return out.split('\0').filter(Boolean).map((f) => `${root}/${f}`);
}

function withIndex(project, name, fn) {
  const index = gitPath(`fw-index-${name}-${process.pid}`, project.root);
  rmSync(index, { force: true });
  try {
    return fn({ GIT_INDEX_FILE: index });
  } finally {
    rmSync(index, { force: true });
  }
}

function objectExists(project, object) {
  try {
    git(['cat-file', '-e', object], project.root);
    return true;
  } catch {
    return false;
  }
}

function same(a, b) {
  return (a?.object ?? null) === (b?.object ?? null) && (a?.mode ?? null) === (b?.mode ?? null);
}

function pick(entries, keys) {
  return Object.fromEntries(keys.map((k) => [k, entries[k] ?? null]));
}

function markerPath(project) {
  return gitPath('fw-test-swap', project.root);
}
