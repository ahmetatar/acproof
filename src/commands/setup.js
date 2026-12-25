import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { EXIT, AcproofError, UsageError, bullets, print, renderTemplate } from '../lib/core.js';
import { BRANCH_ACTION, currentBranch, git, hasOwnWork, refExists, repoRoot, switchToBase, switchToFeature, updateBase } from '../lib/git.js';
import { withHook } from '../lib/extensions.js';
import { CONFIG_FILE, DEFAULT_CONFIG, findProject, loadPlan, loadProject, requireFeatureId } from '../lib/project.js';
import { openBuild, openPhaseRun, phaseArg, phaseStates, readAt } from '../lib/phase.js';
import { NEXT_ACTION, exitCodeFor, featureState } from '../lib/state.js';

/**
 * Commands that set things up:
 *   acproof init   the workflow in a repository
 *   acproof new    a feature's files, on the base
 *   acproof start  a feature's branch, and what the feature needs next
 */

// ── acproof init ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof init: creates config.json, PLAN.md, REFERENCES.md and the CI job; safe to run again. */
export const init = {
  name: 'init',
  summary: 'Set the workflow up in this repository',
  usage: 'acproof init [--base <branch>] [--features-dir <dir>]',
  description: [
    `Creates ${CONFIG_FILE}, <features-dir>/PLAN.md, <features-dir>/REFERENCES.md and .github/workflows/ci.acproof.yml (a GitHub Actions job running acproof check).`,
    'Existing files are left alone, so it is safe to run again.',
    'Without --base the base is the checked-out branch (unless it is a feature branch), else main.',
    'In a repository with no commits yet it commits the files it created, so feature branches have a base to start from.',
  ],
  options: {
    base: { type: 'string', description: `base branch (default: the checked-out branch, else ${DEFAULT_CONFIG.base})` },
    'features-dir': { type: 'string', description: `where plans and specs live (default: ${DEFAULT_CONFIG.featuresDir})` },
  },
  run({ values, cwd }) {
    const root = repoRoot(cwd);
    if (!root) throw new AcproofError('not inside a git repository.');

    const configAbs = join(root, CONFIG_FILE);
    let featuresDir = values['features-dir'] || DEFAULT_CONFIG.featuresDir;
    const created = [];
    if (!existsSync(configAbs)) {
      const config = {
        base: values.base || defaultBase(root),
        featuresDir,
        gates: [],
        testRoots: [],
        runTarget: DEFAULT_CONFIG.runTarget,
        watchPaths: DEFAULT_CONFIG.watchPaths,
        featureBranch: DEFAULT_CONFIG.featureBranch,
        loop: DEFAULT_CONFIG.loop,
        maxIterations: DEFAULT_CONFIG.maxIterations,
        commandTimeout: DEFAULT_CONFIG.commandTimeout,
      };
      write(configAbs, `${JSON.stringify(config, null, 2)}\n`);
      created.push(CONFIG_FILE);
    } else {
      featuresDir = findProject(root).featuresDir;
      if (values['features-dir'] || values.base) print(`${CONFIG_FILE} exists; edit it to change base or featuresDir.`);
    }

    for (const name of ['PLAN.md', 'REFERENCES.md']) {
      const rel = `${featuresDir}/${name}`;
      if (existsSync(join(root, rel))) continue;
      write(join(root, rel), renderTemplate(name));
      created.push(rel);
    }

    const ci = '.github/workflows/ci.acproof.yml';
    if (!existsSync(join(root, ci))) {
      write(join(root, ci), renderTemplate('ci.acproof.yml'));
      created.push(ci);
    }

    print(created.length ? ['Created:', ...created.map((c) => `  ${c}`)].join('\n') : 'Already set up; nothing to create.');
    if (!refExists('HEAD', root) && created.length) firstCommit(root, created);
    print(
      '',
      'Next:',
      `  1. Put your build, lint and unit test commands in "gates" in ${CONFIG_FILE}, and the folders holding the tests in "testRoots".`,
      `  2. Fill ${featuresDir}/REFERENCES.md (how to build and exercise the product). Screens, a design system: acproof ext list.`,
      `  3. Fill the TODO in ${ci} (what the gates and AC tests need), set --rerun and --regression to the AC types`,
      '     CI can run, and make it a required check. With CI of your own, move its steps there instead:',
      '     acproof check --rerun <types> --regression <types>, with the full git history (fetch-depth: 0);',
      '     install: npm install -g acproof, then what acproof ext packages names.',
    );
    return EXIT.OK;
  },
};

