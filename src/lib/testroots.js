import { chmodSync, existsSync, linkSync, lstatSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { EXIT, AcproofError } from './core.js';
import { git, gitPath, restore } from './git.js';
import { CONFIG_FILE } from './project.js';

/**
 * The test roots (`testRoots` in config.json): the folders and files that hold the tests and everything they rely on
 * (helpers, fixtures, runner config). `acproof approve` records each root as one git object; `acproof verify` runs the
 * AC tests with those objects in place of the working tree's, so changing a helper after approval cannot change a
 * verdict. A root's entry: { mode, object } (a tree for a folder, a blob for a file), or null when it did not exist.
 */

/** @typedef {import('./project.js').Project} Project */
/** @typedef {{ mode: string, object: string } | null} RootEntry */

/**
 * The test roots in config.json, normalised (no `./`, no trailing `/`, no repeats).
 * @param {Project} project
 * @returns {string[]}
 */
export function testRoots(project) {
  const roots = project.config.testRoots;
  if (!Array.isArray(roots)) return [];
  return [...new Set(roots.map((r) => String(r).trim().replace(/^\.\//, '').replace(/\/+$/, '')).filter(Boolean))];
}

/**
 * True when `file` is a root or inside one.
 * @param {string} file repo-relative
 * @param {string[]} roots
 * @returns {boolean}
 */
export function inRoots(file, roots) {
  return roots.some((r) => file === r || file.startsWith(`${r}/`));
}

/**
 * Each root as the working tree has it now (untracked files included, ignored ones not). Writes the objects.
 * @param {Project} project
 * @param {string[]} roots
 * @param {string[]} [force] files to include even if ignored, when they are there
 * @returns {Record<string, RootEntry>}
 */
export function snapshotRoots(project, roots, force = []) {
  return withIndex(project, 'snapshot', (env) => {
    const present = roots.filter((r) => project.exists(r));
    if (present.length) git(['add', '-A', '--', ...present], project.root, env);
    const forced = force.filter((f) => isFile(project, f));
    if (forced.length) {
      const list = gitPath(`acproof-force-${process.pid}`, project.root);
      writeFileSync(list, `${forced.join('\0')}\0`);
      try {
        git(['add', '-f', `--pathspec-from-file=${list}`, '--pathspec-file-nul'], project.root, env);
      } finally {
        rmSync(list, { force: true });
      }
    }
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

/**
 * Runs `fn(swapped)` with the approved test roots of `lock` in the working tree, then puts the working tree's back
 * (uncommitted changes in them included). `swapped`: the roots that differed. Ignored files are left alone.
 * A run killed before it puts them back leaves a marker; the next run puts them back, if nothing touched them since.
 * Roots that changed while `fn` ran are not overwritten either: it throws (needs a human) and leaves the marker.
 * Run it holding the run lock (takeRunLock), so no other acproof run swaps the roots or runs tests meanwhile.
 * @template T
 * @param {Project} project
 * @param {string} id
 * @param {{ tests?: Record<string, RootEntry> }} lock the feature's lock.json
 * @param {(swapped: string[]) => T} fn
 * @returns {T} what `fn` returns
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
    throw new AcproofError(
      `${id}: the approved ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not in this repository: the roots were not committed as approved, the history is missing, or a squash or rebase merge dropped the commits that held them (merge pull requests with a merge commit). A human fetches the full history, or re-approves (acproof reopen ${id}, acproof approve ${id}).`,
      EXIT.NEEDS_HUMAN,
    );
  }
  const from = pick(now, swapped);
  const to = pick(approved, swapped);
  const marker = { from, to, kept: keepOverwritten(project, from, to) };
  writeFileSync(markerPath(project), `${JSON.stringify(marker)}\n`);
  try {
    swap(project, from, to);
    return fn(swapped);
  } finally {
    swapBack(project, marker, { during: true });
  }
}

/**
 * The files the approved roots would overwrite that the working tree's snapshot does not hold: ignored ones (a path
 * approved, then ignored and changed). Their bytes go to the object store, so they are put back after the run.
 * @param {Project} project
 * @param {Record<string, RootEntry>} from the working tree's roots
 * @param {Record<string, RootEntry>} to the approved roots
 * @returns {Record<string, { executable: boolean, object: string }>} path → its content
 */
function keepOverwritten(project, from, to) {
  const held = new Set(Object.entries(from).flatMap(([root, entry]) => files(project, root, entry)));
  const kept = {};
  for (const [root, entry] of Object.entries(to)) {
    for (const file of files(project, root, entry)) {
      if (held.has(file)) continue;
      if (!isFile(project, file)) continue; // not there: nothing to overwrite
      const executable = Boolean(lstatSync(project.abs(file)).mode & 0o111);
      kept[file] = { executable, object: git(['hash-object', '-w', '--no-filters', '--', file], project.root) };
    }
  }
  return kept;
}

/** Writes back the files keepOverwritten kept. */
function putBack(project, kept = {}) {
  for (const [file, { executable, object }] of Object.entries(kept)) {
    restore(project, file, object);
    if (executable) chmodSync(project.abs(file), 0o755);
  }
}

/**
 * Puts the working tree's test roots back after a run that was killed mid-swap. True when it did.
 * Refuses when the swapped roots changed since: putting them back would overwrite that work.
 * @param {Project} project
 * @returns {boolean}
 */
export function restoreTests(project) {
  const marker = readMarker(project);
  if (!marker) return false;
  swapBack(project, marker);
  return true;
}

/**
 * Puts the working tree's roots of `marker` back in place of the approved ones, unless the approved ones changed since
 * they were put in: then it throws (needs a human) and leaves the marker, so that work is not overwritten.
 * @param {Project} project
 * @param {{ from: Record<string, RootEntry>, to: Record<string, RootEntry>, kept?: object }} marker
 * @param {{ during?: boolean }} [options] during: the run that swapped them is putting them back (not a later one)
 */
function swapBack(project, marker, { during = false } = {}) {
  const file = markerPath(project);
  const roots = Object.keys(marker.to);
  // the approved files are compared even where they are ignored now: as approved, they are what the run left
  const approvedFiles = Object.entries(marker.to).flatMap(([root, entry]) => files(project, root, entry));
  const now = snapshotRoots(project, roots, approvedFiles);
  const changed = roots.filter((r) => !same(now[r], marker.to[r]));
  if (changed.length) {
    const saved = roots.filter((r) => marker.from[r]).map((r) => `  ${r}: ${marker.from[r].mode === '040000' ? `git archive ${marker.from[r].object} | tar -x -C ${r}` : `git cat-file blob ${marker.from[r].object} > ${r}`}`);
    throw new AcproofError(
      [
        during
          ? `${changed.join(', ')} changed while the AC tests ran with the approved test roots in place: the run does not count, and acproof will not overwrite that.`
          : `an interrupted acproof run left the approved test roots in place, and ${changed.join(', ')} changed since: acproof will not overwrite that.`,
        'Sort it out, then delete the marker:',
        `  ${file}`,
        ...(saved.length ? ['The roots as they were before the run (uncommitted work included):', ...saved] : []),
      ].join('\n'),
      EXIT.NEEDS_HUMAN,
    );
  }
  swap(project, marker.to, marker.from);
  putBack(project, marker.kept);
  rmSync(file, { force: true });
}

/**
 * True when an acproof run left (or has) the approved test roots in place of the working tree's.
 * @param {Project} project
 * @returns {boolean}
 */
export function swapPending(project) {
  return existsSync(markerPath(project));
}

/**
 * The run lock: the commands that run the project's tests or swap the test roots (acproof verify, gates, approve, check
 * with --rerun or --regression) hold it while they run, so a second one (say, beside a verify the agent left running in
 * the background) cannot swap the roots under it or put them back mid-run. A run that was killed leaves the lock
 * behind; the next one takes it over once its process is gone. So a swap marker a run holding the lock finds is a dead
 * run's.
 * @param {Project} project
 * @param {string} what the command, for the message another run shows
 * @returns {() => void} releases the lock
 */
export function takeRunLock(project, what) {
  const file = runLockPath(project);
  const temp = `${file}.${process.pid}`;
  writeFileSync(temp, `${JSON.stringify({ pid: process.pid, what })}\n`);
  try {
    for (;;) {
      try {
        linkSync(temp, file); // atomic, and never shows another run a lock without its content
        break;
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
      }
      const held = runningAcproof(project);
      if (held && held.pid !== process.pid) {
        throw new AcproofError(`${held.what} is running (pid ${held.pid}): wait for it to finish, then run this again. If no acproof is running, delete ${file}.`);
      }
      rmSync(file, { force: true }); // its process is gone
    }
  } finally {
    rmSync(temp, { force: true });
  }
  return () => {
    if (runningAcproof(project)?.pid === process.pid) rmSync(file, { force: true });
  };
}

/**
 * The acproof run holding the run lock, while its process is alive: { pid, what }, or null.
 * @param {Project} project
 * @returns {{ pid: number, what: string } | null}
 */
export function runningAcproof(project) {
  let held;
  try {
    held = JSON.parse(readFileSync(runLockPath(project), 'utf8'));
  } catch {
    return null; // none, or not one takeRunLock wrote
  }
  if (!Number.isInteger(held?.pid) || held.pid <= 0) return null;
  try {
    process.kill(held.pid, 0);
  } catch (e) {
    if (e.code !== 'EPERM') return null; // EPERM: alive, another user's
  }
  return { pid: held.pid, what: String(held.what ?? 'acproof') };
}

/**
 * The approved roots of a lock; throws for a lock without them (a broken lock: acproof approve always records them).
 * @param {Project} project
 * @param {string} id
 * @param {{ tests?: Record<string, RootEntry> }} lock
 * @returns {Record<string, RootEntry>}
 */
export function approvedTests(project, id, lock) {
  if (!lock.tests || typeof lock.tests !== 'object') {
    throw new AcproofError(`${id}: lock.json records no test roots, so it is not one acproof approve wrote: restore it (git checkout), or a human re-approves (acproof reopen ${id}, acproof approve ${id}).`, EXIT.NEEDS_HUMAN);
  }
  return lock.tests;
}

/**
 * The roots whose approved object this repository does not have.
 * @param {Project} project
 * @param {Record<string, RootEntry>} entries root → entry
 * @returns {string[]} `root (object)`
 */
export function missingObjects(project, entries) {
  return Object.entries(entries)
    .filter(([, entry]) => entry && !objectExists(project, entry.object))
    .map(([root, entry]) => `${root} (${entry.object.slice(0, 12)})`);
}

/**
 * Checks for acproof approve: roots are set, do not overlap, and every AC test is inside one. Throws if not.
 * @param {Project} project
 * @param {{ acs: Array<{ tests: string[] }> }} spec the parsed spec.md
 * @returns {string[]} the roots
 */
export function requireRoots(project, spec) {
  const roots = testRoots(project);
  if (!roots.length) {
    throw new AcproofError(`no "testRoots" in ${CONFIG_FILE}: list the folders (or files) that hold the tests and what they rely on: helpers, fixtures, runner config.`);
  }
  const nested = roots.filter((r) => roots.some((o) => o !== r && r.startsWith(`${o}/`)));
  if (nested.length) {
    throw new AcproofError(`"testRoots" in ${CONFIG_FILE} overlap: ${nested.join(', ')} ${nested.length === 1 ? 'is' : 'are'} inside another root; keep only the outer one.`);
  }
  const outside = [...new Set(spec.acs.flatMap((ac) => ac.tests))].filter((t) => !inRoots(t, roots));
  if (outside.length) throw new AcproofError(`AC tests outside the test roots (${roots.join(', ')}): ${outside.join(', ')}`);
  return roots;
}

/** The marker an interrupted run left: { from, to } (root → entry), or null. */
function readMarker(project) {
  const file = markerPath(project);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new AcproofError(`${file} is not valid JSON: put the test roots back by hand (git status), then delete it.`, EXIT.NEEDS_HUMAN);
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

/** The files of one root's entry, repo-relative. */
function files(project, root, entry) {
  if (!entry) return [];
  if (entry.mode !== '040000') return [root];
  const out = git(['ls-tree', '-r', '-z', '--name-only', entry.object], project.root);
  return out.split('\0').filter(Boolean).map((f) => `${root}/${f}`);
}

/** Runs `fn(env)` with a temporary git index (GIT_INDEX_FILE in env), so the real index is left alone. */
function withIndex(project, name, fn) {
  const index = gitPath(`acproof-index-${name}-${process.pid}`, project.root);
  rmSync(index, { force: true });
  try {
    return fn({ GIT_INDEX_FILE: index });
  } finally {
    rmSync(index, { force: true });
  }
}

/** True for a regular file (not a link, folder or nothing). */
function isFile(project, file) {
  try {
    return lstatSync(project.abs(file)).isFile();
  } catch {
    return false;
  }
}

/** True when the repository has the git object. */
function objectExists(project, object) {
  try {
    git(['cat-file', '-e', object], project.root);
    return true;
  } catch {
    return false;
  }
}

/** True when two entries are the same object with the same mode (null: absent). */
function same(a, b) {
  return (a?.object ?? null) === (b?.object ?? null) && (a?.mode ?? null) === (b?.mode ?? null);
}

/** The entries of `keys` only; a missing one is null. */
function pick(entries, keys) {
  return Object.fromEntries(keys.map((k) => [k, entries[k] ?? null]));
}

/** Where a run that swapped the test roots records what it swapped, until it puts them back. */
function markerPath(project) {
  return gitPath('acproof-test-swap', project.root);
}

/**
 * Records in this process's run lock how far the AC tests are, for a display outside acproof (the dashboard); acproof
 * never reads it. Never throws: a run does not fail for it.
 * @param {Project} project
 * @param {Record<string, 'running' | 'pass' | 'fail'>} tests by AC id; one that is not there has not run yet; one kept from the last report is `pass`
 */
export function recordTests(project, tests) {
  const file = runLockPath(project);
  const temp = `${file}.${process.pid}`;
  try {
    const held = runningAcproof(project);
    if (held?.pid !== process.pid) return;
    writeFileSync(temp, `${JSON.stringify({ ...held, tests })}\n`);
    renameSync(temp, file); // atomic: another run never finds the lock gone or half written
  } catch {
    rmSync(temp, { force: true });
  }
}

/** The run lock (takeRunLock). */
function runLockPath(project) {
  return gitPath('acproof-run', project.root);
}
