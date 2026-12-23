import { EXIT, UsageError, bullets, print, printJson, table, warn } from '../lib/core.js';
import { buildOrder, isUnwritten, parsePlan, phases, validatePlan } from '../lib/docs.js';
import { extensionStates } from '../lib/extensions.js';
import { featureStates, phaseArg, phaseStates, readAt } from '../lib/phase.js';
import { refExists, updateBase } from '../lib/git.js';
import { documentProblems, featureIdArg, findProject, loadPlan, loadProject } from '../lib/project.js';
import { KINDS, formatCard } from '../lib/schemas.js';
import { NEXT_ACTION, exitCodeFor, featureState } from '../lib/state.js';

/**
 * Commands that only read and report:
 *   acproof status  is a feature (or every feature) done
 *   acproof next    the features that can be worked on now
 *   acproof plan    PLAN.md checked, in build order
 *   acproof lint    PLAN.md and the specs checked for structure
 *   acproof card    the format of one kind of document, for the agent to read before it writes one
 */

// ── acproof status ───────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof status [<id>]: a feature's state, or every feature's; exit 0 only when done. */
export const status = {
  name: 'status',
  summary: 'Is the feature done? Exit 0 only when it is: use it as a /goal condition',
  usage: 'acproof status [<id> | --phase <n>] [--json]',
  description: [
    'With an id: done only when every AC passed in a report for exactly the code in the',
    'working tree (only report files may differ), made against the current approval.',
    'With --phase: every feature of that phase of the plan (acproof plan), each read on its own',
    'branch as acproof status <id> reads it there (the checked-out branch with its uncommitted',
    'changes, any other at its last commit; the base once the branch is gone).',
    'Without either: every feature in the plan (or every spec) on this branch and whether all',
    'are done, and the state of each extension that has one (acproof ext list).',
    '',
    'Exit codes (for several features: 0 when all are done, 1 when the agent can move one on, else 2):',
    '  0  done',
    '  1  not done: the agent can move it on (implement, fix, verify again)',
    '  2  needs a human: write or approve the spec, or sign off a manual check',
  ],
  options: {
    phase: { type: 'string', description: 'the features of this phase, each on its branch' },
    json: { type: 'boolean', description: 'print machine-readable output' },
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    if (values.phase !== undefined) {
      if (positionals.length) throw new UsageError(`an id or --phase, not both. Usage: ${this.usage}`);
      return phaseStatus(project, phaseArg(values.phase), values.json);
    }
    return positionals[0] ? one(project, featureIdArg(positionals[0]), values.json) : all(project, values.json);
  },
};

/** The exit code of several features: 0 when all are done, 1 when the agent can move one on, else 2. */
function overallCode(rows) {
  if (rows.every((r) => r.state === 'done')) return EXIT.OK;
  return rows.some((r) => exitCodeFor(r.state) === EXIT.NOT_DONE) ? EXIT.NOT_DONE : EXIT.NEEDS_HUMAN;
}

/** acproof status --phase <n>: each feature of the phase, on its branch. */
function phaseStatus(project, n, json) {
  const rows = phaseStates(project, n);
  const code = overallCode(rows);
  if (json) {
    printJson({ phase: n, done: code === EXIT.OK, features: rows });
    return code;
  }
  print(...table([['FEATURE', 'STATE', 'READ ON'], ...rows.map((r) => [r.id, r.state, r.ref ?? '—'])]));
  const open = rows.filter((r) => r.state !== 'done');
  if (open.length) {
    print('');
    for (const r of open) print(`${r.id}: ${NEXT_ACTION[r.state].replaceAll('<id>', r.id)}`, ...bullets(r.reasons));
  }
  print('', code === EXIT.OK ? `Phase ${n} done.` : `Phase ${n}: ${rows.length - open.length}/${rows.length} done.`);
  return code;
}

/** acproof status <id>: one feature's state, reasons and next step. */
function one(project, id, json) {
  const { state, reasons } = featureState(project, id, { strict: true });
  const code = exitCodeFor(state);
  if (json) {
    printJson({ id, state, done: state === 'done', reasons, next: NEXT_ACTION[state].replaceAll('<id>', id) });
    return code;
  }
  print(`${id}: ${state.toUpperCase()}`, ...bullets(reasons));
  if (state !== 'done') print(`Next: ${NEXT_ACTION[state].replaceAll('<id>', id)}`);
  return code;
}