/** The checked-out branch, unless it is a feature branch or HEAD is detached. */
function defaultBase(root) {
  const branch = currentBranch(root);
  return branch && !branch.startsWith(DEFAULT_CONFIG.featureBranch) ? branch : DEFAULT_CONFIG.base;
}

/** A repository with no commits has no base to branch from: commit the workflow's own files as the first commit. */
function firstCommit(root, files) {
  try {
    git(['add', '--', ...files], root);
    git(['commit', '-q', '-m', 'Set up acproof', '--', ...files], root);
    print(`Committed them as the first commit on ${currentBranch(root)}.`);
  } catch (e) {
    print(`No commits yet and the first commit failed (${e.message}). Commit these files yourself before starting a feature.`);
  }
}

/** Writes a file, creating its folder. */
function write(abs, content) {
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}

/** --ignore-deps of acproof new and acproof start (baseCheck). */
const IGNORE_DEPS = { type: 'boolean', description: 'create the branch even though a feature it depends on is not done on the base (the human\'s call)' };

// ── acproof new ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof new <id>: on the base branch, creates spec.md, tasks.md and progress.md from the templates. */
export const newFeature = {
  name: 'new',
  summary: 'On the base branch, create spec.md, tasks.md and progress.md',
  usage: 'acproof new <id> [--title <title>] [--ignore-deps]',
  description: [
    'With a PLAN.md, the id must be a feature in it; the title comes from the plan.',
    'Switches to the base branch when another one is checked out: specs are written and approved there, side by',
    'side, and acproof start creates the feature\'s branch from it once the spec is approved.',
    'Creates nothing while a feature it depends on is not done on the base (exit 2): merge its PR, or --ignore-deps.',
  ],
  options: {
    title: { type: 'string', description: 'feature title (default: from the plan, else the id)' },
    'ignore-deps': IGNORE_DEPS,
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);

    const plan = loadPlan(project);
    const planned = plan?.features.find((f) => f.id === id);
    if (plan && !planned) throw new AcproofError(`${id} is not in ${project.planPath}. Add it to the plan first.`);

    const f = project.feature(id);
    if (project.exists(f.spec)) throw new AcproofError(`${f.spec} already exists.`);

    if (hasOwnWork(project, id)) throw new AcproofError(`${project.config.featureBranch}${id} already exists, with commits of its own: acproof start ${id} switches to it.`);

    const base = baseCheck(project, plan, id, values['ignore-deps']);
    if (base.blocked) return EXIT.NEEDS_HUMAN;
    if (switchToBase(project)) print(`Switched to ${project.config.base}.`);
    if (project.exists(f.spec)) throw new AcproofError(`${f.spec} already exists on ${project.config.base}.`);

    // The scope goes into a comment in the template: a `-->` in it would end the comment early.
    const vars = { id, title: values.title || planned?.title || id, scope: (planned?.scope || '').replaceAll('-->', '-- >') };
    mkdirSync(project.abs(f.dir), { recursive: true });
    writeFileSync(project.abs(f.spec), renderTemplate('feature/spec.md', vars));
    for (const [rel, name] of [[f.tasks, 'tasks.md'], [f.progress, 'progress.md']]) {
      if (!project.exists(rel)) writeFileSync(project.abs(rel), renderTemplate(`feature/${name}`, vars));
    }

    print(`Created ${f.spec}, ${f.tasks} and ${f.progress}.`, `Fill the spec (its format: acproof card spec) and write the AC tests, then: acproof lint ${id}`);
    print(...dependencyNote(project, plan, id), ...base.notes);
    return EXIT.OK;
  },
};

/**
 * A note when the plan says `id` depends on features that are not done: nothing stops working on it, but the plan's
 * order is the human's, and acproof next lists what is ready.
 * @returns {string[]} empty when every dependency is done
 */
