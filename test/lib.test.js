import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lostLines } from '../src/commands/hook.js';
import { parseVerdicts } from '../src/lib/approval.js';
import { buildOrder, isUnwritten, parsePlan, parseSpec, validatePlan } from '../src/lib/docs.js';
import { acProblems } from '../src/lib/schemas.js';

describe('plan', () => {
  /** A plan with these feature entries. */
  const plan = (...entries) => `# Plan\n\n## Intent\n\nAn app.\n\n## Features\n\n${entries.join('\n\n')}\n`;
  const entry = (id, deps = []) => `### \`${id}\` ${id.toUpperCase()}\n\n${deps.length ? `- **Depends:** ${deps.map((d) => `\`${d}\``).join(', ')}\n\n` : ''}Scope of ${id}.`;

  it('reads each feature: id, title, dependencies and scope', () => {
    assert.deepEqual(parsePlan(plan(entry('a'), entry('b', ['a']))), {
      features: [
        { id: 'a', title: 'A', dependsOn: [], scope: 'Scope of a.' },
        { id: 'b', title: 'B', dependsOn: ['a'], scope: 'Scope of b.' },
      ],
      errors: [],
    });
  });

  it('keeps file order among independent features', () => {
    const p = parsePlan(plan(entry('b'), entry('a'), entry('c', ['a', 'b'])));
    assert.deepEqual(validatePlan(p), []);
    assert.deepEqual(buildOrder(p).map((f) => f.id), ['b', 'a', 'c']);
  });

  it('reports what typed-markdown finds with its position, then self, unknown and cyclic dependencies', () => {
    assert.deepEqual(validatePlan(parsePlan(plan(entry('a', ['a']), entry('b', ['c', 'ghost']), entry('c', ['b'])))), [
      'a: depends on itself',
      'b: depends on ghost, which is not in the plan',
      'dependency cycle: b -> c -> b',
    ]);
    assert.deepEqual(validatePlan(parsePlan(plan(entry('a'), entry('b', ['a'])).replace('**Depends:**', '**Depend:**'))), [
      '15:3 unknown field "Depend". Did you mean "Depends"? (unknown-field)',
    ]);
  });

  it('is not written yet only without features and with nothing wrong but sections to fill in', () => {
    const template = '# Plan\n\n## Intent\n\n<!-- the human\'s words -->\n\n## Features\n\n<!-- one ### entry per feature -->\n';
    assert.equal(isUnwritten(parsePlan(template)), true);
    assert.equal(isUnwritten(parsePlan(plan(entry('a')).replace('Scope of a.', ''))), false, 'a feature');
    assert.equal(isUnwritten(parsePlan('# Plan\n\n## Intent\n\nAn app.\n\n## Features\n')), true, 'no features yet');
    assert.equal(isUnwritten(parsePlan('# Plan\n\n## Intent\n\nAn app.\n\n## core: Core\n- Depends on: —\n')), false, 'the old format is an error, not an empty plan');
  });
});

describe('spec', () => {
  const SPEC = [
    '# Find', // 1
    '',
    '## Goal',
    '',
    'Uses `color.text.primary` and `npm test`.', // 5
    '',
    '<!-- `color.hidden` -->',
    '',
    '```',
    'color.fenced', // 10
    '```',
    '',
    '## Scope',
    '',
    '- **In:** `spacing.md`', // 15
    '- **Out:** spacing.lg and `see color.x`',
  ].join('\n');

  it('takes the ACs as fw uses them, and an AC that did not read as far as it read', () => {
    const spec = parseSpec('# T\n\n## Acceptance criteria\n\n### `AC-01` Finds it\n\n- **Type:** `unit`\n- **Tests:** `t/a.js`\n- **Run:** `node t/a.js`\n\n**Given** a\n\n**When** b\n\n**Then** c\n\n### `AC-02` Typo\n\n- **Type:** `unti`\n\n**Given** a\n\n**When** b\n\n**Then** c\n');
    assert.equal(spec.title, 'T');
    assert.deepEqual(spec.acs, [
      { id: 'AC-01', title: 'Finds it', type: 'unit', tests: ['t/a.js'], run: 'node t/a.js' },
      { id: 'AC-02', title: 'Typo', type: '', tests: [], run: null },
    ]);
    assert.ok(spec.errors.some((e) => e.code === 'invalid-choice' && e.line === 19));
  });

  it('finds the dotted names in inline code, not in comments or code blocks', () => {
    assert.deepEqual(parseSpec(SPEC).tokenRefs, [
      { name: 'color.text.primary', line: 5, column: 6 },
      { name: 'spacing.md', line: 15, column: 11 },
    ]);
  });

  it('within an AC: Given, When and Then each once at least; Tests and a Run naming them unless manual', () => {
    const steps = [['Given', 'a'], ['When', 'b'], ['Then', 'c']];
    assert.deepEqual(acProblems({ Type: 'unit', Tests: ['t/a.js', 't/b.js'], Run: 'node --test t/a.js t/b.js', body: steps }), []);
    assert.deepEqual(acProblems({ Type: 'unit', Tests: ['t/a.js', 't/b.js'], Run: 'node --test t/a.js', body: [['Given', 'a'], ['And', 'x'], ['Then', 'c']] }), [
      'missing a **When** step',
      '**Run:** must name its test file `t/b.js`',
    ]);
    assert.deepEqual(acProblems({ Type: 'e2e', body: steps }), [
      'a test fw runs needs **Tests:** with its test file(s) (or Type `manual`)',
      "a test fw runs needs **Run:** with the command that runs only this AC's tests",
    ]);
    assert.deepEqual(acProblems({ Type: 'manual', body: [['When', 'b']] }), ['missing a **Given** step', 'missing a **Then** step']);
  });
});

describe('evaluator verdicts', () => {
  it('reads { verdicts } and keeps the reason', () => {
    const v = parseVerdicts(JSON.stringify({ verdicts: [{ ac: 'AC-01', verdict: 'pass', reason: ' ok ' }] }));
    assert.deepEqual(v.get('AC-01'), { verdict: 'pass', reason: 'ok' });
  });

  it('rejects other shapes, unknown verdicts and missing reasons', () => {
    assert.throws(() => parseVerdicts('not json'), /not JSON/);
    assert.throws(() => parseVerdicts('{"result":"x"}'), /expected/);
    assert.throws(() => parseVerdicts(JSON.stringify({ verdicts: [{ ac: 'AC-01', verdict: 'maybe', reason: 'x' }] })), /unknown verdict/);
    assert.throws(() => parseVerdicts(JSON.stringify({ verdicts: [{ ac: 'AC-01', verdict: 'pass' }] })), /needs a reason/);
  });
});

describe('progress entries', () => {
  it('finds the earlier lines an edit removed, changed or moved, and ignores added lines and blank space', () => {
    assert.deepEqual(lostLines('a\nb\nc\n', 'x\na\ny\nb\nc\nz\n'), []);
    assert.deepEqual(lostLines('a\nb\nc\n', 'a\nB\nc\n'), ['b']);
    assert.deepEqual(lostLines('a\nb\n', 'b\na\n'), ['b'], 'moving an entry is rewriting it');
    assert.deepEqual(lostLines('a  \n\n\nb\n', 'a\nb\n'), []);
    assert.deepEqual(lostLines('a\nb\n', null), ['a', 'b']);
    assert.deepEqual(lostLines(null, 'a\n'), []);
  });
});
