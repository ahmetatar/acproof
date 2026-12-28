import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { AcproofError, UsageError, runShell } from './core.js';
import { RUN_TARGET_FIELDS, isUnwritten, lintSpec, parsePlan, parseSpec, validatePlan } from './docs.js';
import { enabledExtensions, withHook } from './extensions.js';
import { repoRoot } from './git.js';
import { ID_PATTERN, tmd, tmdConfig } from './schemas.js';

/**
 * The project acproof works on:
 *   config   .acproof/config.json and its defaults
 *   project  the repository root, the feature folders and their files
 *   loading  the plan and a feature's spec, read and checked, with the errors acproof stops on
 */

// ── config ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The workflow's settings file, relative to the repository root. Its presence means the workflow is set up. */
export const CONFIG_FILE = '.acproof/config.json';

/** The verdicts a human found wrong, which every later evaluator reads (calibration.js). Only acproof overrule writes it. */
export const CALIBRATION = '.acproof/calibration.json';

/** Every setting config.json can have, with the value it has when config.json leaves it out. */
export const DEFAULT_CONFIG = Object.freeze({
  base: 'main',
  featuresDir: 'docs/features',
  /** Project-wide commands every verification runs first (build, lint, unit tests). */
  gates: [],
  /** Folders (or files) holding the tests and what they rely on: helpers, fixtures, runner config. acproof approve records them; acproof verify runs the AC tests with them as approved. */
  testRoots: [],
  /** The AC types of every done feature that acproof verify and acproof gates <id> run again, so a feature cannot break an earlier one. [] (default): CI does it, with acproof check --regression. */
  regression: [],
  /** The AC types acproof verify runs again after a fix even when they passed: those CI cannot run. [] (default): after a failed run only what failed runs again, and CI runs them all, with acproof check --rerun. */
  retest: [],
  /** How an AC's Run names each of its test files: `{path}`, `{name}` (the file name), `{stem}` (the file name without its last extension), in the stack's own words (cargo: `--test {stem}`). acproof lint holds every Run to it. */
  runTarget: '{path}',
  /** Folders (or files) below the repository root that steer a gate or a Run, such as a runner's config folder (`.cargo`). acproof check lists each change to them, as it does the root's files. */
  watchPaths: [],
  /** Seconds each gate and AC test may run before it is stopped and counts as failed (exit 124), so a test that hangs cannot hold up an unattended run. 0: no limit. */
  commandTimeout: 600,
  /** One feature per run, on the branch `<featureBranch><id>`. */
  featureBranch: 'feature/',
  /** Stop hook: on a feature branch the agent may not end its turn while the feature is unfinished. ACPROOF_LOOP=0 turns it off for one session. */
  loop: true,
  /** The run's cap: how many times the Stop hook sends the agent back on one feature in one session. */
  maxIterations: 10,
  /** The extensions the project uses (acproof ext add), each with its settings: { "<name>": { ... } }. */
  extensions: {},
});

/** config.json over DEFAULT_CONFIG; throws when it is not valid JSON. */
function readConfig(root) {
  let raw;
  try {
    raw = JSON.parse(readFileSync(join(root, CONFIG_FILE), 'utf8'));
  } catch (e) {
    throw new AcproofError(`${CONFIG_FILE} is not valid JSON: ${e.message}`);
  }
  return {
    ...DEFAULT_CONFIG,
    ...raw,
  };
}

// ── project ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The files of one feature, relative to the repository root.
 * @param {string} featuresDir
 * @param {string} id
 * @returns {{ dir: string, spec: string, progress: string, lock: string, report: string, reportMd: string }}
 */
export function featurePaths(featuresDir, id) {
  const dir = `${featuresDir}/${id}`;
  return {
    dir,
    spec: `${dir}/spec.md`,
    progress: `${dir}/progress.md`,
    lock: `${dir}/lock.json`,
    report: `${dir}/report.json`,
    reportMd: `${dir}/report.md`,
  };
}

/** A repository that uses the workflow: its root, its config and the paths acproof reads and writes. */
export class Project {
  /**
   * @param {string} root the repository root, real path
   * @param {typeof DEFAULT_CONFIG} config config.json over the defaults
   */
  constructor(root, config) {
    this.root = root;
    this.config = config;
    this.featuresDir = config.featuresDir.replace(/\/+$/, '');
    this.planPath = `${this.featuresDir}/PLAN.md`;
    this.referencesPath = `${this.featuresDir}/REFERENCES.md`;
    /** Set by enabledExtensions (extensions.js), the first time something asks. */
    this.loadedExtensions = null;
  }