function dependencyNote(project, plan, id) {
  const deps = plan?.features.find((f) => f.id === id)?.dependsOn ?? [];
  const open = deps.map((d) => [d, featureState(project, d).state]).filter(([, state]) => state !== 'done');
  if (!open.length) return [];
  return [
    `Note: ${id} depends on ${open.map(([d, state]) => `${d} (${state})`).join(', ')}, not done yet (${project.planPath}).`,
    'Build those first (acproof next lists what is ready), unless the human asked for this one now.',
  ];
}

/**
 * Before a feature's branch is created from the base, which is all the new branch will have: the local base is brought
 * up to origin's (updateBase), and the features the plan says it depends on must be done there, that is merged. They
 * are read on the base as committed (from the working tree when the base is checked out). Prints why when the branch is
 * not to be created.
 * @returns {{ blocked: boolean, notes: string[] }} notes: to print once the branch is created
 */
function baseCheck(project, plan, id, ignoreDeps) {
  const base = project.config.base;
  const branch = `${project.config.featureBranch}${id}`;
  if (currentBranch(project.root) === branch || hasOwnWork(project, id) || !refExists(base, project.root)) return { blocked: false, notes: [] };

  const { updated, problem } = updateBase(project);
  if (updated) print(`Updated ${base} from origin: ${updated} commit${updated === 1 ? '' : 's'}.`);
  const stale = problem && `${base} was not updated from origin (${problem})`;

  const deps = plan?.features.find((f) => f.id === id)?.dependsOn ?? [];
  const read = (p) => deps.map((d) => [d, featureState(p, d).state]).filter(([, state]) => state !== 'done');
  const open = !deps.length ? [] : readAt(project, base, read);
  if (!open.length || ignoreDeps) return { blocked: false, notes: stale ? [`Note: ${stale}: what was merged there since may be missing.`] : [] };

  print(
    `${id} depends on ${open.map(([d, state]) => `${d} (${state} on ${base})`).join(', ')}: ${branch} would start from ${base} without ${open.length === 1 ? 'it' : 'them'}, so nothing is created.`,
    ...(stale ? [`${stale}: if ${open.length === 1 ? 'its PR is' : 'their PRs are'} merged, fix that first.`] : []),
    `Merge ${open.length === 1 ? 'its PR' : 'their PRs'} into ${base}, or build ${open.length === 1 ? 'it' : 'them'} first (acproof next lists what is ready).`,
    `Then run this again. To go on anyway (the human's call): --ignore-deps.`,
  );
  return { blocked: true, notes: [] };
}

/**
 * Whether the feature can be built: once its branch has work of its own, or its spec is approved on the base, which its
 * branch starts from. Says what is missing when it cannot.
 * @returns {number | null} the exit code when it cannot; null when it can
 */
function notApproved(project, id) {
  const { base, featureBranch } = project.config;
  if (currentBranch(project.root) === `${featureBranch}${id}` || hasOwnWork(project, id) || !refExists(base, project.root)) return null;
  const { state } = readAt(project, base, (p) => featureState(p, id));
  if (state !== 'no-spec' && state !== 'draft') return null;
  print(
    `${id}: ${state.toUpperCase()} on ${base}. ${featureBranch}${id} starts from an approved spec, so it is not created.`,
    `Next: ${NEXT_ACTION[state].replaceAll('<id>', id)}`,
  );
  return EXIT.NEEDS_HUMAN;
}

/** acproof start --phase <n>: opens the phase run and switches to its first feature the agent can move on. */
function startPhase(project, n) {
  const rows = phaseStates(project, n);
  const next = rows.find((r) => exitCodeFor(r.state) === EXIT.NOT_DONE);
  if (!next) {
    print(`Phase ${n}: nothing the agent can move on.`, ...rows.map((r) => `  ${r.id}: ${r.state}`));
    if (!rows.every((r) => r.state === 'done')) return EXIT.NEEDS_HUMAN;
    // a session that ended before its run did: the Stop hook still asks for what the pull requests owe
    if (withHook(project, 'phaseEnd').length && rows.some((r) => r.ref !== project.config.base)) openPhaseRun(project, n);
    return EXIT.OK;
  }
  const base = baseCheck(project, loadPlan(project), next.id, false);
  if (base.blocked) return EXIT.NEEDS_HUMAN;
  const { branch, action } = switchToFeature(project, next.id);
  openPhaseRun(project, n);
  openBuild(project, next.id);
  print(
    `Phase ${n} run started: ${rows.map((r) => `${r.id} (${r.state})`).join(', ')}.`,
    `${BRANCH_ACTION[action]} ${branch}.`,
    `${next.id}: ${next.state.toUpperCase()}`,
    ...bullets(next.reasons),
    `Next: ${NEXT_ACTION[next.state].replaceAll('<id>', next.id)}. Once it is done the Stop hook sends you on to the next.`,
    ...base.notes,
  );
  return EXIT.OK;
}

