import { schemas, tmd } from './schemas.js';

/**
 * The workflow's own Markdown files:
 *   spec      spec.md: the acceptance criteria of one feature, and its lint
 *   plan      PLAN.md: the features, their dependencies and the build order
 */

// ── spec ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * spec.md, read with typed-markdown against the spec schema (`acproof card spec`): the `#` title, the named sections
 * and one `###` entry per acceptance criterion with **Type:**, **Tests:**, **Run:** and Given / When / Then steps.
 * The schema's own check holds the rules within one AC (a non-manual AC has Tests and a Run); that the Run names its
 * tests needs the project's runTarget, so lintSpec checks it.
 * @param {string} text
 * @returns {{
 *   title: string,
 *   acs: Array<{ id: string, title: string, type: string, tests: string[], run: string | null }>,
 *   errors: Array<{ line: number, column: number, code: string, message: string }>,
 * }} errors: what the schema does not explain; acs: the ACs that read, with what of them read (all of it when
 *   errors is empty)
 */
export function parseSpec(text) {
  const s = schemas().spec;
  const { value, errors } = tmd.read(text, s);
  const acs = (value['Acceptance criteria'] ?? []).map((ac) => ({
    id: ac.id,
    title: ac.title?.plain ?? '',
    type: ac.Type ?? '',
    tests: ac.Tests ?? [],
    run: ac.Run ?? null,
  }));
  return {
    title: value.title?.plain ?? '',
    acs,
    errors: errors.map(brief),
  };
}

/** A typed-markdown error as acproof reports it. */
function brief(e) {
  return { line: e.range.start.line, column: e.range.start.column, code: e.code, message: e.message };
}

/**
 * ACs whose test the CLI runs (everything but `manual`).
 * @param {ReturnType<typeof parseSpec>} spec
 * @returns {ReturnType<typeof parseSpec>['acs']}
 */
export function automatedAcs(spec) {
  return spec.acs.filter((ac) => ac.type !== 'manual');
}

/** The placeholders of runTarget: a test file's path, its file name, and its file name without the last extension. */
export const RUN_TARGET_FIELDS = Object.freeze(['{path}', '{name}', '{stem}']);

/**
 * What a Run must contain to name one test file, by the project's runTarget (`{path}`: the path itself;
 * `--test {stem}`: cargo's target, `--test orders_find` for `acceptance/tests/orders_find.rs`).
 * @param {string} runTarget
 * @param {string} file repo-relative path, as in **Tests:**
 * @returns {string}
 */
