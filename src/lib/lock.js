import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { designProtectedPaths } from './design.js';
import { FwError } from './errors.js';
import { recordWrites } from './guard.js';
import { CONFIG_FILE } from './project.js';
import { SIGNERS } from './signing.js';

/**
 * lock.json freezes a feature's done criteria when a human approves them:
 * `files`: the sha256 of spec.md and of every AC test file;
 * `tests`: the git object of each test root (testroots.js), the test code every verification runs;
 * `gates`: the gates in config.json at approval; each must still be there (a later one may be added).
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
  recordWrites(project, [project.feature(id).lock], 'human');
}

/** Identifies one approval; a report is only valid for the lock it was made against. */
export function lockHash(project, id) {
  return hashFile(project, project.feature(id).lock);
}

/** Locked files (spec.md, AC tests) that are missing or no longer match their hash, and approved gates no longer in config.json. */
export function lockProblems(project, lock) {
  const problems = [];
  for (const [file, hash] of Object.entries(lock.files || {})) {
    const now = hashFile(project, file);
    if (now == null) problems.push(`${file} is missing`);
    else if (now !== hash) problems.push(`${file} changed after approval`);
  }
  const gates = new Set(project.config.gates);
  for (const gate of Array.isArray(lock.gates) ? lock.gates : []) {
    if (!gates.has(gate)) problems.push(`gate removed or changed in ${CONFIG_FILE} after approval: ${gate}`);
  }
  return problems;
}

/**
 * Every repo-relative path an agent must not write: spec.md and AC tests of approved features, lock and report files,
 * and the design system's lock; once the design system or a feature is approved, its locked files and config.json too
 * (gates, the loop and "design" live there). Helpers and fixtures stay writable: fw verify runs the approved ones.
 */
export function protectedPaths(project) {
  const paths = new Set(designProtectedPaths(project));
  if (paths.size > 1) paths.add(CONFIG_FILE);
  for (const id of project.featureIds()) {
    const f = project.feature(id);
    paths.add(f.lock).add(f.report).add(f.reportMd);
    if (!project.exists(f.lock)) continue;
    paths.add(CONFIG_FILE);
    try {
      const lock = readLock(project, id);
      for (const file of Object.keys(lock.files || {})) paths.add(file);
    } catch {
      // A broken lock still protects its own file; `fw check` reports the rest.
    }
  }
  paths.add(SIGNERS); // who may approve is the human's to say
  return paths;
}
