import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lostLines } from '../src/commands/hook.js';
import { parseVerdicts } from '../src/lib/approval.js';
import { buildOrder, isUnwritten, lintSpec, parsePlan, parseSpec, runTargetOf, validatePlan } from '../src/lib/docs.js';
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
  it('takes the ACs as acproof uses them, and an AC that did not read as far as it read', () => {
    const spec = parseSpec('# T\n\n## Acceptance criteria\n\n### `AC-01` Finds it\n\n- **Type:** `unit`\n- **Tests:** `t/a.js`\n- **Run:** `node t/a.js`\n\n**Given** a\n\n**When** b\n\n**Then** c\n\n### `AC-02` Typo\n\n- **Type:** `unti`\n\n**Given** a\n\n**When** b\n\n**Then** c\n');
    assert.equal(spec.title, 'T');
    assert.deepEqual(spec.acs, [
      { id: 'AC-01', title: 'Finds it', type: 'unit', tests: ['t/a.js'], run: 'node t/a.js' },
      { id: 'AC-02', title: 'Typo', type: '', tests: [], run: null },
    ]);
    assert.ok(spec.errors.some((e) => e.code === 'invalid-choice' && e.line === 19));
  });

  it('within an AC: Given, When and Then each once at least; Tests and a Run unless manual', () => {
    const steps = [['Given', 'a'], ['When', 'b'], ['Then', 'c']];
    assert.deepEqual(acProblems({ Type: 'unit', Tests: ['t/a.js', 't/b.js'], Run: 'node --test t/a.js t/b.js', body: steps }), []);
    assert.deepEqual(acProblems({ Type: 'unit', Tests: ['t/a.js', 't/b.js'], Run: 'node --test t/a.js', body: [['Given', 'a'], ['And', 'x'], ['Then', 'c']] }), [
      'missing a **When** step',
    ]);
    assert.deepEqual(acProblems({ Type: 'e2e', body: steps }), [
      'a test acproof runs needs **Tests:** with its test file(s) (or Type `manual`)',
      "a test acproof runs needs **Run:** with the command that runs only this AC's tests",
    ]);
    const rule = { Type: 'unit', Tests: ['t/a.js'], Run: 'node t/a.js', body: steps };
    assert.deepEqual(acProblems({ ...rule, Inputs: '1 to 9', Examples: '1 gives 2' }), []);
    assert.deepEqual(acProblems({ ...rule, Inputs: '1 to 9' }), ['an AC with **Inputs:** is a rule over many inputs: give **Examples:** too, two or three with their results']);
    assert.deepEqual(acProblems({ ...rule, Examples: '1 gives 2' }), ['**Examples:** go with **Inputs:**, what the test generates and its limits']);
    assert.deepEqual(acProblems({ Type: 'manual', Inputs: '1 to 9', Examples: '1 gives 2', body: steps }), ['an AC with **Inputs:** needs a test that generates them, so its Type is not `manual`']);
    assert.deepEqual(acProblems({ Type: 'manual', body: [['When', 'b']] }), ['missing a **Given** step', 'missing a **Then** step']);
  });
});

describe('runTarget', () => {
  const ac = (run, tests, type = 'integration') => ({ errors: [], acs: [{ id: 'AC-01', title: 'x', type, tests, run }] });
  const lint = (spec, runTarget = '{path}') => lintSpec(spec, { hasReferences: true, runTarget });

  it('turns a test file into what a Run must contain', () => {
    assert.equal(runTargetOf('{path}', 'acceptance/tests/orders_find.rs'), 'acceptance/tests/orders_find.rs');
    assert.equal(runTargetOf('--test {stem}', 'acceptance/tests/orders_find.rs'), '--test orders_find');
    assert.equal(runTargetOf('{name}', 'tests/a/find.test.js'), 'find.test.js');
    assert.equal(runTargetOf('{stem}', 'tests/a/find.test.js'), 'find.test');
    assert.equal(runTargetOf('{stem}', 'tests/.hidden'), '.hidden');
  });

  it('by default a Run names each test file by its path', () => {
    assert.deepEqual(lint(ac('node --test t/a.js t/b.js', ['t/a.js', 't/b.js'])), []);
    assert.deepEqual(lint(ac('node --test t/a.js', ['t/a.js', 't/b.js'])), ['AC-01: **Run:** must name its test file `t/b.js`']);
    assert.deepEqual(lint(ac('pytest tests/x/test_a.py::test_one', ['tests/x/test_a.py'])), []);
  });

  it('a Run names it the way runTarget says, and only as a whole name', () => {
    const run = 'cargo test -p acceptance --test orders_find';
    assert.deepEqual(lint(ac(run, ['acceptance/tests/orders_find.rs']), '--test {stem}'), []);
    assert.deepEqual(lint(ac(run, ['acceptance/tests/orders.rs']), '--test {stem}'), [
      'AC-01: **Run:** must name its test file `acceptance/tests/orders.rs` as runTarget in config.json says: `--test orders`',
    ]);
    assert.deepEqual(lint(ac(`${run} acceptance/tests/orders_find.rs`, ['acceptance/tests/orders_find.rs']), '--test {stem}').length, 0);
    assert.deepEqual(lint(ac('node --test t/a.jsx', ['t/a.js'])), ['AC-01: **Run:** must name its test file `t/a.js`']);
  });

  it('a manual AC, or one with no Run (the schema reports it), is not held to it', () => {
    assert.deepEqual(lint(ac(null, ['t/a.js'], 'manual')), []);
    assert.deepEqual(lint(ac(null, ['t/a.js'])), []);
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
