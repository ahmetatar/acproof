import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { designProtectedPaths } from './design.js';
import { FwError } from './errors.js';
import { CONFIG_FILE } from './project.js';

/**
 * lock.json freezes a feature's done criteria when a human approves them:
 * `files`: the sha256 of spec.md and of every AC test file;
 * `support`: the sha256 of every file the tests rely on (spec.md, ## Test support).
 */

export function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

export function hashFile(project, rel) {
  const abs = project.abs(rel);
  return existsSync(abs) ? sha256(readFileSync(abs)) : null;
}

/** spec.md plus every test file the ACs name, in a stable order. */
export function filesToLock(project, id, spec) {
  const tests = spec.acs.flatMap((ac) => ac.tests);
  return [project.feature(id).spec, ...[...new Set(tests)].sort()];
}

/** The Test support files, minus anything already in `files`. */
export function supportToLock(spec, files) {
  const core = new Set(files);
  return [...new Set(spec.support)].filter((f) => !core.has(f)).sort();
}

export function readLock(project, id) {
  const rel = project.feature(id).lock;
  const text = project.read(rel);
  if (text == null) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new FwError(`${rel} is not valid JSON: ${e.message}`);
  }
}

export function writeLock(project, id, lock) {
  writeFileSync(project.abs(project.feature(id).lock), `${JSON.stringify(lock, null, 2)}\n`);
}

/** Identifies one approval; a report is only valid for the lock it was made against. */
export function lockHash(project, id) {
  return hashFile(project, project.feature(id).lock);
}

/**
 * Locked files that are missing or no longer match their hash.
 * `support: false` checks only spec.md and the AC tests: a support file (runner config, helper) may be shared,
 * so a later feature changing it does not reopen a feature that is already done.
 */
export function lockProblems(project, lock, { support = true } = {}) {
  const problems = [];
  const entries = Object.entries({ ...(lock.files || {}), ...(support ? lock.support || {} : {}) });
  for (const [file, hash] of entries) {
    const now = hashFile(project, file);
    if (now == null) problems.push(`${file} is missing`);
    else if (now !== hash) problems.push(`${file} changed after approval`);
  }
  return problems;
}

/**
 * Every repo-relative path an agent must not write: spec.md and AC tests of approved features, lock and report files,
 * the support files of every feature in `openIds` (not done yet), and the design system's lock;
 * once the design system is approved, its locked files and config.json too (removing "design" would switch it off).
 */
export function protectedPaths(project, openIds = new Set()) {
  const paths = new Set(designProtectedPaths(project));
  if (paths.size > 1) paths.add(CONFIG_FILE);
  for (const id of project.featureIds()) {
    const f = project.feature(id);
    paths.add(f.lock).add(f.report).add(f.reportMd);
    if (!project.exists(f.lock)) continue;
    try {
      const lock = readLock(project, id);
      for (const file of Object.keys(lock.files || {})) paths.add(file);
      if (openIds.has(id)) for (const file of Object.keys(lock.support || {})) paths.add(file);
    } catch {
      // A broken lock still protects its own file; `fw check` reports the rest.
    }
  }
  return paths;
}
