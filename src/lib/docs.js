import { ID_PATTERN, schemas, tmd } from './schemas.js';

/**
 * The workflow's own Markdown files:
 *   markdown  small helpers for the files not yet read with typed-markdown (`## ` sections, `- Name: value` fields)
 *   spec      spec.md: the acceptance criteria of one feature, and its lint
 *   plan      PLAN.md: the features, their dependencies and the build order
 */

// ── markdown ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Level-2 sections in file order. Text before the first `## ` is dropped; a `## ` inside a code fence is not a heading.
 * @param {string} body
 * @returns {Array<{ heading: string, content: string }>}
 */
export function sections(body) {
  const out = [];
  let current = null;
  let fence = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const h = !fence && /^##\s+(.+?)\s*$/.exec(line);
    if (h) {
      current = { heading: h[1], content: [] };
      out.push(current);
    } else if (current) {
      current.content.push(line);
    }
  }
  return out.map((s) => ({ heading: s.heading, content: s.content.join('\n') }));
}

/**
 * The value of a `- Name: value` list field (also `- **Name:** value`). Surrounding backticks are removed.
 * @param {string} content a section's content
 * @param {string} name
 * @returns {string | null} null when the field is not there
 */
export function field(content, name) {
  const re = new RegExp(`^\\s*[-*]\\s+(?:\\*\\*)?${escape(name)}:?(?:\\*\\*)?:?\\s*(.*?)\\s*$`, 'im');
  const m = re.exec(content);
  return m ? unquote(m[1]) : null;
}

/**
 * Comma-separated list value; "—", "-" and "none" mean empty.
 * @param {string | null} value
 * @returns {string[]}
 */
export function listValue(value) {
  if (value == null) return [];
  const v = value.trim();
  if (!v || /^(—|-|–|none)$/i.test(v)) return [];
  return v.split(',').map((s) => unquote(s.trim())).filter(Boolean);
}

/**
 * True for template text that was never filled in, such as `<Short title>`, and for no value at all.
 * @param {string | null | undefined} value
 * @returns {boolean}
 */
export function isPlaceholder(value) {
  return value == null || value.trim() === '' || /^<[^>]*>$/.test(value.trim());
}

/** The value without surrounding backticks. */
function unquote(s) {
  return s.replace(/^`(.*)`$/, '$1');
}

/** The text with every regular expression character escaped. */
function escape(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ── spec ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A dotted name, such as `color.feedback.danger`: a design token when its first part is a token group. */
const DOTTED = /^[A-Za-z][\w-]*(?:\.[\w-]+)+$/;

/**
 * spec.md, read with typed-markdown against the spec schema (`fw card spec`): the `#` title, the named sections and
 * one `###` entry per acceptance criterion with **Type:**, **Tests:**, **Run:** and Given / When / Then steps.
 * The schema's own check holds the rules within one AC (a non-manual AC has Tests and a Run that names them).
 * @param {string} text
 * @returns {{
 *   title: string,
 *   acs: Array<{ id: string, title: string, type: string, tests: string[], run: string | null }>,
 *   errors: Array<{ line: number, column: number, code: string, message: string }>,
 *   tokenRefs: Array<{ name: string, line: number, column: number }>,
 * }} errors: what the schema does not explain; acs: the ACs that read, with what of them read (all of it when
 *   errors is empty); tokenRefs: every inline code span that holds a dotted name, outside comments and code blocks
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
  const tokenRefs = [];
  const walk = (node) => {
    if (node.type === 'inlineCode' && DOTTED.test(node.value)) {
      tokenRefs.push({ name: node.value, line: node.position.start.line, column: node.position.start.column });
    }
    for (const child of node.children ?? []) walk(child);
  };
  walk(tmd.parse(text));
  return {
    title: value.title?.plain ?? '',
    acs,
    errors: errors.map((e) => ({ line: e.range.start.line, column: e.range.start.column, code: e.code, message: e.message })),
    tokenRefs,
  };
}

/**
 * ACs whose test the CLI runs (everything but `manual`).
 * @param {ReturnType<typeof parseSpec>} spec
 * @returns {ReturnType<typeof parseSpec>['acs']}
 */
export function automatedAcs(spec) {
  return spec.acs.filter((ac) => ac.type !== 'manual');
}

/**
 * Problems of a spec: what typed-markdown reports, then the rules that need the project.
 * @param {ReturnType<typeof parseSpec>} spec
 * @param {{ hasReferences: boolean, tokens?: Set<string> | null }} options
 *   hasReferences: whether the project has REFERENCES.md (e2e needs it);
 *   tokens: the design system's token paths, when the project has one that loads
 * @returns {string[]} `line:column message`, or `AC-NN: message`; empty when the spec is clean
 */
export function lintSpec(spec, { hasReferences, tokens = null }) {
  const errors = spec.errors.map((e) => `${e.line}:${e.column} ${e.message} (${e.code})`);
  if (tokens) {
    const groups = new Set([...tokens].map((t) => t.split('.')[0]));
    const known = (ref) => tokens.has(ref) || [...tokens].some((t) => t.startsWith(`${ref}.`));
    for (const ref of spec.tokenRefs) {
      if (groups.has(ref.name.split('.')[0]) && !known(ref.name)) {
        errors.push(`${ref.line}:${ref.column} names the token \`${ref.name}\`, which the design system does not have (a new token is a question for the human)`);
      }
    }
  }
  if (!hasReferences) {
    for (const ac of spec.acs) if (ac.type === 'e2e') errors.push(`${ac.id}: an e2e AC needs REFERENCES.md (how to build, start and drive the app)`);
  }
  return errors;
}

// ── plan ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * PLAN.md: every `## <id>: <title>` section is a feature with `- Depends on:` and `- Scope:`.
 * Other sections (`## Intent`, notes) are ignored.
 * @param {string} text
 * @returns {{ features: Array<{ id: string, title: string, dependsOn: string[], scope: string }> }}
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

/**
 * Problems that make the plan unusable: bad or repeated ids, unknown dependencies, cycles.
 * @param {ReturnType<typeof parsePlan>} plan
 * @returns {string[]} empty for a valid plan
 */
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
