import { field, isPlaceholder, listValue, parseFrontmatter, sections } from './markdown.js';

export const AC_TYPES = ['e2e', 'integration', 'unit', 'manual'];
const AC_HEADING = /^(AC-\d+):\s*(.*)$/;

/**
 * spec.md: frontmatter (id, title), free sections, one `## AC-NN: <behaviour>` section per
 * acceptance criterion with `- Type:`, `- Test:`, `- Run:` and Given / When / Then lines, and an
 * optional `## Test support` section whose `- Locked:` field lists the files the tests rely on.
 */
export function parseSpec(text) {
  const { data, body } = parseFrontmatter(text);
  const acs = [];
  let support = [];
  let supportField = null;
  for (const s of sections(body)) {
    if (/^test support$/i.test(s.heading.trim())) {
      supportField = field(s.content, 'Locked');
      support = isPlaceholder(supportField) ? [] : listValue(supportField);
      continue;
    }
    const m = AC_HEADING.exec(s.heading);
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
  return { frontmatter: data, acs, support, supportField };
}

/** ACs whose test the CLI runs (everything but `manual`). */
export function automatedAcs(spec) {
  return spec.acs.filter((ac) => ac.type !== 'manual');
}

/** Structural problems. `hasReferences`: whether the project has REFERENCES.md (e2e needs it). */
export function lintSpec(spec, { id, hasReferences }) {
  const errors = [];
  const fm = spec.frontmatter;
  if (fm.id !== id) errors.push(`frontmatter id is "${fm.id ?? ''}", expected "${id}"`);
  if (isPlaceholder(fm.title)) errors.push('frontmatter title is not filled in');
  if (spec.acs.length === 0) errors.push('no acceptance criteria (## AC-01: ...)');
  if (spec.supportField != null && isPlaceholder(spec.supportField)) {
    errors.push('Test support: list the files the AC tests rely on (runner config, helpers, fixtures), or —');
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

function cap(s) {
  return s[0].toUpperCase() + s.slice(1);
}
