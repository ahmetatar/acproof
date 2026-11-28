import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { FwError } from './errors.js';

/**
 * lock.json freezes a feature's done criteria when a human approves them:
 * the sha256 of spec.md and of every AC test file.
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
}

/** Identifies one approval; a report is only valid for the lock it was made against. */
export function lockHash(project, id) {
  return hashFile(project, project.feature(id).lock);
}

/** Locked files that are missing or no longer match their hash. */
export function lockProblems(project, lock) {
  const problems = [];
  for (const [file, hash] of Object.entries(lock.files || {})) {
    const now = hashFile(project, file);
    if (now == null) problems.push(`${file} is missing`);
    else if (now !== hash) problems.push(`${file} changed after approval`);
  }
  return problems;
}

/** Every repo-relative path an agent must not write: locked files, plus lock and report files. */
export function protectedPaths(project) {
  const paths = new Set();
  for (const id of project.featureIds()) {
    const f = project.feature(id);
    paths.add(f.lock).add(f.report).add(f.reportMd);
    if (!project.exists(f.lock)) continue;
    try {
      for (const file of Object.keys(readLock(project, id).files || {})) paths.add(file);
    } catch {
      // A broken lock still protects its own file; `fw check` reports the rest.
    }
  }
  return paths;
}