/** acproof status: every feature in build order (or every spec), and the extensions' states. */
function all(project, json) {
  const plan = loadPlan(project);
  const ids = plan ? buildOrder(plan).map((f) => f.id) : project.featureIds();
  const rows = ids.map((id) => ({ id, ...featureState(project, id) }));
  const extensions = extensionStates(project);
  const code = overallCode(rows);
  if (json) {
    const states = Object.fromEntries(extensions.map((e) => [e.name, e.state]));
    printJson({ done: code === EXIT.OK, ...(extensions.length ? { extensions: states } : {}), features: rows });
    return code;
  }
  for (const e of extensions) print(`${e.label}: ${e.state}`);
  if (extensions.length) print('');
  if (rows.length === 0) {
    print('No features yet.');
    return EXIT.OK;
  }
  print(...table([['FEATURE', 'STATE'], ...rows.map((r) => [r.id, r.state])]));
  print('', code === EXIT.OK ? 'All done.' : `${rows.filter((r) => r.state === 'done').length}/${rows.length} done.`);
  return code;
}

// ── acproof next ─────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Features that can be worked on now: not done on their own branch, with every dependency done on the base, which is
 * what acproof new and acproof start ask for.
 * @param {import('../lib/project.js').Project} project
 * @returns {{ next: Array<{ id: string, title: string, state: string, action: string }>, unmerged: string[] }} in build
 *   order, both empty without a plan; unmerged: the features done on their branch and not on the base yet
 */
export function nextFeatures(project) {
  const plan = loadPlan(project);
  if (!plan) return { next: [], unmerged: [] };
  const order = buildOrder(plan);
  const { base } = project.config;
  const states = new Map(featureStates(project, order.map((f) => f.id)).map((r) => [r.id, r.state]));
  const doneIn = (p) => new Set(order.filter((f) => featureState(p, f.id).state === 'done').map((f) => f.id));
  const merged = refExists(`refs/heads/${base}`, project.root) ? readAt(project, base, doneIn) : doneIn(project);
  return {
    next: order
      .filter((f) => states.get(f.id) !== 'done' && f.dependsOn.every((d) => merged.has(d)))
      .map((f) => ({ id: f.id, title: f.title, state: states.get(f.id), action: NEXT_ACTION[states.get(f.id)].replaceAll('<id>', f.id) })),
    unmerged: order.filter((f) => states.get(f.id) === 'done' && !merged.has(f.id)).map((f) => f.id),
  };
}

/** acproof next: the features whose dependencies are done, and what each needs. */
export const next = {
  name: 'next',
  summary: 'List the features that can be worked on now, and what each needs',
  usage: 'acproof next [--json]',
  description: [
    'A feature is ready when every feature it depends on is done on the base, that is merged; its own',
    'state is read on its branch. Features done and not merged yet are named below the list.',
    'First fetches the base and brings the local one up to it, so what was merged on the remote counts.',
    'Features listed together do not depend on each other and can be built in parallel.',
    'With an extension that is not ready yet (one a human approves), it says so first: features wait for it.',
  ],
  options: {
    json: { type: 'boolean', description: 'print machine-readable output' },
  },
  run({ values, cwd }) {
    const project = loadProject(cwd);
    const { problem } = updateBase(project);
    if (problem) warn(`${project.config.base} was not updated from origin (${problem}): what was merged there since may be missing here.`);
    const { next, unmerged } = nextFeatures(project);
    const waiting = extensionStates(project).filter((e) => !e.ready);
    if (values.json) {
      printJson(next);
      return EXIT.OK;
    }
    for (const e of waiting) {
      print(`${e.label}: ${e.state}. ${e.next}`, ...bullets(e.reasons), `Features are approved only once it is ready.`, '');
    }
    const merge = unmerged.length ? `Done, not merged into the local ${project.config.base} yet: ${unmerged.join(', ')}.` : null;
    if (next.length === 0) {
      print(merge ?? (loadPlan(project) ? 'Nothing to do: every feature in the plan is done.' : `No features in ${project.planPath} yet.`));
      return EXIT.OK;
    }
    print(...table([['FEATURE', 'STATE', 'NEXT'], ...next.map((f) => [f.id, f.state, f.action])]));
    if (merge) print('', merge);
    return EXIT.OK;
  },
};