  /**
   * The names of the extensions config.json turns on. Throws when "extensions" is not a map of names to settings.
   * @returns {string[]} sorted
   */
  get extensionNames() {
    return Object.keys(this.#extensionsConfig()).sort();
  }

  /**
   * An extension's settings in config.json.
   * @param {string} name
   * @returns {Record<string, any>} {} when it has none
   */
  extensionConfig(name) {
    return this.#extensionsConfig()[name] ?? {};
  }

  /** "extensions" in config.json, checked. */
  #extensionsConfig() {
    const value = this.config.extensions;
    const isMap = (v) => v && typeof v === 'object' && !Array.isArray(v);
    if (!isMap(value) || !Object.values(value).every(isMap)) {
      throw new AcproofError(`"extensions" in ${CONFIG_FILE} maps each extension's name to its settings, such as { "ui": { "version": "1.0.0" } }; it is ${JSON.stringify(value)}.`);
    }
    return value;
  }

  /**
   * The extensions the project uses, checked (extensions.js); throws when one is missing or does not load.
   * @returns {Array<any>}
   */
  get extensions() {
    return enabledExtensions(this);
  }

  /**
   * Runs a gate or an AC test from the repository root, stopped after `commandTimeout` seconds.
   * @param {string} command
   * @param {Record<string, string>} [env] variables on top of acproof's own
   * @returns {ReturnType<typeof runShell>}
   */
  run(command, env) {
    const seconds = this.config.commandTimeout;
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
      throw new AcproofError(`"commandTimeout" in ${CONFIG_FILE} is the seconds a gate or AC test may run (0: no limit); it is ${JSON.stringify(seconds)}.`);
    }
    return runShell(command, { cwd: this.root, timeoutMs: seconds * 1000, env });
  }

  /**
   * @param {string} rel repo-relative path
   * @returns {string} the absolute path
   */
  abs(rel) {
    return join(this.root, rel);
  }

  /**
   * @param {string} rel repo-relative path
   * @returns {boolean}
   */
  exists(rel) {
    return existsSync(this.abs(rel));
  }

  /**
   * @param {string} rel repo-relative path
   * @returns {string | null} the file's text, or null when it does not exist
   */
  read(rel) {
    return this.exists(rel) ? readFileSync(this.abs(rel), 'utf8') : null;
  }

  /**
   * @param {string} id
   * @returns {ReturnType<typeof featurePaths>} the feature's files
   */
  feature(id) {
    return featurePaths(this.featuresDir, id);
  }

  /**
   * Ids of every feature folder that has a spec.md.
   * @returns {string[]} sorted
   */
  featureIds() {
    const dir = this.abs(this.featuresDir);
    if (!existsSync(dir)) return [];
    return readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'spec.md')))
      .map((d) => d.name)
      .sort();
  }

  /**
   * A path (absolute or relative to cwd) as a repo-relative path with forward slashes.
   * @param {string} path
   * @param {string} [cwd]
   * @returns {string | null} null outside the repo
   */
  toRel(path, cwd = this.root) {
    const abs = resolveReal(path.startsWith('/') ? path : join(cwd, path));
    const rel = relative(this.root, abs);
    if (rel.startsWith('..') || rel.startsWith(sep)) return null;
    return rel.split(sep).join('/');
  }
}

/**
 * The project around `cwd`.
 * @param {string} [cwd]
 * @returns {Project | null} null when the workflow is not set up there
 */
export function findProject(cwd = process.cwd()) {
  const root = repoRoot(cwd);
  if (!root || !existsSync(join(root, CONFIG_FILE))) return null;
  return new Project(realpathSync(root), readConfig(root));
}

/**
 * Like findProject, but throws a helpful error instead of returning null.
 * @param {string} [cwd]
 * @returns {Project}
 */
export function loadProject(cwd = process.cwd()) {
  const project = findProject(cwd);
  if (project) return project;
  if (!repoRoot(cwd)) throw new AcproofError('not inside a git repository.');
  throw new AcproofError(`the workflow is not set up here (no ${CONFIG_FILE}). Run: acproof init`);
}

/** The real path, also of a file that does not exist yet. */
function resolveReal(abs) {
  try {
    return realpathSync(abs);
  } catch {
    // A file that does not exist yet: resolve its folder instead.
    return join(resolveReal(dirname(abs)), basename(abs));
  }
}

// ── loading ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The project's plan. Throws on an invalid plan.
 * @param {Project} project
 * @returns {ReturnType<typeof parsePlan> | null} null when there is no PLAN.md, or it lists no features and has
 *   nothing wrong but sections still to fill in
 */
