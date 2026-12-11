import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_CONFIG, Project } from '../src/lib/project.js';
import { KINDS, formatCard, schemas, tmd, tmdConfig } from '../src/lib/schemas.js';
import { makeRepo } from './helpers.js';

const VENDOR = new URL('../vendor/typed-markdown/', import.meta.url).pathname;
/** sha256 of vendor/typed-markdown/typed-markdown.mjs: typed-markdown 0.3.0's dist/project.mjs. */
const VENDORED = 'c5b43e24b6fdc365d37b2cba67892df4b4a436c8eefd432deceb10979c3bf1f1';

/** An error as `code path start-end`, lines and columns from 1. */
const brief = (e) => `${e.code} ${e.path} ${e.range.start.line}:${e.range.start.column}-${e.range.end.line}:${e.range.end.column}`;
/** A text() value. */
const t = (md, plain = md) => ({ md, plain });

const SPEC = [
  '# Look up an order', // 1
  '',
  '## Goal',
  '',
  'Show an order.', // 5
  '',
  '## Scope',
  '',
  '- **In:** GET /orders/:id',
  '- **Out:** search', // 10
  '',
  '## Contracts',
  '',
  '- `GET /orders/:id` → 200',
  '', // 15
  '## Edge cases and errors',
  '',
  '—',
  '',
  '## Stop and ask', // 20
  '',
  '—',
  '',
  '## Acceptance criteria',
  '', // 25
  '### `AC-01` A known order is returned',
  '',
  '- **Type:** `integration`',
  '- **Tests:** `tests/a.test.js`, `tests/b.test.js`',
  '- **Run:** `node --test tests/a.test.js tests/b.test.js`', // 30
  '',
  '**Given** order 1001',
  '',
  '**When** GET /orders/1001',
  '', // 35
  '**Then** 200',
  '',
  '### `AC-02` Staff can read the log',
  '',
  '- **Type:** `manual`', // 40
  '',
  '**Given** the API runs',
  '',
  '**When** an order is read',
  '', // 45
  '**Then** the log line is readable',
  '',
].join('\n');

const PLAN = [
  '# Plan', // 1
  '',
  '## Intent',
  '',
  'Orders API.', // 5
  '',
  '## Features',
  '',
  '### `orders` Look up an order',
  '', // 10
  'GET /orders/:id.',
  '',
  '### `create-order` Create an order',
  '',
  '- **Depends:** `orders`', // 15
  '',
  'POST /orders.',
  '',
].join('\n');

/** `text` with `from` replaced by `to`; `from` must occur once. */
function edit(text, from, to) {
  assert.equal(text.split(from).length, 2, `"${from}" occurs once`);
  return text.replace(from, to);
}

