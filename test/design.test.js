import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { TARGETS, defaultForbidden, globRegex, parseDesign } from '../src/lib/design.js';
import { contrastRatio, loadTokens } from '../src/lib/tokens.js';
import { addFeature, bashThroughHook, hookInput, makeRepo } from './helpers.js';

describe('tokens', () => {
  const load = (obj) => loadTokens(JSON.stringify(obj));

  it('resolves aliases, inherited types and light/dark colors', () => {
    const { tokens, errors } = load({
      color: {
        $type: 'color',
        gray: { 900: { $value: '#111111' }, 50: { $value: '#FAFAFA' } },
        text: { $value: { light: '{color.gray.900}', dark: '{color.gray.50}' } },
      },
      typography: { body: { $type: 'typography', $value: { fontFamily: 'system', fontSize: '17px', fontWeight: 'bold', lineHeight: 1.4 } } },
    });
    assert.deepEqual(errors, []);
    const text = tokens.find((t) => t.path === 'color.text');
    assert.deepEqual(text.value, { light: '#111111ff', dark: '#fafafaff' });
    const body = tokens.find((t) => t.path === 'typography.body').value.light;
    assert.equal(body.fontSize, 17);
    assert.equal(body.fontWeight, 700);
    assert.equal(body.textStyle, 'body');
  });

  it('reports cycles, unknown aliases, type mismatches and bad values by token path', () => {
    const { errors } = load({
      color: {
        $type: 'color',
        a: { $value: '{color.b}' },
        b: { $value: '{color.a}' },
        c: { $value: '{color.nope}' },
        d: { $value: '{spacing.md}' },
        e: { $value: 'red' },
        f: { $value: { light: '#000000' } },
      },
      spacing: { $type: 'dimension', md: { $value: '1rem' } },
      typography: { $type: 'typography', body: { $value: { fontFamily: 'system', fontSize: 17, fontWeight: 400, lineHeight: 22 } } },
    });
    const has = (re) => assert.ok(errors.some((e) => re.test(e)), `${re} in ${errors.join(' | ')}`);
    has(/^color\.a: alias cycle: color\.a → color\.b → color\.a/);
    has(/^color\.c: alias \{color\.nope\} names no token/);
    has(/^color\.d: alias \{spacing\.md\} is a dimension, expected a color/);
    has(/^color\.e: color must be #rrggbb/);
    has(/^color\.f: a color by mode needs exactly "light" and "dark"/);
    has(/^spacing\.md: dimension must be a number of points/);
    has(/^typography\.body: lineHeight is a multiple of fontSize/);
  });

  it('computes WCAG contrast, compositing translucent colors', () => {
    assert.equal(contrastRatio('#000000ff', '#ffffffff').toFixed(2), '21.00');
    assert.equal(contrastRatio('#767676ff', '#ffffffff').toFixed(2), '4.54');
    assert.equal(contrastRatio('#00000000', '#ffffffff').toFixed(2), '1.00', 'a transparent text color is invisible');
  });
});

describe('DESIGN.md', () => {
  /** A DESIGN.md with these sections' content. */
  const design = ({ outputs = '- **swiftui:** `App/DS/`', contrast = '| `color.a` | `color.b` | `3` |', forbidden = '| `**/*.swift` | `UIColor\\(\\|Color\\.red` | use DS |', allowed = '| `Vendor/**` | third party |', intent = 'Calm.' } = {}) =>
    `# Design system\n\n## Intent\n\n${intent}\n\n## Outputs\n\n${outputs}\n\n## Contrast\n\n| Text | Surface | Min |\n| --- | --- | --- |\n${contrast}\n\n## Forbidden\n\n| Files | Pattern | Why |\n| --- | --- | --- |\n${forbidden}\n\n## Allowed\n\n| Files | Why |\n| --- | --- |\n${allowed}\n`;

  it('reads outputs, contrast pairs, forbidden patterns (a \\| is a |) and allowed paths', () => {
    const doc = parseDesign(design());
    assert.deepEqual(doc.errors, []);
    assert.equal(doc.intent, 'Calm.');
    assert.deepEqual(doc.outputs, [{ target: 'swiftui', dir: 'App/DS' }]);
    assert.deepEqual(doc.contrast, [{ fg: 'color.a', bg: 'color.b', min: 3 }]);
    assert.deepEqual(doc.forbidden.map((f) => [f.glob, f.source, f.why]), [['**/*.swift', 'UIColor\\(|Color\\.red', 'use DS']]);
    assert.ok(doc.forbidden[0].pattern.test('let c = UIColor(red: 1)') && doc.forbidden[0].pattern.test('Color.red'));
    assert.ok(doc.forbidden[0].files.test('App/a.swift'));
    assert.ok(doc.allowed[0].files.test('Vendor/x/y.swift'));
    assert.deepEqual(parseDesign(design({ allowed: '' })).allowed, [], 'no rows: nothing allowed');
  });

  it('flags an unfilled Intent, an unknown target, a bad regex or glob, a missing reason, and empty lists', () => {
    const errors = (o) => parseDesign(design(o)).errors;
    assert.deepEqual(errors({ intent: '<!-- fill in -->' }), ['3:1 the section "Intent" is empty (empty-value)']);
    assert.deepEqual(errors({ outputs: '- **android:** `app`' }), ['9:3 unknown field "android" (unknown-field)']);
    assert.deepEqual(errors({ forbidden: '| `*.swift` | `(` | x |' }), ['Forbidden: `*.swift` `(`: Invalid regular expression: /(/: Unterminated group']);
    assert.deepEqual(errors({ allowed: '| `Vendor/{a` | x |' }), ['Allowed: glob Vendor/{a: { without }']);
    assert.deepEqual(errors({ allowed: '| `Vendor/**` |  |' }), ['27:15 the "Why" cell is empty (empty-value)']);
    assert.deepEqual(errors({ outputs: '<!-- none yet -->', contrast: '', forbidden: '' }), [
      'Outputs: name at least one target (swiftui, css)',
      'Contrast: list at least every text color on the surfaces it is used on (4.5 for body text, 3 for large text and icons)',
      'Forbidden: list the raw values the code must not use (fw design init writes the defaults per target)',
    ]);
  });

  it('writes the default Forbidden rows so that they read back exactly', () => {
    const rows = defaultForbidden(['swiftui', 'css']);
    const doc = parseDesign(design({ forbidden: rows.join('\n') }));
    assert.deepEqual(doc.errors, []);
    assert.deepEqual(doc.forbidden.map((f) => [f.glob, f.source, f.why]), [...TARGETS.swiftui.forbidden, ...TARGETS.css.forbidden]);
  });

  it('matches globs with **, * and {a,b}', () => {
    const re = globRegex('**/*.{css,scss}');
    assert.ok(re.test('a.css') && re.test('web/src/a.scss'));
    assert.ok(!re.test('a.cssx') && !re.test('a.js'));
    assert.ok(globRegex('src/*.js').test('src/a.js') && !globRegex('src/*.js').test('src/x/a.js'));
  });
});

describe('fw design', () => {
  let repo;
  beforeEach(() => {
    repo = makeRepo();
  });
  afterEach(() => repo.cleanup());

  const fillIntent = () => repo.write('docs/design/DESIGN.md', repo.read('docs/design/DESIGN.md').replace(/<!-- What the product[\s\S]*?words\. -->/, 'Calm and dense.'));
  const ready = () => {
    assert.equal(repo.fw(['design', 'init', '--targets', 'swiftui:App/DS,css:web/styles']).code, 0);
    fillIntent();
    const b = repo.fw(['design', 'build']);
    assert.equal(b.code, 0, b.out + b.err);
  };
  const approved = () => {
    ready();
    const a = repo.fw(['design', 'approve']);
    assert.equal(a.code, 0, a.out + a.err);
    repo.commit('design system');
  };
  const hook = (tool, input) => repo.fw(['hook'], { input: hookInput(repo, tool, input) });

  it('init sets the folder in config.json and writes the defaults for each target', () => {
    repo.fw(['design', 'init', '--targets', 'swiftui:App/DS']);
    assert.equal(JSON.parse(repo.read('.feature-workflow/config.json')).design, 'docs/design');
    const doc = repo.read('docs/design/DESIGN.md');
    assert.match(doc, /^- \*\*swiftui:\*\* `App\/DS`$/m);
    assert.match(doc, /^\| `\*\*\/\*\.swift` \| `.*UIColor/m);
    assert.doesNotMatch(doc, /\*\*\/\*\.\{css/, 'only the chosen targets');
    assert.equal(repo.fw(['design', 'status']).code, 2);
  });

  it('build generates the code for every target and the specimen; lint is clean on the starter tokens', () => {
    ready();
    assert.match(repo.read('App/DS/DesignTokens.swift'), /public static let textPrimary: SwiftUI\.Color = DSColor\.make\(light: 0x111318FF, dark: 0xF5F6F8FF\)/);
    assert.match(repo.read('web/styles/tokens.css'), /--color-text-primary: #111318;[\s\S]*prefers-color-scheme: dark[\s\S]*--color-text-primary: #f5f6f8;/);
    assert.match(repo.read('docs/design/specimen.html'), /color\.text\.primary/);
    assert.equal(repo.fw(['design', 'lint']).code, 0);
  });

  it('lint fails a contrast pair below its minimum, in the mode where it fails', () => {
    ready();
    const tokens = JSON.parse(repo.read('docs/design/tokens.json'));
    tokens.color.text.secondary.$value.dark = '{color.palette.gray.800}';
    repo.write('docs/design/tokens.json', JSON.stringify(tokens));
    repo.fw(['design', 'build']);
    const l = repo.fw(['design', 'lint']);
    assert.equal(l.code, 1);
    assert.match(l.err, /color\.text\.secondary on color\.surface\.base is 1\.\d\d:1 in dark mode, needs 4\.5:1/);
    assert.doesNotMatch(l.err, /in light mode/);
  });

  // The starter tokens use the system font; a title made bigger, and a display style with no textStyle (body).
  const resize = () => {
    const tokens = JSON.parse(repo.read('docs/design/tokens.json'));
    tokens.typography.title.$value.fontSize = 34;
    tokens.typography.display = { $value: { fontFamily: '{font.family.base}', fontSize: 40, fontWeight: 700, lineHeight: 1.1 } };
    repo.write('docs/design/tokens.json', JSON.stringify(tokens));
  };

  it('build, lint and approve refuse a system-font size SwiftUI would not show', () => {
    ready();
    resize();
    const b = repo.fw(['design', 'build']);
    assert.equal(b.code, 1);
    assert.match(b.err, /typography\.title: SwiftUI sizes the system font by its textStyle, title \(28 pt\), not by fontSize 34, so iOS would show 28 pt where the specimen and CSS show 34\. Set textStyle to largeTitle, or use a custom font/);
    assert.match(b.err, /typography\.display: .*body \(17 pt\), not by fontSize 40.*No text style is 40 pt: set fontSize to 17, pick another textStyle, or use a custom font/);
    assert.equal(repo.fw(['design', 'lint']).code, 1);
    assert.equal(repo.fw(['design', 'approve']).code, 1);
  });

  it('takes any system-font size without a SwiftUI output', () => {
    assert.equal(repo.fw(['design', 'init', '--targets', 'css:web/styles']).code, 0);
    fillIntent();
    resize();
    const b = repo.fw(['design', 'build']);
    assert.equal(b.code, 0, b.out + b.err);
  });

  it('only warns of it in a design system approved before the check, so the gate keeps passing', async () => {
    ready();
    resize();
    repo.fw(['design', 'build']);
    // approved by an fw without the check: the lock written as fw design approve writes it
    const { loadProject } = await import('../src/lib/project.js');
    const { loadDesign, writeDesignLock } = await import('../src/lib/design.js');
    const project = loadProject(repo.dir);
    writeDesignLock(project, loadDesign(project), 'Someone');
    repo.commit('design system');
    const l = repo.fw(['design', 'lint']);
    assert.equal(l.code, 0, l.err);
    assert.match(l.err, /the approved design system has \(a human fixes it: fw design reopen\):\n {2}- typography\.title: SwiftUI sizes/);
  });

  it('lint fails generated code edited by hand, and raw values in the code, with file and line', () => {
    ready();
    repo.write('App/DS/DesignTokens.swift', `${repo.read('App/DS/DesignTokens.swift')}// tweak\n`);
    repo.write('App/Home.swift', 'VStack(spacing: DS.Spacing.md) {\n  Text("a").foregroundStyle(.red)\n  Text("b").padding(16)\n  Text("c").padding()\n}\n');
    repo.write('web/a.css', '.a { color: var(--color-text-primary); }\n.b { margin: 12px; }\n');
    const l = repo.fw(['design', 'lint']);
    assert.equal(l.code, 1);
    assert.match(l.err, /App\/DS\/DesignTokens\.swift does not match docs\/design\/tokens\.json: run fw design build/);
    assert.match(l.err, /App\/Home\.swift:2: .* a system color/);
    assert.match(l.err, /App\/Home\.swift:3: .* a raw spacing/);
    assert.match(l.err, /web\/a\.css:2: /);
    assert.doesNotMatch(l.err, /App\/Home\.swift:[14]:|web\/a\.css:1:/);
  });

  it('an Allowed path is skipped', () => {
    ready();
    repo.write('Vendor/lib.swift', 'let c = UIColor(red: 1, green: 0, blue: 0, alpha: 1)\n');
    assert.equal(repo.fw(['design', 'lint']).code, 1);
    repo.write('docs/design/DESIGN.md', repo.read('docs/design/DESIGN.md').replace(/^## Allowed[\s\S]*$/m, '## Allowed\n\n| Files | Why |\n| --- | --- |\n| `Vendor/**` | third-party code |\n'));
    assert.equal(repo.fw(['design', 'lint']).code, 0);
  });

  it('approve refuses while lint fails; once approved, build is refused and status exits 0', () => {
    repo.fw(['design', 'init', '--targets', 'swiftui:App/DS']);
    repo.fw(['design', 'build']);
    const a = repo.fw(['design', 'approve']);
    assert.equal(a.code, 1);
    assert.match(a.err, /^  - docs\/design\/DESIGN\.md:6:1 the section "Intent" is empty \(empty-value\)$/m);
    fillIntent();
    repo.fw(['design', 'build']);
    assert.equal(repo.fw(['design', 'approve']).code, 0);
    assert.deepEqual(Object.keys(JSON.parse(repo.read('docs/design/lock.json')).files), ['App/DS/DesignTokens.swift', 'docs/design/DESIGN.md', 'docs/design/specimen.html', 'docs/design/tokens.json']);
    assert.equal(repo.fw(['design', 'status']).code, 0);
    assert.equal(repo.fw(['design', 'build']).code, 2);
  });

  it('features are approved only on top of an approved design system', () => {
    ready();
    addFeature(repo, 'search');
    const a = repo.fw(['approve', 'search']);
    assert.equal(a.code, 2);
    assert.match(a.err, /design system is draft: approve it first/);
    assert.match(repo.fw(['next']).out, /Design system: draft/);
    repo.fw(['design', 'approve']);
    assert.equal(repo.fw(['approve', 'search']).code, 0);
  });

  it('a changed token breaks the lock of the feature being built, and reopen lets it change', () => {
    approved();
    addFeature(repo, 'search');
    repo.fw(['approve', 'search']);
    repo.write('docs/design/tokens.json', repo.read('docs/design/tokens.json').replace('#2457D6', '#2457D7'));
    const s = repo.fw(['status', 'search']);
    assert.equal(s.code, 1);
    assert.match(s.out, /LOCK-BROKEN[\s\S]*design system: docs\/design\/tokens\.json changed after approval/);
    assert.equal(repo.fw(['design', 'status']).code, 1);

    assert.equal(repo.fw(['design', 'reopen']).code, 0);
    assert.equal(repo.fw(['design', 'build']).code, 0);
    assert.equal(repo.fw(['design', 'approve']).code, 0);
    assert.doesNotMatch(repo.fw(['status', 'search']).out, /LOCK-BROKEN/);
  });

  it('tokens prints each token resolved in light and dark mode, for a token or a group', () => {
    ready();
    let r = repo.fw(['design', 'tokens', 'color.feedback.danger']);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /^color\.feedback\.danger +color +#c62828 +#ff8a80$/m);
    assert.deepEqual(JSON.parse(repo.fw(['design', 'tokens', 'color.text.primary', '--json']).out), [
      { path: 'color.text.primary', type: 'color', light: '#111318ff', dark: '#f5f6f8ff' },
    ]);
    r = repo.fw(['design', 'tokens', 'color.feedback', '--json']);
    assert.deepEqual(JSON.parse(r.out).map((t) => t.path), ['color.feedback.danger', 'color.feedback.success']);
    assert.equal(repo.fw(['design', 'tokens', 'color.feed']).code, 1, 'a group is a whole name, not a prefix');
    repo.write('docs/design/tokens.json', '{ "color": { "x": { "y": { "$value": "{color.nope}", "$type": "color" } } } }');
    r = repo.fw(['design', 'tokens']);
    assert.equal(r.code, 1);
    assert.match(r.err, /does not load:[\s\S]*color\.x\.y: alias \{color\.nope\} names no token/);
  });

  it('lint fails a spec that names a token the design system does not have', () => {
    ready();
    addFeature(repo, 'search', {
      contracts: 'Uses `color.feedback.danger`, the `color.feedback` group, `spacing.md`, `order.status` and `tokens.json`;\nalso `color.feedback.warning` and `spacing.huge`.\n\n<!-- not `color.feedback.gone` -->\n\n```\n`spacing.none`\n```',
    });
    const r = repo.fw(['lint', 'search']);
    assert.equal(r.code, 1);
    const named = [...r.err.matchAll(/names the token `([^`]+)`/g)].map((m) => m[1]);
    assert.deepEqual(named, ['color.feedback.warning', 'spacing.huge']);
  });

  it('verify runs fw design lint as a gate', () => {
    approved();
    addFeature(repo, 'search');
    repo.fw(['approve', 'search']);
    repo.write('feature.txt', 'on\n');
    repo.write('App/Home.swift', 'Text("a").foregroundStyle(.red)\n');
    repo.commit('build');
    const v = repo.fw(['verify', 'search']);
    assert.equal(v.code, 1);
    assert.match(v.out, /gate {2}FAIL {2}fw design lint/);
    assert.match(JSON.parse(repo.read('docs/features/search/report.json')).gates.at(-1).output, /App\/Home\.swift:1/);
  });

  it('the hook protects the approved design system, its generated code and config.json, and its human commands', () => {
    ready();
    assert.equal(hook('Edit', { file_path: `${repo.dir}/docs/design/tokens.json` }).code, 0, 'a draft is the agent\'s to edit');
    assert.equal(hook('Write', { file_path: `${repo.dir}/docs/design/lock.json` }).code, 2);
    repo.fw(['design', 'approve']);
    for (const p of ['docs/design/tokens.json', 'docs/design/DESIGN.md', 'App/DS/DesignTokens.swift', 'web/styles/tokens.css', '.feature-workflow/config.json']) {
      const r = hook('Edit', { file_path: `${repo.dir}/${p}` });
      assert.equal(r.code, 2, p);
    }
    assert.match(hook('Edit', { file_path: `${repo.dir}/docs/design/tokens.json` }).err, /approved design system[\s\S]*Stop and ask/);
    const tokens = repo.read('docs/design/tokens.json');
    assert.equal(bashThroughHook(repo, 'sed -i.bak s/16/12/ docs/design/tokens.json; rm -f docs/design/tokens.json.bak').post.code, 2);
    assert.equal(repo.read('docs/design/tokens.json'), tokens);
    assert.equal(hook('Bash', { command: 'fw design approve' }).code, 2);
    assert.equal(hook('Bash', { command: 'fw design reopen' }).code, 2);
    assert.equal(hook('Bash', { command: 'fw design lint' }).code, 0);
    assert.equal(hook('Edit', { file_path: `${repo.dir}/App/Home.swift` }).code, 0);
  });

  it('check fails on a raw value or a changed design file, and lists a design re-approval after code', () => {
    approved();
    repo.git('switch', '-q', '-c', 'feature/x');
    repo.write('App/Home.swift', 'Text("a")\n');
    repo.commit('code');
    assert.equal(repo.fw(['check']).code, 0);

    repo.write('App/Home.swift', 'Text("a").padding(16)\n');
    const c = repo.fw(['check']);
    assert.equal(c.code, 1);
    assert.match(c.err, /design: App\/Home\.swift:1/);
    repo.write('App/Home.swift', 'Text("a")\n');

    repo.fw(['design', 'reopen']);
    repo.write('docs/design/tokens.json', repo.read('docs/design/tokens.json').replace('#2457D6', '#2457D7'));
    repo.fw(['design', 'build']);
    repo.fw(['design', 'approve']);
    const late = repo.fw(['check']);
    assert.equal(late.code, 0, late.err);
    assert.match(late.out, /design: docs\/design\/lock\.json changed in [0-9a-f]{12} "Reopen the design system" after code was committed/);
    assert.match(late.out, /design: docs\/design\/lock\.json changed in [0-9a-f]{12} "Approve the design system" after code was committed/);
  });

  it('check lists a design setting that differs from the base', () => {
    approved();
    repo.git('switch', '-q', '-c', 'feature/x');
    const config = JSON.parse(repo.read('.feature-workflow/config.json'));
    delete config.design;
    repo.write('.feature-workflow/config.json', JSON.stringify(config));
    repo.commit('drop design');
    assert.match(repo.fw(['check']).out, /"design" was "docs\/design" on main, is null here/);
  });
});
