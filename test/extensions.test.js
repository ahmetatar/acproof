import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { checkExtension } from '../src/lib/extensions.js';
import { FIXTURES, approvedFeature, hookInput, installExtensions, makeRepo, stopInput, verifyAndPass } from './helpers.js';

const CONFIG = '.acproof/config.json';
const ACPROOF_ROOT = new URL('..', import.meta.url).pathname;

/** A copy of a fixture extension in a folder of its own, changed: { version, api }. */
function variant(name, { version = '1.0.0', api = 1 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), `acproof-ext-${name}-`));
  cpSync(join(FIXTURES, `acproof-${name}`), dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: `@acproof/${name}`, version, type: 'module' }));
  const code = join(dir, 'extension.js');
  writeFileSync(code, readFileSync(code, 'utf8').replace('export const api = 1;', `export const api = ${api};`));
  return dir;
}

describe('an extension object', () => {
  it('is refused unless it follows the API', () => {
    const ok = { name: 'x', summary: 's' };
    assert.equal(checkExtension('x', ok).name, 'x');
    assert.throws(() => checkExtension('x', null), /does not return an extension object/);
    assert.throws(() => checkExtension('y', ok), /its name is "x", not its package's name @acproof\/y/);
    assert.throws(() => checkExtension('x', { ...ok, gates: [] }), /gates is not a function/);
    assert.throws(() => checkExtension('x', { ...ok, requires: 'ui' }), /requires is not a list/);
    assert.throws(() => checkExtension('x', { ...ok, humanCommands: ['x approve'] }), /human command "x approve" is not one of its commands/);
  });
});

describe('a project and its extensions', () => {
  let repo;
  const extra = [];
  beforeEach(() => {
    repo = makeRepo();
  });
  afterEach(() => {
    repo.cleanup();
    for (const d of extra.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  const setConfig = (change) => repo.write(CONFIG, `${JSON.stringify(change(JSON.parse(repo.read(CONFIG))), null, 2)}\n`);
  const own = (dir) => {
    extra.push(dir);
    return dir;
  };

  it('a library uses none: the core alone, and nothing for the agents to add', () => {
    assert.deepEqual(JSON.parse(repo.read(CONFIG)).extensions, undefined);
    assert.match(repo.acproof(['ext', 'list']).out, /^No extension is installed\. Install one in Claude Code: \/plugin install acproof-<name>@acproof/);
    assert.equal(repo.acproof(['ext', 'packages']).out, '');
    assert.equal(repo.acproof(['notes', 'evaluator']).out, 'No extension this project uses adds to evaluator.\n');
    assert.doesNotMatch(repo.acproof(['help']).out, /This project's extensions/);
    assert.doesNotMatch(repo.read('docs/features/REFERENCES.md'), /## Drive|simulator|screen/i);
    assert.match(repo.acproof(['status']).out, /^No features yet\./);
  });

  it('an installed extension is turned on with its version, and brings its commands, notes and setup', () => {
    installExtensions(repo, { alpha: null, beta: null });
    assert.match(repo.acproof(['ext', 'list']).out, /^alpha +1\.0\.0 +off +the alpha test extension\nbeta +1\.0\.0 +off +the beta test extension \(needs alpha\)/m);
    const early = repo.acproof(['beta', 'x']);
    assert.equal(early.code, 1);
    assert.match(early.err, /^acproof beta: acproof beta comes with the beta extension, which this project does not use: acproof ext add beta/);
    assert.match(repo.acproof(['ext', 'add', 'beta']).err, /the beta extension needs alpha: acproof ext add alpha first/);
    assert.match(repo.acproof(['ext', 'add', 'gamma']).err, /the gamma extension is not installed here\. In Claude Code: \/plugin install acproof-gamma@acproof/);

    const a = repo.acproof(['ext', 'add', 'alpha']);
    assert.equal(a.code, 0, a.err);
    assert.match(a.out, /^Turned on the alpha extension 1\.0\.0 in \.acproof\/config\.json\.\n {2}- alpha set up\n\nIts slash commands and skills come with its plugin, acproof-alpha\./);
    assert.equal(repo.acproof(['ext', 'add', 'beta']).code, 0);
    assert.deepEqual(JSON.parse(repo.read(CONFIG)).extensions, { alpha: { version: '1.0.0' }, beta: { version: '1.0.0' } });
    assert.equal(repo.acproof(['beta', 'x']).out, 'beta x\n');
    assert.match(repo.acproof(['help']).out, /This project's extensions:\n {2}beta +The beta command/);
    assert.match(repo.acproof(['ext', 'list']).out, /^alpha +1\.0\.0 +on /m);
    assert.equal(repo.acproof(['ext', 'packages']).out, '@acproof/alpha@1.0.0\n@acproof/beta@1.0.0\n');
    assert.equal(repo.acproof(['notes', 'evaluator']).out, '## The alpha extension\n\nAlpha: check the alpha thing.\n');
    assert.equal(repo.acproof(['notes', 'Evaluator']).code, 64);
    const r = repo.acproof(['ext', 'remove', 'alpha']);
    assert.equal(r.code, 1);
    assert.match(r.err, /beta needs the alpha extension: remove it first/);
  });

  it('fails closed where an extension the project uses is not installed, in another version, or does not load', () => {
    installExtensions(repo, { alpha: null });
    repo.acproof(['ext', 'add', 'alpha']);
    approvedFeature(repo);
    setConfig((c) => ({ ...c, extensions: { ...c.extensions, charts: { version: '1.2.0' } } }));
    for (const args of [['status', 'search'], ['status'], ['verify', 'search'], ['gates'], ['check', '--without-base'], ['approve', 'search'], ['lint'], ['notes', 'spec']]) {
      const r = repo.acproof(args);
      assert.equal(r.code, 1, `acproof ${args.join(' ')}: ${r.out}`);
      assert.match(r.err, /this project uses the charts extension 1\.2\.0 \(\.acproof\/config\.json\), and it is not installed here\. Install it: in Claude Code, \/plugin install acproof-charts@acproof \(at 1\.2\.0\); elsewhere \(CI\), npm install -g @acproof\/charts@1\.2\.0\./, args.join(' '));
    }
    assert.match(repo.acproof(['ext', 'list']).out, /^charts +— +uses 1\.2\.0 +not installed here/m);
    assert.equal(repo.acproof(['ext', 'packages']).out, '@acproof/alpha@1.0.0\n@acproof/charts@1.2.0\n', 'what CI installs, read from config.json alone');
    const pre = repo.acproof(['hook'], { input: hookInput(repo, 'Edit', { file_path: `${repo.dir}/src/a.js` }, { hook_event_name: 'PreToolUse' }) });
    assert.equal(pre.code, 2);
    assert.match(pre.err, /^BLOCKED by acproof: the workflow cannot load here, so nothing it guards can be checked: .*charts/);
    assert.equal(repo.acproof(['hook'], { input: hookInput(repo, 'Bash', { command: 'ls' }) }).code, 2, 'a tool call without an event name is a PreToolUse');
    assert.equal(repo.acproof(['hook'], { input: stopInput(repo) }).code, 0, 'never traps a stop');

    setConfig((c) => ({ ...c, extensions: { alpha: { version: '2.0.0' } } }));
    assert.match(repo.acproof(['status']).err, /this project uses the alpha extension 2\.0\.0 .*and only 1\.0\.0 is installed here/);
    setConfig((c) => ({ ...c, extensions: { alpha: {} } }));
    assert.match(repo.acproof(['status']).err, /"extensions"\."alpha" in \.acproof\/config\.json has no "version" \(such as "1\.0\.0"\)/);
    assert.equal(repo.acproof(['ext', 'packages']).code, 1);
    setConfig((c) => ({ ...c, extensions: ['alpha'] }));
    assert.match(repo.acproof(['status']).err, /"extensions" in \.acproof\/config\.json maps each extension's name to its settings, such as \{ "ui": \{ "version": "1\.0\.0" \} \}; it is \["alpha"\]/);

    installExtensions(repo, { alpha: own(variant('alpha', { api: 2 })) });
    setConfig((c) => ({ ...c, extensions: { alpha: { version: '1.0.0' } } }));
    assert.match(repo.acproof(['status']).err, /the alpha extension 1\.0\.0 this project uses does not load \(.*\): it is written for extension API 2; this acproof has API 1/);
    assert.match(repo.acproof(['ext', 'list']).out, /^alpha +1\.0\.0 +on +does not load: it is written for extension API 2/m);
  });

  it('fails closed on a config.json that is not JSON: the hook blocks tool calls', () => {
    repo.write(CONFIG, '{ nope');
    const pre = repo.acproof(['hook'], { input: hookInput(repo, 'Bash', { command: 'ls' }, { hook_event_name: 'PreToolUse' }) });
    assert.equal(pre.code, 2);
    assert.match(pre.err, /config\.json is not valid JSON/);
  });

  it('acproof approve records the extensions; one turned off afterwards breaks the lock, one added does not', () => {
    installExtensions(repo, { alpha: null });
    approvedFeature(repo);
    assert.deepEqual(JSON.parse(repo.read('docs/features/search/lock.json')).extensions, []);
    setConfig((c) => ({ ...c, extensions: { alpha: { version: '1.0.0' } } }));
    assert.doesNotMatch(repo.acproof(['status', 'search']).out, /LOCK-BROKEN/);

    const lock = JSON.parse(repo.read('docs/features/search/lock.json'));
    repo.write('docs/features/search/lock.json', JSON.stringify({ ...lock, extensions: ['alpha'] }));
    setConfig((c) => ({ ...c, extensions: {} }));
    const s = repo.acproof(['status', 'search']);
    assert.match(s.out, /LOCK-BROKEN[\s\S]*the alpha extension was on at approval and is off in \.acproof\/config\.json now: turn it back on \(acproof ext add alpha\)/);

    const { extensions, ...old } = lock;
    repo.write('docs/features/search/lock.json', JSON.stringify(old));
    assert.match(repo.acproof(['status', 'search']).out, /lock\.json records no extensions \("extensions"\): it is not one acproof approve wrote/);
  });

  it('acproof ext add and remove change config.json as acproof until it is locked; then the human does, and add sets up', () => {
    installExtensions(repo, { alpha: null });
    assert.equal(repo.acproof(['ext', 'add', 'Alpha']).code, 64);
    assert.equal(repo.acproof(['ext', 'add', 'alpha']).code, 0);
    assert.match(repo.acproof(['ext', 'add', 'alpha']).out, /^The alpha extension 1\.0\.0 is already on\.\n {2}- alpha set up/);
    assert.equal(repo.acproof(['ext', 'remove', 'alpha']).code, 0);
    assert.deepEqual(JSON.parse(repo.read(CONFIG)).extensions, {});
    assert.equal(repo.acproof(['ext', 'remove', 'alpha']).code, 1);

    repo.acproof(['ext', 'add', 'alpha']);
    installExtensions(repo, { alpha: own(variant('alpha', { version: '1.1.0' })) });
    const m = repo.acproof(['ext', 'add', 'alpha']);
    assert.equal(m.code, 0, m.err);
    assert.match(m.out, /^Moved the alpha extension from 1\.0\.0 to 1\.1\.0 in \.acproof\/config\.json\./);
    repo.acproof(['ext', 'remove', 'alpha']);
    repo.commit('extensions');

    approvedFeature(repo);
    const config = repo.read(CONFIG);
    const a = repo.acproof(['ext', 'add', 'alpha']);
    assert.equal(a.code, 2);
    assert.match(a.err, /config\.json is locked \(a feature or an extension is approved\): only the human turns an extension on, by setting "alpha": \{ "version": "1\.1\.0" \} in "extensions" in it; then acproof ext add alpha sets it up/);
    assert.equal(repo.read(CONFIG), config);
    setConfig((c) => ({ ...c, extensions: { alpha: { version: '1.1.0' } } }));
    const b = repo.acproof(['ext', 'add', 'alpha']);
    assert.equal(b.code, 0, b.err);
    assert.match(b.out, /already on\.\n {2}- alpha set up/, 'the setup runs');
    const r = repo.acproof(['ext', 'remove', 'alpha']);
    assert.equal(r.code, 2);
    assert.match(r.err, /config\.json is locked \(a feature or an extension is approved\): only the human turns an extension off/);
  });

  it('the hook blocks an installed extension\'s human commands, on or not, and protects its code and where it is installed', () => {
    const hook = (tool, input) => repo.acproof(['hook'], { input: hookInput(repo, tool, input, { hook_event_name: 'PreToolUse' }) });
    assert.equal(hook('Bash', { command: 'acproof beta  approve' }).code, 0, 'not installed: no such command');
    installExtensions(repo, { alpha: null, beta: null });
    const b = hook('Bash', { command: 'acproof beta  approve' });
    assert.equal(b.code, 2);
    assert.match(b.err, /acproof beta approve is for the human\. Stop and ask them to type \/acproof-beta:beta-approve in this session/);
    assert.match(hook('Bash', { command: "claude -p '/beta-approve'" }).err, /acproof beta approve is for the human.*\/acproof-beta:beta-approve/);
    assert.equal(hook('Bash', { command: 'acproof beta x' }).code, 0);

    const code = join(FIXTURES, 'acproof-beta/extension.js');
    const e = hook('Edit', { file_path: code, old_string: 'a', new_string: 'b' });
    assert.equal(e.code, 2);
    assert.match(e.err, /is part of the acproof plugin: the agent does not change it/);
    const installed = join(repo.claudeConfig, 'plugins/installed_plugins.json');
    assert.equal(hook('Write', { file_path: installed, content: '{}' }).code, 2);
  });

  it('the Stop hook asks an extension once the core lets the agent stop, with the feature and whether it is done', () => {
    installExtensions(repo, { alpha: null });
    repo.acproof(['ext', 'add', 'alpha']);
    repo.commit('alpha');
    approvedFeature(repo);
    assert.equal(repo.acproof(['start', 'search', '--build']).code, 0);
    const stop = () => repo.acproof(['hook'], { input: stopInput(repo) });
    writeFileSync(join(repo.dir, '.git/alpha-hold'), '');
    assert.match(stop().err, /NOT FINISHED: search is approved/, 'the core first');
    repo.write('feature.txt', 'on\n');
    repo.commit('build');
    assert.equal(verifyAndPass(repo).code, 0);
    repo.commit('report');
    const held = stop();
    assert.equal(held.code, 2);
    assert.equal(held.err.trim(), 'ALPHA HOLDS search (session s1, done true)');
    rmSync(join(repo.dir, '.git/alpha-hold'));
    assert.equal(stop().code, 0);
  });

  it('an npm install of acproof finds the extensions installed next to it (CI), never next to a checkout', () => {
    const prefix = own(mkdtempSync(join(tmpdir(), 'acproof-npm-')));
    const acproof = join(prefix, 'node_modules/acproof');
    for (const part of ['bin', 'src', 'templates', 'vendor', 'package.json']) cpSync(join(ACPROOF_ROOT, part), join(acproof, part), { recursive: true });
    cpSync(join(FIXTURES, 'acproof-alpha'), join(prefix, 'node_modules/@acproof/alpha'), { recursive: true });
    cpSync(join(FIXTURES, 'acproof-alpha'), join(prefix, 'node_modules/acproof-alpha'), { recursive: true });
    cpSync(join(FIXTURES, 'acproof-alpha'), join(prefix, 'node_modules/@other/alpha'), { recursive: true });
    const run = (args) => spawnSync(process.execPath, [join(acproof, 'bin/acproof.js'), ...args], {
      cwd: repo.dir, encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: repo.claudeConfig },
    });
    const list = run(['ext', 'list']).stdout;
    assert.match(list, /^alpha +1\.0\.0 +off /m);
    assert.equal(list.match(/^alpha /gm).length, 1, 'only @acproof/alpha: not acproof-alpha, not @other/alpha');
    assert.equal(run(['ext', 'add', 'alpha']).status, 0);
    assert.match(run(['ext', 'add', 'alpha']).stdout, /come with its Claude Code plugin: \/plugin install acproof-alpha@acproof/);
    assert.match(repo.acproof(['status']).err, /alpha extension 1\.0\.0 .*it is not installed here/, 'acproof from its checkout does not see them');
  });
});
