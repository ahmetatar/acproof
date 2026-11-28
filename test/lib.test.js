import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseVerdicts } from '../src/lib/evaluator.js';
import { field, parseFrontmatter } from '../src/lib/markdown.js';
import { buildOrder, parsePlan, validatePlan } from '../src/lib/plan.js';
import { parseSpec } from '../src/lib/spec.js';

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

describe('evaluator output', () => {
  const verdicts = { verdicts: [{ ac: 'AC-01', verdict: 'pass', reason: 'ok' }] };

  it('reads structured_output, a fenced result and a bare object', () => {
    for (const out of [
      { type: 'result', structured_output: verdicts },
      { type: 'result', result: `Done.\n\`\`\`json\n${JSON.stringify(verdicts)}\n\`\`\`` },
      verdicts,
    ]) {
      assert.equal(parseVerdicts(JSON.stringify(out)).get('AC-01').verdict, 'pass');
    }
  });

  it('rejects errors and unknown verdicts', () => {
    assert.throws(() => parseVerdicts(JSON.stringify({ is_error: true, result: 'boom' })), /boom/);
    assert.throws(() => parseVerdicts(JSON.stringify({ verdicts: [{ ac: 'AC-01', verdict: 'maybe' }] })), /unknown verdict/);
    assert.throws(() => parseVerdicts('not json'), /not JSON/);
  });
});