describe('vendored typed-markdown', () => {
  const file = join(VENDOR, 'typed-markdown.mjs');

  it('is the 0.3.0 bundle, unchanged, and its README names the same hash', () => {
    assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), VENDORED);
    assert.match(readFileSync(join(VENDOR, 'README.md'), 'utf8'), new RegExp(`\\| sha256 \\| \`${VENDORED}\` \\|`));
  });

  it('imports only Node built-ins, so the plugin runs without npm install', () => {
    const code = readFileSync(file, 'utf8').replace(/\/\*\*[\s\S]*?\*\//g, '');
    const specifiers = [...code.matchAll(/^\s*import\s[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    assert.ok(specifiers.length > 0);
    for (const s of specifiers) assert.match(s, /^node:/, s);
    assert.doesNotMatch(code, /\brequire\s*\(/);
  });

  it('ships with its licenses', () => {
    assert.match(readFileSync(join(VENDOR, 'LICENSE'), 'utf8'), /^MIT License/);
    assert.match(readFileSync(join(VENDOR, 'LICENSES.md'), 'utf8'), /micromark/);
  });

  it('is in the npm package files', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    assert.ok(pkg.files.includes('vendor'));
  });
});

describe('schemas', () => {
  it('has exactly the five kinds', () => {
    assert.deepEqual(KINDS, ['plan', 'spec', 'tasks', 'progress', 'design']);
    assert.deepEqual(Object.keys(schemas()), KINDS);
  });

  it('every example reads cleanly; every template has only errors for values still to fill in', () => {
    const toFill = new Set(['empty-value', 'missing-section', 'missing-field', 'item-count']);
    for (const kind of KINDS) {
      const s = schemas()[kind];
      assert.deepEqual(tmd.check(tmd.example(s), s), [], `${kind} example`);
      const left = tmd.check(tmd.template(s), s);
      assert.ok(left.length > 0, `${kind} template is not already complete`);
      for (const e of left) assert.ok(toFill.has(e.code), `${kind} template: ${brief(e)}`);
    }
  });

  it('spec: reads every part as a typed value', () => {
    const { value, errors } = tmd.read(SPEC, schemas().spec);
    assert.deepEqual(errors, []);
    assert.deepEqual(value, {
      title: t('Look up an order'),
      Goal: { md: 'Show an order.' },
      Scope: { In: t('GET /orders/:id'), Out: t('search') },
      Contracts: { md: '- `GET /orders/:id` → 200' },
      'Edge cases and errors': { md: '—' },
      'Stop and ask': { md: '—' },
      'Acceptance criteria': [
        {
          id: 'AC-01',
          title: t('A known order is returned'),
          Type: 'integration',
          Tests: ['tests/a.test.js', 'tests/b.test.js'],
          Run: 'node --test tests/a.test.js tests/b.test.js',
          body: [['Given', t('order 1001')], ['When', t('GET /orders/1001')], ['Then', t('200')]],
        },
        {
          id: 'AC-02',
          title: t('Staff can read the log'),
          Type: 'manual',
          body: [['Given', t('the API runs')], ['When', t('an order is read')], ['Then', t('the log line is readable')]],
        },
      ],
    });
  });

  it('spec: a misspelt label is an error with its fix, never a field read under another name (R-01)', () => {
    const errors = tmd.check(edit(SPEC, '- **Tests:**', '- **Test:**'), schemas().spec);
    assert.deepEqual(errors.map(brief), ['unknown-field Acceptance criteria[AC-01] 29:3-29:12']);
    assert.equal(errors[0].fix.replacement, '**Tests:**');
  });

  it('spec: an AC heading in a fence or a comment is not an AC (R-03)', () => {
    const text = edit(edit(SPEC, '- `GET /orders/:id` → 200\n', '- `GET /orders/:id` → 200\n\n```\n### `AC-09` fake\n```\n'),
      '### `AC-02`', '<!-- ### `AC-08` hidden -->\n\n### `AC-02`');
    const { value, errors } = tmd.read(text, schemas().spec);
    assert.deepEqual(errors, []);
    assert.deepEqual(value['Acceptance criteria'].map((a) => a.id), ['AC-01', 'AC-02']);
  });

  it('spec: an unknown AC type, an id without backticks and no ACs at all are errors', () => {
    assert.deepEqual(tmd.check(edit(SPEC, '`integration`', '`smoke`'), schemas().spec).map((e) => e.code), ['invalid-choice']);
    assert.deepEqual(tmd.check(edit(SPEC, '### `AC-02`', '### AC-02:'), schemas().spec).map((e) => e.code), ['heading-token']);
    const none = SPEC.slice(0, SPEC.indexOf('### `AC-01`'));
    assert.deepEqual(tmd.check(none, schemas().spec).map((e) => e.code), ['item-count']);
  });

  it('plan: reads features, their dependencies and their scope', () => {
    const { value, errors } = tmd.read(PLAN, schemas().plan);
    assert.deepEqual(errors, []);
    assert.deepEqual(value, {
      title: t('Plan'),
      Intent: { md: 'Orders API.' },
      Features: [
        { id: 'orders', title: t('Look up an order'), body: { md: 'GET /orders/:id.' } },
        { id: 'create-order', title: t('Create an order'), Depends: ['orders'], body: { md: 'POST /orders.' } },
      ],
    });
  });

  it('plan: a misspelt Depends is an error, not dropped (R-04); a bad or repeated id is an error', () => {
    const errors = tmd.check(edit(PLAN, '**Depends:**', '**Depend:**'), schemas().plan);
    assert.deepEqual(errors.map(brief), ['unknown-field Features[create-order] 15:3-15:14']);
    assert.equal(errors[0].fix.replacement, '**Depends:**');
    assert.deepEqual(tmd.check(edit(PLAN, '`create-order`', '`Create_Order`'), schemas().plan).map((e) => e.code), ['pattern-mismatch']);
    assert.deepEqual(tmd.check(edit(PLAN, '`create-order`', '`orders`'), schemas().plan).map((e) => e.code), ['duplicate-id']);
  });

  it('plan: a plan without features reads cleanly (fw init writes it so)', () => {
    assert.deepEqual(tmd.check('# Plan\n\n## Intent\n\nOrders API.\n\n## Features\n', schemas().plan), []);
  });

  it('progress: entries are told apart by date and time; a repeated one is an error', () => {
    const entry = (at) => `## ${at}\n\n- **Did:** a\n- **State:** \`failing\` AC-02\n- **Next:** b\n- **Blocked on:** —\n- **Shortcuts:** —\n`;
    const head = '# Progress\n\nNotes.\n\n';
    const { value, errors } = tmd.read(`${head}${entry('2026-12-11 09:00')}\n${entry('2026-12-11 14:30')}`, schemas().progress);
    assert.deepEqual(errors, []);
    assert.deepEqual(value.body[1], {
      at: t('2026-12-11 14:30'),
      Did: t('a'),
      State: { status: 'failing', note: t('AC-02') },
      Next: t('b'),
      'Blocked on': null,
      Shortcuts: null,
    });
    assert.deepEqual(tmd.check(`${head}${entry('2026-12-11 09:00')}\n${entry('2026-12-11 09:00')}`, schemas().progress).map((e) => e.code), ['duplicate-id']);
    assert.deepEqual(tmd.check(`${head}${entry('2026-12-11')}`, schemas().progress).map((e) => e.code), ['pattern-mismatch']);
    assert.deepEqual(tmd.check(head, schemas().progress), [], 'no entries yet');
  });

  it('design: a | in a Forbidden pattern is written \\| and read back as |', () => {
    const value = {
      title: 'Design system',
      Intent: 'Calm.',
      Outputs: { css: 'web/design' },
      Contrast: [{ Text: 'color.text.primary', Surface: 'color.surface.base', Min: '4.5' }],
      Forbidden: [{ Files: '**/*.css', Pattern: 'rgba?\\(|hsla?\\(', Why: 'a raw color' }],
      Allowed: [],
    };
    const text = tmd.print(schemas().design, value);
    assert.match(text, /^\| `\*\*\/\*\.css` \| `rgba\?\\\(\\\|hsla\?\\\(` \| a raw color \|$/m);
    assert.equal(tmd.read(text, schemas().design).value.Forbidden[0].Pattern, 'rgba?\\(|hsla?\\(');
  });

  it('design: a contrast minimum is a number', () => {
    const value = { title: 'Design system', Intent: 'Calm.', Outputs: { css: 'web' }, Contrast: [{ Text: 'a', Surface: 'b', Min: 'AA' }], Forbidden: [], Allowed: [] };
    assert.throws(() => tmd.print(schemas().design, value), (e) => e instanceof tmd.DocumentError && e.errors.map((x) => x.code).join() === 'pattern-mismatch');
  });

  it('design: an unknown target is an error with the nearest target as its fix', () => {
    const text = '# Design system\n\n## Intent\n\nCalm.\n\n## Outputs\n\n- **cs:** `web`\n\n## Contrast\n\n| Text | Surface | Min |\n| --- | --- | --- |\n\n## Forbidden\n\n| Files | Pattern | Why |\n| --- | --- | --- |\n\n## Allowed\n\n| Files | Why |\n| --- | --- |\n';
    const errors = tmd.check(text, schemas().design);
    assert.deepEqual(errors.map(brief), ['unknown-field Outputs 9:3-9:10']);
    assert.equal(errors[0].fix.replacement, '**css:**');
  });
});

describe('tmdConfig', () => {
  /** A project in a temporary folder with these files. */
  function project(files, config = {}) {
    const root = mkdtempSync(join(tmpdir(), 'fw-schemas-'));
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      writeFileSync(join(root, rel), text);
    }
    return { root, project: new Project(root, { ...DEFAULT_CONFIG, ...config }) };
  }

  it('maps the plan, the feature files and (with a design system) DESIGN.md to their kinds', () => {
    const { root, project: p } = project({});
    assert.deepEqual(Object.fromEntries(Object.entries(tmdConfig(p).kinds).map(([k, v]) => [k, v.match])), {
      plan: 'docs/features/PLAN.md',
      spec: 'docs/features/*/spec.md',
      tasks: 'docs/features/*/tasks.md',
      progress: 'docs/features/*/progress.md',
    });
    const withDesign = new Project(root, { ...DEFAULT_CONFIG, featuresDir: 'specs/', design: 'design/' });
    assert.deepEqual(Object.fromEntries(Object.entries(tmdConfig(withDesign).kinds).map(([k, v]) => [k, v.match])), {
      plan: 'specs/PLAN.md',
      spec: 'specs/*/spec.md',
      tasks: 'specs/*/tasks.md',
      progress: 'specs/*/progress.md',
      design: 'design/DESIGN.md',
    });
    rmSync(root, { recursive: true });
  });

  it('checks across documents: a dependency on a feature not in the plan, a task covering an AC its spec does not have', () => {
    const tasks = '# Tasks\n\nThe plan.\n\n- [ ] `T-01` Find\n  - **Covers:** `AC-01`\n- [ ] `T-02` Log\n  - **Covers:** `AC-07`\n';
    const { root, project: p } = project({
      'docs/features/PLAN.md': edit(PLAN, '- **Depends:** `orders`', '- **Depends:** `ordrs`'),
      'docs/features/orders/spec.md': SPEC,
      'docs/features/orders/tasks.md': tasks,
      'docs/features/other/tasks.md': '# Tasks\n\nThe plan.\n\n- [ ] `T-01` Find\n  - **Covers:** `AC-01`\n',
    });
    const errors = tmd.checkProject(tmdConfig(p), root);
    assert.deepEqual(errors.map((e) => `${e.file} ${brief(e)}`), [
      'docs/features/PLAN.md dangling-ref Features[create-order].Depends 15:16-15:23',
      'docs/features/orders/tasks.md dangling-ref body[T-02].Covers 8:17-8:24',
      'docs/features/other/tasks.md dangling-ref body[T-01].Covers 6:17-6:24',
    ]);
    assert.equal(errors[0].fix.replacement, '`orders`');
    rmSync(root, { recursive: true });
  });
});

describe('fw card', () => {
  it('prints the card of each kind', () => {
    const repo = makeRepo({ setup: false });
    try {
      for (const kind of KINDS) {
        const r = repo.fw(['card', kind]);
        assert.equal(r.code, 0, r.err);
        assert.equal(r.out, `${formatCard(kind).trimEnd()}\n`);
        assert.ok(r.out.startsWith(`# Format: ${kind}\n`));
      }
    } finally {
      repo.cleanup();
    }
  });

  it('needs exactly one known kind', () => {
    const repo = makeRepo({ setup: false });
    try {
      assert.deepEqual(repo.fw(['card']), { code: 64, out: '', err: 'fw card: a kind is needed. Usage: fw card <plan|spec|tasks|progress|design>\n' });
      assert.deepEqual(repo.fw(['card', 'spec', 'plan']), { code: 64, out: '', err: 'fw card: one kind at a time. Usage: fw card <plan|spec|tasks|progress|design>\n' });
      assert.deepEqual(repo.fw(['card', 'specs']), { code: 64, out: '', err: 'fw card: unknown kind "specs". Usage: fw card <plan|spec|tasks|progress|design>\n' });
    } finally {
      repo.cleanup();
    }
  });
});
