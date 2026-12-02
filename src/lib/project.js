import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { FwError } from './errors.js';
import { repoRoot } from './git.js';

export const CONFIG_FILE = '.feature-workflow/config.json';

export const DEFAULT_CONFIG = Object.freeze({
  base: 'main',
  featuresDir: 'docs/features',
  /** Project-wide commands every verification runs first (build, lint, unit tests). */
  gates: [],
  /** Folders (or files) holding the tests and what they rely on: helpers, fixtures, runner config. fw approve records them; fw verify runs the AC tests with them as approved. */
  testRoots: [],
  /** One feature per run, on the branch `<featureBranch><id>`. */
  featureBranch: 'feature/',
  /** Stop hook: on a feature branch the agent may not end its turn while the feature is unfinished. FW_LOOP=0 turns it off for one session. */
  loop: true,
  /** The run's cap: how many times the Stop hook sends the agent back in one session. */
  maxIterations: 10,
  /** The design system's folder (fw design init sets it), or null for a project without one. */
  design: null,
});

/** The files of one feature, relative to the repository root. */
export function featurePaths(featuresDir, id) {
  const dir = `${featuresDir}/${id}`;
  return {
    dir,
    spec: `${dir}/spec.md`,
    tasks: `${dir}/tasks.md`,
    progress: `${dir}/progress.md`,
    lock: `${dir}/lock.json`,
    report: `${dir}/report.json`,
    reportMd: `${dir}/report.md`,
  };
}

class Project {
  constructor(root, config) {
    this.root = root;
    this.config = config;
    this.featuresDir = config.featuresDir.replace(/\/+$/, '');
    this.planPath = `${this.featuresDir}/PLAN.md`;
    this.referencesPath = `${this.featuresDir}/REFERENCES.md`;
    this.designDir = typeof config.design === 'string' && config.design.trim() ? config.design.trim().replace(/\/+$/, '') : null;
  }

  abs(rel) {
    return join(this.root, rel);
  }

  exists(rel) {
    return existsSync(this.abs(rel));
  }

  read(rel) {
    return this.exists(rel) ? readFileSync(this.abs(rel), 'utf8') : null;
  }

  feature(id) {
    return featurePaths(this.featuresDir, id);
  }

  /** Ids of every feature folder that has a spec.md. */
  featureIds() {
    const dir = this.abs(this.featuresDir);
    if (!existsSync(dir)) return [];
    return readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'spec.md')))
      .map((d) => d.name)
      .sort();
  }

  /** A path (absolute or relative to cwd) as a repo-relative path with forward slashes, or null outside the repo. */
  toRel(path, cwd = this.root) {
    const abs = resolveReal(path.startsWith('/') ? path : join(cwd, path));
    const rel = relative(this.root, abs);
    if (rel.startsWith('..') || rel.startsWith(sep)) return null;
    return rel.split(sep).join('/');
  }
}

/** The project around `cwd`, or null when the workflow is not set up there. */
export function findProject(cwd = process.cwd()) {
  const root = repoRoot(cwd);
  if (!root || !existsSync(join(root, CONFIG_FILE))) return null;
  return new Project(realpathSync(root), readConfig(root));
}

/** Like findProject, but throws a helpful error instead of returning null. */
export function loadProject(cwd = process.cwd()) {
  const project = findProject(cwd);
  if (project) return project;
  if (!repoRoot(cwd)) throw new FwError('not inside a git repository.');
  throw new FwError(`the workflow is not set up here (no ${CONFIG_FILE}). Run: fw init`);
}

function readConfig(root) {
  let raw;
  try {
    raw = JSON.parse(readFileSync(join(root, CONFIG_FILE), 'utf8'));
  } catch (e) {
    throw new FwError(`${CONFIG_FILE} is not valid JSON: ${e.message}`);
  }
  return {
    ...DEFAULT_CONFIG,
    ...raw,
  };
}

function resolveReal(abs) {
  try {
    return realpathSync(abs);
  } catch {
    // A file that does not exist yet: resolve its folder instead.
    return join(resolveReal(dirname(abs)), basename(abs));
  }
}