export function runTargetOf(runTarget, file) {
  const name = file.slice(file.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  return runTarget.replaceAll('{path}', file).replaceAll('{name}', name).replaceAll('{stem}', stem);
}

/**
 * Whether a Run names a test file's target: it contains it, and no letter, digit or `_` follows (so `--test orders`
 * does not name `orders_find`, nor `t/a.js` name `t/a.jsx`).
 * @param {string} run
 * @param {string} target
 */
function namesTarget(run, target) {
  for (let i = run.indexOf(target); i !== -1; i = run.indexOf(target, i + 1)) {
    if (!/\w/.test(run[i + target.length] ?? '')) return true;
  }
  return false;
}

/**
 * Problems of a spec: what typed-markdown reports, then the rules that need the project (the extensions' are added by
 * specErrors in project.js).
 * @param {ReturnType<typeof parseSpec>} spec
 * @param {{ hasReferences: boolean, runTarget: string }} options hasReferences: whether the project has REFERENCES.md
 *   (e2e needs it); runTarget: how a Run names each of its test files (config.json)
 * @returns {string[]} `line:column message`, or `AC-NN: message`; empty when the spec is clean
 */
export function lintSpec(spec, { hasReferences, runTarget }) {
  const errors = spec.errors.map((e) => `${e.line}:${e.column} ${e.message} (${e.code})`);
  for (const ac of spec.acs) {
    if (ac.type === 'manual' || !ac.run) continue;
    for (const t of ac.tests) {
      const target = runTargetOf(runTarget, t);
      if (!namesTarget(ac.run, target)) {
        errors.push(`${ac.id}: **Run:** must name its test file \`${t}\`${target === t ? '' : ` as runTarget in config.json says: \`${target}\``}`);
      }
    }
  }
  if (!hasReferences) {
    for (const ac of spec.acs) if (ac.type === 'e2e') errors.push(`${ac.id}: an e2e AC needs REFERENCES.md (how to build and exercise the product)`);
  }
  return errors;
}

// ── plan ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * PLAN.md, read with typed-markdown against the plan schema (`acproof card plan`): `## Intent`, then `## Features` with
 * one `### \`<id>\` <title>` entry per feature, an optional **Depends:** field and the scope as its text.
 * @param {string} text
 * @returns {{
 *   features: Array<{ id: string, title: string, dependsOn: string[], scope: string }>,
 *   errors: Array<{ line: number, column: number, code: string, message: string }>,
 * }} features: the entries that read (an entry whose heading has an error is left out); scope: its Markdown
 */
export function parsePlan(text) {
  const { value, errors } = tmd.read(text, schemas().plan);
  const features = (value.Features ?? []).map((f) => ({
    id: f.id,
    title: f.title?.plain ?? '',
    dependsOn: f.Depends ?? [],
    scope: f.body?.md ?? '',
  }));
  return { features, errors: errors.map(brief) };
}

/**
 * True for a plan not written yet: no features, and nothing wrong but sections still to fill in (acproof init writes it
 * so).
 * @param {ReturnType<typeof parsePlan>} plan
 * @returns {boolean}
 */
export function isUnwritten(plan) {
  return plan.features.length === 0 && plan.errors.every((e) => e.code === 'empty-value');
}

/**
 * Problems that make the plan unusable: what typed-markdown reports, then dependencies on itself or on a feature not
 * in the plan, and cycles.
 * @param {ReturnType<typeof parsePlan>} plan
 * @returns {string[]} `line:column message (code)` or `<id>: message`; empty for a valid plan
 */
export function validatePlan(plan) {
  const errors = plan.errors.map((e) => `${e.line}:${e.column} ${e.message} (${e.code})`);
  const ids = new Set(plan.features.map((f) => f.id));
  for (const f of plan.features) {
    for (const d of f.dependsOn) {
      if (d === f.id) errors.push(`${f.id}: depends on itself`);
      else if (!ids.has(d)) errors.push(`${f.id}: depends on ${d}, which is not in the plan`);
    }
  }
  const cycle = findCycle(plan.features);
  if (cycle) errors.push(`dependency cycle: ${cycle.join(' -> ')}`);
  return errors;
}

/**
 * Features in build order: dependencies first, otherwise the order of the file. Assumes a valid plan.
 * @param {ReturnType<typeof parsePlan>} plan
 * @returns {ReturnType<typeof parsePlan>['features']}
 */
export function buildOrder(plan) {
  const byId = new Map(plan.features.map((f) => [f.id, f]));
  const done = new Set();
  const order = [];
  const visit = (f) => {
    if (done.has(f.id)) return;
    done.add(f.id);
    for (const d of f.dependsOn) if (byId.has(d)) visit(byId.get(d));
    order.push(f);
  };
  plan.features.forEach(visit);
  return order;
}

/**
 * Each feature's phase: 0 when it depends on nothing, else one more than the highest phase it depends on. Features in
 * one phase never depend on each other, so they can be built side by side. Assumes a valid plan.
 * @param {ReturnType<typeof parsePlan>} plan
 * @returns {Map<string, number>} by id
 */
export function phases(plan) {
  const phase = new Map();
  for (const f of buildOrder(plan)) {
    phase.set(f.id, f.dependsOn.reduce((max, d) => Math.max(max, (phase.get(d) ?? -1) + 1), 0));
  }
  return phase;
}

/** The first dependency cycle, as ids ending where they start (`a -> b -> a`), or null. */
function findCycle(features) {
  const byId = new Map(features.map((f) => [f.id, f]));
  const state = new Map(); // undefined: new, 1: on the stack, 2: finished
  const stack = [];
  const visit = (id) => {
    state.set(id, 1);
    stack.push(id);
    for (const d of byId.get(id).dependsOn) {
      if (!byId.has(d) || d === id) continue;
      if (state.get(d) === 1) return [...stack.slice(stack.indexOf(d)), d];
      if (!state.has(d)) {
        const found = visit(d);
        if (found) return found;
      }
    }
    stack.pop();
    state.set(id, 2);
    return null;
  };
  for (const f of features) {
    if (!state.has(f.id)) {
      const found = visit(f.id);
      if (found) return found;
    }
  }
  return null;
}