// ── acproof start ────────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof start <id>: switches to the feature's branch (creating it from the base) and prints its state. */
export const start = {
  name: 'start',
  summary: "Switch to a feature's branch (creating it from the base) and say what it needs; --phase: build a phase",
  usage: 'acproof start <id> [--build] [--ignore-deps] | acproof start --phase <n>',
  description: [
    'One feature is built on one branch, feature/<id> (featureBranch in config.json), which its PR',
    'merges, and the Stop hook keeps the agent working only there, once its build is open:',
    'with --build (when the human asked for the build), until the feature is done. Without it this only',
    'opens the branch, and nothing asks the agent to build.',
    'Switches to it, or creates it from the base branch once the spec is approved there (else exits 2).',
    'Refuses while specs or tests are uncommitted: they would end up on this feature\'s branch. Other',
    'uncommitted changes come along, as with git switch; git refuses when they would be overwritten.',
    'A missing branch is not created while a feature it depends on (PLAN.md) is not done on the base:',
    'the new branch would not have it. Exits 2 then: merge its PR, or --ignore-deps.',
    'Before it creates one, it fetches the base and brings the local one up to it (a merge, when the local',
    'one has approved specs origin does not have yet; never on a conflict).',
    'With --phase <n>: starts a phase run. Switches to the first feature of the phase the agent can',
    'move on (acproof status --phase <n>); once a feature lets the agent stop, the Stop hook sends it on to',
    'the next, until none is left, nothing changed since the last move, or maxIterations moves.',
    'Exits 2 when no feature of the phase can be moved on by the agent (each is done or waits on a human).',
  ],
  options: {
    phase: { type: 'string', description: 'start a phase run on the first feature of the phase the agent can move on' },
    build: { type: 'boolean', description: 'the human asked to build it: the Stop hook keeps the agent on it until it is done (--phase always does)' },
    'ignore-deps': IGNORE_DEPS,
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    if (values.phase !== undefined) {
      if (positionals.length) throw new UsageError(`an id or --phase, not both. Usage: ${this.usage}`);
      if (values['ignore-deps']) throw new UsageError(`--ignore-deps goes with an id, not --phase: a phase starts once the phases before it are merged. Usage: ${this.usage}`);
      return startPhase(project, phaseArg(values.phase));
    }
    const id = requireFeatureId(positionals, this.usage);
    const planned = loadPlan(project)?.features.some((f) => f.id === id);
    if (!planned && !project.featureIds().includes(id)) throw new AcproofError(`${id} is neither in ${project.planPath} nor a feature with a spec.`);

    const base = baseCheck(project, loadPlan(project), id, values['ignore-deps']);
    if (base.blocked) return EXIT.NEEDS_HUMAN;
    const waits = notApproved(project, id);
    if (waits !== null) return waits;
    const { branch, action } = switchToFeature(project, id);
    print(`${BRANCH_ACTION[action]} ${branch}.`, ...base.notes);
    const { state, reasons } = featureState(project, id, { strict: true });
    print(`${id}: ${state.toUpperCase()}`, ...bullets(reasons));
    const unbuilt = state === 'no-spec' || state === 'draft';
    if (values.build && !unbuilt) openBuild(project, id);
    if (state !== 'done') {
      print(values.build || exitCodeFor(state) !== EXIT.NOT_DONE
        ? `Next: ${NEXT_ACTION[state].replaceAll('<id>', id)}`
        : `Only the branch is open. When the human asks to build it: acproof start ${id} --build (implement skill)`);
    }
    if (state !== 'done') print(...dependencyNote(project, loadPlan(project), id));
    return EXIT.OK;
  },
};