// ── acproof plan ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof plan: checks PLAN.md and lists its features in build order with their state. */
export const plan = {
  name: 'plan',
  summary: 'Check PLAN.md and show the build order with each feature\'s phase and state',
  usage: 'acproof plan [--json]',
  description: [
    'Checks ids, dependencies and cycles, then lists the features dependencies first.',
    'A feature\'s phase is 0 when it depends on nothing, else one more than the highest phase it',
    'depends on: the features of one phase can be built side by side (acproof status --phase <n>).',
    'Each feature\'s state is read on its own branch (the checked-out one with its uncommitted changes),',
    'or on the base when it has none, so it is the same whatever branch is checked out.',
    'Exits 1 when the plan has problems.',
  ],
  options: {
    json: { type: 'boolean', description: 'print machine-readable output' },
  },
  run({ values, cwd }) {
    const project = loadProject(cwd);
    const text = project.read(project.planPath);
    if (text == null) {
      warn(`no ${project.planPath}. Run: acproof init`);
      return EXIT.NOT_DONE;
    }
    const plan = parsePlan(text);
    const errors = isUnwritten(plan) ? [] : validatePlan(plan);
    if (errors.length) {
      warn(`${project.planPath} has problems:`, ...bullets(errors.map((e) => located(project.planPath, e))));
      return EXIT.NOT_DONE;
    }
    const phase = phases(plan);
    const order = buildOrder(plan);
    const states = featureStates(project, order.map((f) => f.id));
    const rows = order.map((f, i) => ({ ...f, phase: phase.get(f.id), state: states[i].state, ref: states[i].ref }));
    if (values.json) {
      printJson(rows);
      return EXIT.OK;
    }
    if (rows.length === 0) {
      print(`${project.planPath} lists no features yet (the format: acproof card plan).`);
      return EXIT.OK;
    }
    print(...table([
      ['#', 'PHASE', 'FEATURE', 'STATE', 'READ ON', 'DEPENDS ON'],
      ...rows.map((f, i) => [i + 1, f.phase, f.id, f.state, f.ref ?? '—', f.dependsOn.join(', ') || '—']),
    ]));
    return EXIT.OK;
  },
};

// ── acproof card ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof card <kind>: the format card of a kind of document. */
export const card = {
  name: 'card',
  summary: 'Print the format of a document kind (structure, rules, an example): read it before writing one',
  usage: `acproof card <${KINDS.join('|')}|an extension's kind>`,
  description: [
    'The card comes from the same schema acproof reads the document with, so it cannot drift from the checks.',
    'Kinds: plan (PLAN.md), spec, tasks and progress (in each feature folder), and in a project the kinds',
    'of the extensions it uses (acproof ext list).',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = findProject(cwd);
    const extra = Object.fromEntries((project?.extensions ?? []).flatMap((e) => Object.entries(e.documents).map(([k, d]) => [k, d.schema])));
    const kinds = [...KINDS, ...Object.keys(extra)];
    const usage = `acproof card <${kinds.join('|')}>`;
    const kind = positionals[0];
    if (!kind) throw new UsageError(`a kind is needed. Usage: ${usage}`);
    if (positionals.length > 1) throw new UsageError(`one kind at a time. Usage: ${usage}`);
    if (!kinds.includes(kind)) throw new UsageError(`unknown kind "${kind}". Usage: ${usage}`);
    print(formatCard(kind, extra[kind]).trimEnd());
    return EXIT.OK;
  },
};

// ── acproof lint ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof lint [<id>...]: structure problems of PLAN.md and the features' spec.md, tasks.md and progress.md. */
export const lint = {
  name: 'lint',
  summary: 'Check the structure of PLAN.md and each feature\'s spec.md, tasks.md and progress.md',
  usage: 'acproof lint [<id>...]',
  description: [
    'Without ids: PLAN.md and every feature that has a spec.md. A task\'s Covers must name an AC of its spec.',
    'Only the spec is needed for acproof approve and acproof verify; tasks.md and progress.md are the agent\'s notes.',
    'Checks structure only, against the format acproof card prints (sections, fields, Given/When/Then, test paths),',
    'each problem with its line and column. Whether the criteria are good is a review job.',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = loadProject(cwd);
    const problems = [];
    const add = (rel, where) => {
      const found = documentProblems(project, rel);
      if (found) problems.push(...found.problems.map((e) => located(rel, e, where)));
    };

    if (positionals.length === 0) add(project.planPath);
    const ids = positionals.length ? positionals.map(featureIdArg) : project.featureIds();
    for (const id of ids) {
      const f = project.feature(id);
      if (!project.exists(f.spec)) {
        problems.push(`${id}: no spec for ${id} (${f.spec}). Create it with: acproof new ${id}`);
        continue;
      }
      add(f.spec, id);
      add(f.tasks);
      add(f.progress);
    }

    if (problems.length) {
      warn('Problems:', ...bullets(problems));
      return EXIT.NOT_DONE;
    }
    print(`Clean (${ids.length} feature${ids.length === 1 ? '' : 's'}).`);
    return EXIT.OK;
  },
};

/**
 * A problem with where it is: `file:line:column message` when it has a position, else `<where>: message`.
 * @param {string} file repo-relative path
 * @param {string} problem `line:column message`, or a message
 * @param {string} [where] what a problem without a position is about (default: the file)
 */
function located(file, problem, where = file) {
  return /^\d+:\d+ /.test(problem) ? `${file}:${problem}` : `${where}: ${problem}`;
}
