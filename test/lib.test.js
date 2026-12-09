import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lostLines } from '../src/commands/hook.js';
import { parseVerdicts } from '../src/lib/approval.js';
import { buildOrder, field, parseFrontmatter, parsePlan, parseSpec, validatePlan } from '../src/lib/docs.js';

describe('markdown', () => {
  it('reads plain and bold list fields, without backticks', () => {
    assert.equal(field('- Run: `npm test`', 'Run'), 'npm test');
    assert.equal(field('- **Run:** `npm test`', 'Run'), 'npm test');
    assert.equal(field('- Other: x', 'Run'), null);
  });

  it('reads frontmatter and drops comments', () => {
    assert.deepEqual(parseFrontmatter('---\nid: a  # the id\ntitle: T\n---\nbody').data, { id: 'a', title: 'T' });
  });
});

describe('plan', () => {
  it('keeps file order among independent features', () => {
    const plan = parsePlan('## b: B\n- Depends on: —\n\n## a: A\n- Depends on: none\n\n## c: C\n- Depends on: a, b\n');
    assert.deepEqual(validatePlan(plan), []);
    assert.deepEqual(buildOrder(plan).map((f) => f.id), ['b', 'a', 'c']);
  });

  it('ignores sections that are not features', () => {
    assert.deepEqual(parsePlan('## Intent\ntext\n## Features\n').features, []);
  });
});

describe('spec', () => {
  it('ignores headings inside code fences', () => {
    const spec = parseSpec('---\nid: x\n---\n```\n## AC-09: not real\n```\n## AC-01: real\n- Type: unit\n');
    assert.deepEqual(spec.acs.map((a) => a.id), ['AC-01']);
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
