import { field, isPlaceholder, listValue, parseFrontmatter, sections } from './markdown.js';

export const AC_TYPES = ['e2e', 'integration', 'unit', 'manual'];
const AC_HEADING = /^(AC-\d+):\s*(.*)$/;
/** Template text left in a section: `<...>`, or `<words with spaces>` (may span lines). */
const TEMPLATE_TEXT = /<(?:\.\.\.|[^\s!/<>`][^<>`]*\s[^<>`]*)>/;
/** A dotted name in backticks, such as `color.feedback.danger`: a design token when its first part is a token group. */
const DOTTED = /`([A-Za-z][\w-]*(?:\.[\w-]+)+)`/g;

/**
 * spec.md: frontmatter (id, title), free sections, one `## AC-NN: <behaviour>` section per
 * acceptance criterion with `- Type:`, `- Test:`, `- Run:` and Given / When / Then lines, and an
 * optional `## Test support` section whose `- Locked:` field lists the files the tests rely on.
 */
export function parseSpec(text) {
  const { data, body } = parseFrontmatter(text);
  const acs = [];
  const unfilled = [];
  let support = [];
  let supportField = null;
  for (const s of sections(body)) {
    const prose = stripCode(s.content);
    if (/^test support$/i.test(s.heading.trim())) {
      supportField = field(s.content, 'Locked');
      support = isPlaceholder(supportField) ? [] : listValue(supportField);
      // the Locked field has its own check
      const left = TEMPLATE_TEXT.exec(prose.replace(/^\s*[-*]\s+(?:\*\*)?Locked\b.*$/im, ''));
      if (left) unfilled.push({ section: s.heading.trim(), text: left[0] });
      continue;
    }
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
  return { frontmatter: data, acs, support, supportField, unfilled, tokenRefs };
}

/** ACs whose test the CLI runs (everything but `manual`). */
export function automatedAcs(spec) {
  return spec.acs.filter((ac) => ac.type !== 'manual');
}

/**
 * Structural problems. `hasReferences`: whether the project has REFERENCES.md (e2e needs it).
 * `tokens`: the design system's token paths (a Set), when the project has one that loads.
 */
export function lintSpec(spec, { id, hasReferences, tokens = null }) {
  const errors = [];
  const fm = spec.frontmatter;
  if (fm.id !== id) errors.push(`frontmatter id is "${fm.id ?? ''}", expected "${id}"`);
  if (isPlaceholder(fm.title)) errors.push('frontmatter title is not filled in');
  if (spec.acs.length === 0) errors.push('no acceptance criteria (## AC-01: ...)');
  if (spec.supportField != null && isPlaceholder(spec.supportField)) {
    errors.push('Test support: list the files the AC tests rely on (runner config, helpers, fixtures), or —');
  }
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

function hasStep(content, word) {
  return new RegExp(`^\\s*(?:[-*]\\s+)?(?:\\*\\*)?${word}\\b`, 'im').test(content);
}

/** Content without fenced code blocks, inline code and comments, where `<...>` is code, not template text. */
function stripCode(content) {
  return content.replace(/^\s*(```|~~~)[\s\S]*?^\s*\1.*$/gm, '').replace(/`[^`\n]*`/g, '').replace(/<!--[\s\S]*?-->/g, '');
}

function oneLine(text, max = 60) {
  const t = text.replace(/\s+/g, ' ');
  return t.length <= max ? t : `${t.slice(0, max - 1)}…>`;
}

function cap(s) {
  return s[0].toUpperCase() + s.slice(1);
}