export function loadPlan(project) {
  const text = project.read(project.planPath);
  if (text == null) return null;
  const plan = parsePlan(text);
  if (isUnwritten(plan)) return null;
  const errors = validatePlan(plan);
  if (errors.length) throw new AcproofError(`${project.planPath} is invalid (acproof plan shows why):\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  return plan;
}

/**
 * A feature's spec.md, read and parsed. Throws when it does not exist.
 * @param {Project} project
 * @param {string} id
 * @returns {{ text: string, spec: ReturnType<typeof parseSpec> }}
 */
export function loadSpec(project, id) {
  const rel = project.feature(id).spec;
  const text = project.read(rel);
  if (text == null) throw new AcproofError(`no spec for ${id} (${rel}). Create it with: acproof new ${id}`);
  return { text, spec: parseSpec(text) };
}

/**
 * Lint problems of a feature's spec.
 * @param {Project} project
 * @param {string} id
 * @param {ReturnType<typeof parseSpec>} spec
 * @returns {string[]}
 */
export function specErrors(project, id, spec) {
  const { runTarget } = project.config;
  if (typeof runTarget !== 'string' || !RUN_TARGET_FIELDS.some((f) => runTarget.includes(f))) {
    throw new AcproofError(`"runTarget" in ${CONFIG_FILE} is how a Run names each of its test files, with ${RUN_TARGET_FIELDS.join(', ')} in it (default "{path}"); it is ${JSON.stringify(runTarget)}.`);
  }
  const errors = lintSpec(spec, { hasReferences: project.exists(project.referencesPath), runTarget });
  const text = project.read(project.feature(id).spec) ?? '';
  for (const e of withHook(project, 'specProblems')) errors.push(...e.specProblems(project, spec, text));
  return errors;
}

/**
 * Throws unless the feature's spec lints clean.
 * @param {Project} project
 * @param {string} id
 * @param {ReturnType<typeof parseSpec>} spec
 */
export function requireCleanSpec(project, id, spec) {
  const errors = specErrors(project, id, spec);
  if (errors.length) {
    throw new AcproofError(`${project.feature(id).spec} has problems:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  }
}

/**
 * What acproof finds wrong in one of the workflow's documents, as acproof lint reports it: the plan, a spec, a
 * progress log, or a document of an extension the project uses (`documents` in its extension.js).
 * @param {Project} project
 * @param {string} rel repo-relative path
 * @returns {{ kind: string, problems: string[] } | null} null for a file that is none of them, or does not exist;
 *   problems: `line:column message (code)` or a message without a position
 */
export function documentProblems(project, rel) {
  const text = project.read(rel);
  if (text == null) return null;
  if (rel === project.planPath) {
    const plan = parsePlan(text);
    return { kind: 'plan', problems: isUnwritten(plan) ? [] : validatePlan(plan) };
  }
  for (const ext of project.extensions) {
    for (const [kind, doc] of Object.entries(ext.documents)) {
      if (doc.match(project, rel)) return { kind, problems: doc.problems(project, text) };
    }
  }
  const m = new RegExp(`^${escapeRe(project.featuresDir)}/([^/]+)/(spec|progress)\\.md$`).exec(rel);
  if (!m) return null;
  const [, id, kind] = m;
  if (kind === 'spec') return { kind, problems: specErrors(project, id, parseSpec(text)) };
  // The project check reads only this feature's folder (and the plan): no document refers to another feature's, and
  // reading every one made each check grow with the plan.
  let errors;
  try {
    const config = tmdConfig(project);
    for (const kind of ['spec', 'progress']) config.kinds[kind].match = `${project.featuresDir}/${id}/${kind}.md`;
    errors = tmd.checkProject(config, project.root, { files: [rel] });
  } catch (e) {
    return { kind, problems: [`typed-markdown cannot check it: ${e.message}`] };
  }
  return { kind, problems: errors.map((e) => `${e.range.start.line}:${e.range.start.column} ${e.message} (${e.code})`) };
}

/** The text with every regular expression character escaped. */
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The feature id a command was given; throws a usage error without one.
 * @param {string[]} positionals the command's arguments
 * @param {string} usage the command's usage line, for the error
 * @returns {string}
 */
export function requireFeatureId(positionals, usage) {
  const id = positionals[0];
  if (!id) throw new UsageError(`a feature id is needed. Usage: ${usage}`);
  return featureIdArg(id);
}

/**
 * A feature id given to a command, as acproof new makes it (its folder's name); throws a usage error for anything else.
 * Another spelling of a folder (`search/`, `./search`, `Search` on a case-insensitive disk) would reach the same files
 * under paths the hook does not know as acproof's.
 * @param {string} id
 * @returns {string}
 */
export function featureIdArg(id) {
  if (!ID_PATTERN.test(id)) throw new UsageError(`"${id}" is not a feature id: lowercase letters, digits and dashes, as acproof new made it.`);
  return id;
}
