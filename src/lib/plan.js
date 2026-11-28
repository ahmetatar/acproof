import { field, listValue, sections } from './markdown.js';

export const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

/**
 * PLAN.md: every `## <id>: <title>` section is a feature with `- Depends on:` and `- Scope:`.
 * Other sections (`## Intent`, notes) are ignored.
 */
export function parsePlan(text) {
  const features = [];
  for (const s of sections(text)) {
    const m = /^([^\s:]+):\s*(.+)$/.exec(s.heading);
    if (!m) continue;
    features.push({
      id: m[1],
      title: m[2],
      dependsOn: listValue(field(s.content, 'Depends on')),
      scope: field(s.content, 'Scope') || '',
    });
  }
  return { features };
}

/** Problems that make the plan unusable: bad or repeated ids, unknown dependencies, cycles. */
export function validatePlan(plan) {
  const errors = [];
  const ids = new Set();
  for (const f of plan.features) {
    if (!ID_PATTERN.test(f.id)) errors.push(`${f.id}: an id is lowercase letters, digits and dashes`);
    if (ids.has(f.id)) errors.push(`${f.id}: listed twice`);
    ids.add(f.id);
  }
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

/** Features in build order: dependencies first, otherwise the order of the file. Assumes a valid plan. */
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
