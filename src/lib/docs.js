/**
 * The workflow's own Markdown files:
 *   markdown  small, strict helpers for their format (frontmatter, `## ` sections, `- Name: value` fields)
 *   spec      spec.md: the acceptance criteria of one feature, and its lint
 *   plan      PLAN.md: the features, their dependencies and the build order
 */

// ── markdown ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Splits `---` frontmatter (flat `key: value` lines) from the body.
 * @param {string} text
 * @returns {{ data: Record<string, string>, body: string }} data is empty without frontmatter
 */
export function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { data: {}, body: text };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*?)\s*(?:#.*)?$/.exec(line);
    if (kv) data[kv[1]] = kv[2];
  }
  return { data, body: text.slice(m[0].length) };
}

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

/** The kinds of acceptance criteria. Every kind but `manual` has a test fw runs. */
export const AC_TYPES = ['e2e', 'integration', 'unit', 'manual'];
const AC_HEADING = /^(AC-\d+):\s*(.*)$/;
/** Template text left in a section: `<...>`, or `<words with spaces>` (may span lines). */
const TEMPLATE_TEXT = /<(?:\.\.\.|[^\s!/<>`][^<>`]*\s[^<>`]*)>/;
/** A dotted name in backticks, such as `color.feedback.danger`: a design token when its first part is a token group. */
const DOTTED = /`([A-Za-z][\w-]*(?:\.[\w-]+)+)`/g;

/**
 * spec.md: frontmatter (id, title), free sections, one `## AC-NN: <behaviour>` section per
 * acceptance criterion with `- Type:`, `- Test:`, `- Run:` and Given / When / Then lines.
 * @param {string} text
 * @returns {{
 *   frontmatter: Record<string, string>,
 *   acs: Array<{ id: string, title: string, type: string, tests: string[], run: string | null, steps: { given: boolean, when: boolean, then: boolean } }>,
 *   unfilled: Array<{ section: string, text: string }>,
 *   tokenRefs: string[],
 * }} unfilled: template text left in a section; tokenRefs: every dotted name in backticks
 */
export function parseSpec(text) {
  const { data, body } = parseFrontmatter(text);
  const acs = [];
  const unfilled = [];
  for (const s of sections(body)) {
    const prose = stripCode(s.content);
    const m = AC_HEADING.exec(s.heading);
    const left = TEMPLATE_TEXT.exec(prose);
    if (left) unfilled.push({ section: m ? m[1] : s.heading.trim(), text: left[0] });
    if (!m) continue;
    acs.push({
      id: m[1],
      title: m[2].trim(),
      type: (field(s.content, 'Type') || '').toLowerCase(),
      tests: listValue(field(s.content, 'Test')),
      run: field(s.content, 'Run'),
      steps: {
        given: hasStep(s.content, 'Given'),
        when: hasStep(s.content, 'When'),
        then: hasStep(s.content, 'Then'),
      },
    });
  }
  const tokenRefs = [...new Set([...body.replace(/<!--[\s\S]*?-->/g, '').matchAll(DOTTED)].map((m) => m[1]))];
  return { frontmatter: data, acs, unfilled, tokenRefs };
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
 * Structural problems of a spec.
 * @param {ReturnType<typeof parseSpec>} spec
 * @param {{ id: string, hasReferences: boolean, tokens?: Set<string> | null }} options
 *   id: the feature's id; hasReferences: whether the project has REFERENCES.md (e2e needs it);
 *   tokens: the design system's token paths, when the project has one that loads
 * @returns {string[]} empty when the spec is clean
 */
export function lintSpec(spec, { id, hasReferences, tokens = null }) {
  const errors = [];
  const fm = spec.frontmatter;
  if (fm.id !== id) errors.push(`frontmatter id is "${fm.id ?? ''}", expected "${id}"`);
  if (isPlaceholder(fm.title)) errors.push('frontmatter title is not filled in');
  if (spec.acs.length === 0) errors.push('no acceptance criteria (## AC-01: ...)');
  for (const u of spec.unfilled) {
    errors.push(`${u.section}: template text is not filled in: "${oneLine(u.text)}" (write — when it does not apply)`);
  }
  if (tokens) {
    const groups = new Set([...tokens].map((t) => t.split('.')[0]));
    const known = (ref) => tokens.has(ref) || [...tokens].some((t) => t.startsWith(`${ref}.`));
    for (const ref of spec.tokenRefs) {
      if (groups.has(ref.split('.')[0]) && !known(ref)) errors.push(`names the token \`${ref}\`, which the design system does not have (a new token is a question for the human)`);
    }
  }

  const seen = new Set();
  for (const ac of spec.acs) {
    const p = (msg) => errors.push(`${ac.id}: ${msg}`);
    if (seen.has(ac.id)) p('listed twice');
    seen.add(ac.id);
    if (isPlaceholder(ac.title)) p('the heading needs the behaviour, e.g. "## AC-01: Guest finds an order by id"');
    if (!AC_TYPES.includes(ac.type)) p(`Type must be one of ${AC_TYPES.join(', ')}`);
    for (const step of ['given', 'when', 'then']) {
      if (!ac.steps[step]) p(`missing a "${cap(step)}" line`);
    }
    if (ac.type === 'manual') continue;
    if (ac.tests.length === 0 || ac.tests.some(isPlaceholder)) p('Test needs the test file path(s)');
    if (isPlaceholder(ac.run)) p('Run needs the command that runs only this test');
    else for (const t of ac.tests) if (!ac.run.includes(t)) p(`Run must name its test file ${t}`);
    if (ac.type === 'e2e' && !hasReferences) p('an e2e AC needs REFERENCES.md (how to build, start and drive the app)');
  }
  return errors;
}

/** True when the content has a Given, When or Then line (`word`), as a list item or bold or not. */
function hasStep(content, word) {
  return new RegExp(`^\\s*(?:[-*]\\s+)?(?:\\*\\*)?${word}\\b`, 'im').test(content);
}

/** Content without fenced code blocks, inline code and comments, where `<...>` is code, not template text. */
function stripCode(content) {
  return content.replace(/^\s*(```|~~~)[\s\S]*?^\s*\1.*$/gm, '').replace(/`[^`\n]*`/g, '').replace(/<!--[\s\S]*?-->/g, '');
}

/** The text on one line, cut to `max` characters. */
function oneLine(text, max = 60) {
  const t = text.replace(/\s+/g, ' ');
  return t.length <= max ? t : `${t.slice(0, max - 1)}…>`;
}

/** The word with its first letter in upper case. */
function cap(s) {
  return s[0].toUpperCase() + s.slice(1);
}

// ── plan ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A feature id: lowercase letters, digits and dashes. */
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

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
