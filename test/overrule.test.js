import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { MANUAL_AC, PASS, approvedFeature, bashThroughHook, hookInput, makeRepo, verifyAndPass } from './helpers.js';

const FILE = '.acproof/calibration.json';

let repo;
beforeEach(() => {
  repo = makeRepo();
});
afterEach(() => repo.cleanup());

/** search, built and judged pass by the evaluator, report committed. */
const judged = (options, verdicts = PASS) => {
  approvedFeature(repo, 'search', options);
  repo.write('feature.txt', 'on\n');
  repo.commit('build');
  verifyAndPass(repo, 'search', verdicts);
  repo.commit('report');
};
const overrule = (...args) => repo.acproof(['overrule', 'search', 'AC-01', ...args]);
const notes = () => repo.acproof(['notes', 'evaluator']).out;

describe('acproof overrule', () => {
  it('records a verdict the human found wrong; every later evaluator gets it, and no verdict or state changes', () => {
    judged();
    const report = repo.read('docs/features/search/report.json');
    assert.equal(overrule('--verdict', 'fail').code, 64, '--note is required');
    assert.equal(overrule('--note', 'x').code, 64, '--verdict is required');
    assert.equal(overrule('--verdict', 'maybe', '--note', 'x').code, 64);
    const same = overrule('--verdict', 'pass', '--note', 'x');
    assert.equal(same.code, 1);
    assert.match(same.err, /already said pass/);

    const r = overrule('--verdict', 'fail', '--note', 'feature.txt says "on" but the app ignores it: run the app, not only the test');
    assert.equal(r.code, 0, r.err);
    assert.equal(repo.git('log', '-1', '--format=%s'), 'Overrule search AC-01: pass → fail');
    assert.equal(repo.git('status', '--porcelain'), '', 'committed');
    const [record] = JSON.parse(repo.read(FILE)).records;
    assert.equal(record.kind, 'overrule');
    assert.deepEqual(record.evaluator.verdict, 'pass');
    assert.equal(record.evaluator.reason, 'checked');
    assert.equal(record.human.verdict, 'fail');
    assert.equal(record.commit, JSON.parse(report).commit, 'the verified commit');
    assert.equal(repo.read('docs/features/search/report.json'), report, 'the report is unchanged');
    assert.equal(repo.acproof(['status', 'search']).code, 0, 'the state is unchanged: an overrule is not code');

    const shown = notes();
    assert.match(shown, /## Corrections a human recorded \(acproof overrule\)/);
    assert.match(shown, /`search` AC-01 "The feature is on" \(integration; `git show [0-9a-f]{12}:docs\/features\/search\/spec\.md`\): the evaluator said pass \("checked"\)\. The human: fail\. feature\.txt says/);
    assert.doesNotMatch(repo.acproof(['notes', 'implement']).out, /Corrections/, 'only the evaluator gets them');
  });

  it('--retire stops showing an AC\'s overrules, and keeps the records', () => {
    judged();
    assert.equal(overrule('--retire', '--note', 'nothing yet').code, 1, 'nothing to retire');
    overrule('--verdict', 'fail', '--note', 'first');
    overrule('--verdict', 'fail', '--note', 'second');
    assert.match(notes(), /first[\s\S]*second/);
    assert.equal(overrule('--retire', '--verdict', 'fail', '--note', 'x').code, 64);
    const r = overrule('--retire', '--note', 'moved into the plugin\'s evaluator');
    assert.equal(r.code, 0, r.err);
    assert.equal(repo.git('log', '-1', '--format=%s'), 'Retire the overrules of search AC-01');
    assert.match(notes(), /No extension this project uses adds to evaluator/);
    assert.equal(JSON.parse(repo.read(FILE)).records.length, 3);
    overrule('--verdict', 'fail', '--note', 'third');
    assert.match(notes(), /third/);
    assert.doesNotMatch(notes(), /first|second/);
  });

  it('takes only a verdict the evaluator gave on a committed report', () => {
    approvedFeature(repo, 'search', { acs: MANUAL_AC });
    assert.match(overrule('--verdict', 'fail', '--note', 'x').err, /has no report/);
    repo.acproof(['verify', 'search']);
    repo.commit('failing report');
    assert.match(overrule('--verdict', 'pass', '--note', 'x').err, /the evaluator has not judged/);
    repo.write('feature.txt', 'on\n');
    repo.commit('build');
    verifyAndPass(repo, 'search', [...PASS, { ac: 'AC-02', verdict: 'needs-human', reason: 'a phone' }]);
    assert.match(overrule('--verdict', 'fail', '--note', 'x').err, /is not committed/);
    repo.commit('report');
    assert.match(repo.acproof(['overrule', 'search', 'AC-02', '--verdict', 'fail', '--note', 'x']).err, /AC-02 is manual/);
    assert.match(repo.acproof(['overrule', 'search', 'AC-09', '--verdict', 'fail', '--note', 'x']).err, /AC-09 is not in search's report/);
  });

  it('refuses an AC whose test failed: that verdict is the test\'s', () => {
    approvedFeature(repo);
    repo.write('feature.txt', 'on\n');
    repo.commit('build');
    verifyAndPass(repo);
    repo.commit('report');
    repo.write('feature.txt', 'off\n');
    repo.commit('break it');
    repo.acproof(['verify', 'search']);
    repo.commit('failing report');
    const report = JSON.parse(repo.read('docs/features/search/report.json'));
    report.evaluator = { ran: true, at: 'x' }; // a report the evaluator judged, with the test failed
    repo.write('docs/features/search/report.json', JSON.stringify(report));
    repo.commit('judged');
    assert.match(overrule('--verdict', 'pass', '--note', 'x').err, /AC-01's test failed \(exit 1\)/);
  });
});

describe('calibration.json is the human\'s', () => {
  const hook = (tool, input, extra) => repo.acproof(['hook'], { input: hookInput(repo, tool, input, extra) });

  it('the hook blocks acproof overrule, an edit, and puts back a shell write', () => {
    judged();
    overrule('--verdict', 'fail', '--note', 'real');
    const real = repo.read(FILE);
    const blocked = hook('Bash', { command: 'acproof overrule search AC-01 --retire --note x' });
    assert.equal(blocked.code, 2);
    assert.match(blocked.err, /\/acproof:overrule/);
    assert.equal(hook('Bash', { command: 'claude -p "/acproof:overrule search AC-01 --retire --note x"' }).code, 2);
    const edit = hook('Edit', { file_path: `${repo.dir}/${FILE}` });
    assert.equal(edit.code, 2);
    assert.match(edit.err, /only the human adds to it/);
    const { post } = bashThroughHook(repo, `echo '{"records":[]}' > ${FILE}`);
    assert.equal(post.code, 2);
    assert.equal(repo.read(FILE), real, 'put back');
  });

  it('acproof check lists the overrules a branch adds, keeps the feature done, and fails a changed or dropped record', () => {
    judged();
    overrule('--verdict', 'fail', '--note', 'on main');
    repo.git('switch', '-q', '-c', 'feature/more');
    overrule('--verdict', 'fail', '--note', 'in the branch');
    let c = repo.acproof(['check']);
    assert.equal(c.code, 0, c.err);
    assert.match(c.out, /Evaluator verdicts overruled in this branch[\s\S]*search AC-01: pass overruled to fail by Tester \(in the branch\)/);
    assert.doesNotMatch(c.out, /\(on main\)/, 'only the branch\'s');

    const data = JSON.parse(repo.read(FILE));
    data.records[0].human.note = 'rewritten';
    repo.write(FILE, JSON.stringify(data));
    repo.commit('rewrite a record');
    c = repo.acproof(['check']);
    assert.equal(c.code, 1);
    assert.match(c.err, /calibration\.json changes or drops records the base has/);

    data.records = data.records.slice(1);
    repo.write(FILE, JSON.stringify(data));
    repo.commit('drop a record');
    assert.match(repo.acproof(['check']).err, /changes or drops records the base has/);
  });

  it('acproof check takes the records the base gained after the branch forked', () => {
    judged();
    repo.git('switch', '-q', '-c', 'feature/more');
    repo.git('switch', '-q', 'main');
    overrule('--verdict', 'fail', '--note', 'on main, later');
    repo.git('switch', '-q', 'feature/more');
    const c = repo.acproof(['check']);
    assert.equal(c.code, 0, c.err);
  });

  it('a broken file is a problem for acproof check and the evaluator\'s notes', () => {
    judged();
    repo.git('switch', '-q', '-c', 'feature/more');
    repo.write(FILE, '{"records":[{"kind":"overrule"}]}\n');
    repo.commit('forged');
    assert.match(repo.acproof(['check']).err, /record 1 has no "feature": it is not one acproof overrule wrote/);
    assert.equal(repo.acproof(['notes', 'evaluator']).code, 1);
  });
});

const noSshKeygen = spawnSync('ssh-keygen', ['-?']).error !== undefined;

describe('signed overrules', { skip: noSshKeygen }, () => {
  it('acproof check passes a signed overrule and fails an unsigned one', () => {
    const key = `${repo.claudeConfig}/id_ed25519`;
    spawnSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'tester', '-f', key]);
    repo.write('.acproof/allowed_signers', `tester@example.com ${readFileSync(`${key}.pub`, 'utf8')}`);
    repo.commit('signers');
    repo.git('config', 'gpg.format', 'ssh');
    repo.git('config', 'user.signingkey', key);
    judged();
    repo.git('switch', '-q', '-c', 'feature/more');
    assert.equal(overrule('--verdict', 'fail', '--note', 'signed').code, 0);
    assert.equal(repo.acproof(['check']).code, 0);

    repo.git('config', '--unset', 'gpg.format');
    repo.git('config', '--unset', 'user.signingkey');
    const data = JSON.parse(repo.read(FILE));
    data.records.push({ ...data.records[0], human: { verdict: 'fail', note: 'nobody signed' } });
    repo.write(FILE, JSON.stringify(data));
    repo.commit('an overrule nobody signed');
    const c = repo.acproof(['check']);
    assert.equal(c.code, 1);
    assert.match(c.err, /"an overrule nobody signed" is not signed by a key/);
  });
});
