import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { PASS, addFeature, approvedFeature, hookInput, judge, makeRepo, stopInput, verifyAndPass } from './helpers.js';

let repo;
beforeEach(() => {
  repo = makeRepo();
});
afterEach(() => repo.cleanup());

const PLAN = `# Plan

## Intent

An app.

## ui: User interface
- Depends on: api
- Scope: screens

## api: API
- Depends on: core
- Scope: endpoints

## core: Core
- Depends on: —
- Scope: data
`;

describe('help', () => {
  it('lists every command and documents each one', () => {
    const r = repo.fw(['--help']);
    assert.equal(r.code, 0);
    for (const c of ['init', 'plan', 'next', 'new', 'lint', 'approve', 'reopen', 'signoff', 'verify', 'status', 'check', 'judge', 'hook']) {
      assert.match(r.out, new RegExp(`^  ${c}\\b`, 'm'));
      const h = repo.fw([c, '--help']);
      assert.equal(h.code, 0, c);
      assert.match(h.out, /^Usage: fw /);
    }
  });

  it('rejects unknown commands and options with exit 64', () => {
    assert.equal(repo.fw(['nope']).code, 64);
    assert.equal(repo.fw(['status', '--nope']).code, 64);
  });
});

describe('plan', () => {
  it('orders features dependencies first', () => {
    repo.write('docs/features/PLAN.md', PLAN);
    const r = repo.fw(['plan', '--json']);
    assert.equal(r.code, 0);
    assert.deepEqual(JSON.parse(r.out).map((f) => f.id), ['core', 'api', 'ui']);
  });

  it('reports cycles and unknown dependencies', () => {
    repo.write('docs/features/PLAN.md', PLAN.replace('- Depends on: —', '- Depends on: ui, ghost'));
    const r = repo.fw(['plan']);
    assert.equal(r.code, 1);
    assert.match(r.err, /depends on ghost, which is not in the plan/);
    assert.match(r.err, /dependency cycle/);
  });

  it('next offers only features whose dependencies are done', () => {
    repo.write('docs/features/PLAN.md', PLAN);
    const next = JSON.parse(repo.fw(['next', '--json']).out);
    assert.deepEqual(next.map((f) => [f.id, f.state]), [['core', 'no-spec']]);
  });

  it('new refuses a feature that is not in the plan', () => {
    repo.write('docs/features/PLAN.md', PLAN);
    assert.equal(repo.fw(['new', 'ghost']).code, 1);
    assert.equal(repo.fw(['new', 'core']).code, 0);
    assert.match(repo.read('docs/features/core/spec.md'), /^id: core$/m);
    assert.match(repo.read('docs/features/core/progress.md'), /^# Progress — core$/m);
  });
});

describe('lint', () => {
  it('flags an unfilled template', () => {
    repo.write('docs/features/PLAN.md', PLAN);
    repo.fw(['new', 'core']);
    const r = repo.fw(['lint', 'core']);
    assert.equal(r.code, 1);
    assert.match(r.err, /AC-01: Test needs the test file path/);
    assert.match(r.err, /AC-01: the heading needs the behaviour/);
  });

  it('requires Given/When/Then and a Run that names the test', () => {
    addFeature(repo, 'search');
    const spec = repo.read('docs/features/search/spec.md').replace('Given a fresh checkout\n', '').replace('sh tests/search.sh', 'npm test');
    repo.write('docs/features/search/spec.md', spec);
    const r = repo.fw(['lint', 'search']);
    assert.match(r.err, /missing a "Given" line/);
    assert.match(r.err, /Run must name its test file tests\/search.sh/);
  });

  it('requires REFERENCES.md for e2e ACs', () => {
    addFeature(repo, 'search', { type: 'e2e' });
    assert.equal(repo.fw(['lint', 'search']).code, 0);
    repo.rm('docs/features/REFERENCES.md');
    assert.match(repo.fw(['lint', 'search']).err, /e2e AC needs REFERENCES.md/);
  });
});

describe('approve', () => {
  it('refuses when an AC test already passes', () => {
    addFeature(repo, 'search');
    repo.write('feature.txt', 'on\n');
    const r = repo.fw(['approve', 'search']);
    assert.equal(r.code, 1);
    assert.match(r.err, /AC-01 already passes/);
    assert.equal(repo.fw(['approve', 'search', '--allow-green', 'AC-01']).code, 0);
  });

  it('locks the spec and its tests when every test fails first', () => {
    addFeature(repo, 'search');
    assert.equal(repo.fw(['approve', 'search']).code, 0);
    const lock = JSON.parse(repo.read('docs/features/search/lock.json'));
    assert.deepEqual(Object.keys(lock.files), ['docs/features/search/spec.md', 'tests/search.sh']);
    assert.equal(lock.approvedBy, 'Tester');
    assert.equal(lock.redExitCodes['AC-01'], 1);
  });
});

describe('verify and status', () => {
  it('a draft needs a human; an approved feature is not done', () => {
    addFeature(repo, 'search');
    assert.equal(repo.fw(['status', 'search']).code, 2);
    approvedFeature(repo, 'other');
    assert.equal(repo.fw(['status', 'other']).code, 1);
  });

  it('refuses to verify uncommitted work', () => {
    approvedFeature(repo);
    repo.write('feature.txt', 'on\n');
    const r = repo.fw(['verify', 'search']);
    assert.equal(r.code, 1);
    assert.match(r.err, /commit your work first/);
  });

  it('is done when tests pass and the evaluator passes every AC', () => {
    approvedFeature(repo);
    repo.write('feature.txt', 'on\n');
    repo.commit();
    const v = repo.fw(['verify', 'search']);
    assert.equal(v.code, 1, v.out + v.err);
    assert.match(v.out, /search: unevaluated/);
    assert.match(v.out, /start the feature-workflow:evaluator agent/);
    assert.match(repo.fw(['status', 'search']).out, /UNEVALUATED/);
    const j = judge(repo);
    assert.equal(j.code, 0, j.out + j.err);
    assert.equal(repo.fw(['status', 'search']).code, 0);
    repo.commit('report');
    assert.equal(repo.fw(['status', 'search']).code, 0, 'committing the report keeps it done');
    assert.match(repo.read('docs/features/search/report.md'), /\| AC-01 \| integration \| 0 \| pass \|/);
  });

  it('is stale once the code changes after verification', () => {
    approvedFeature(repo);
    repo.write('feature.txt', 'on\n');
    repo.commit();
    repo.fw(['verify', 'search']);
    repo.write('feature.txt', 'on, changed\n');
    const s = repo.fw(['status', 'search']);
    assert.equal(s.code, 1);
    assert.match(s.out, /STALE/);
  });

  it('fails on a failing test without asking the evaluator', () => {
    approvedFeature(repo);
    repo.write('code.txt', 'not yet\n');
    repo.commit();
    const v = repo.fw(['verify', 'search']);
    assert.equal(v.code, 1);
    assert.match(repo.read('docs/features/search/report.md'), /test exited 1/);
    assert.match(repo.fw(['status', 'search']).out, /FAILING/);
    const j = judge(repo);
    assert.equal(j.code, 1);
    assert.match(j.err, /not waiting for the evaluator/);
  });

  it('fails when the evaluator fails an AC, even though its test passed', () => {
    approvedFeature(repo);
    repo.write('feature.txt', 'on\n');
    repo.commit();
    const v = verifyAndPass(repo, 'search', [{ ac: 'AC-01', verdict: 'fail', reason: 'test only greps a file' }]);
    assert.equal(v.code, 1);
    const s = repo.fw(['status', 'search', '--json']);
    assert.deepEqual(JSON.parse(s.out).reasons, ['AC-01: test only greps a file']);
  });

  it('fails an AC the evaluator gave no verdict for', () => {
    approvedFeature(repo);
    repo.write('feature.txt', 'on\n');
    repo.commit();
    const v = verifyAndPass(repo, 'search', []);
    assert.equal(v.code, 1);
    assert.match(repo.read('docs/features/search/report.md'), /gave no verdict/);
  });

  it('judge rejects a verdict without a reason or with an unknown value, and changes nothing', () => {
    approvedFeature(repo);
    repo.write('feature.txt', 'on\n');
    repo.commit();
    repo.fw(['verify', 'search']);
    assert.match(judge(repo, 'search', [{ ac: 'AC-01', verdict: 'pass', reason: ' ' }]).err, /needs a reason/);
    assert.match(judge(repo, 'search', [{ ac: 'AC-01', verdict: 'maybe', reason: 'x' }]).err, /unknown verdict/);
    assert.match(repo.fw(['status', 'search']).out, /UNEVALUATED/);
  });

  it('fails when a gate fails', () => {
    repo.write('.feature-workflow/config.json', JSON.stringify({ gates: ['exit 3'] }));
    repo.commit();
    approvedFeature(repo);
    repo.write('feature.txt', 'on\n');
    repo.commit();
    assert.equal(repo.fw(['verify', 'search']).code, 1);
    assert.match(repo.fw(['status', 'search']).out, /gate failed: exit 3/);
  });

  it('a manual AC needs a human sign-off', () => {
    approvedFeature(repo, 'search', {
      extra: '\n## AC-02: Works on a real phone\n- Type: manual\n\nGiven a phone\nWhen I open it\nThen it works\n',
    });
    repo.write('feature.txt', 'on\n');
    repo.commit();
    const manualPass = [...PASS, { ac: 'AC-02', verdict: 'pass', reason: 'looked fine' }];
    assert.equal(verifyAndPass(repo, 'search', manualPass).code, 2, 'the evaluator cannot pass a manual AC');
    assert.equal(repo.fw(['signoff', 'search', 'AC-02']).code, 64, '--note is required');
    const s = repo.fw(['signoff', 'search', 'AC-02', '--note', 'Opened it on an iPhone 15']);
    assert.equal(s.code, 0, s.err);
    assert.equal(repo.fw(['status', 'search']).code, 0);
  });

  it('a re-approval makes the old report stale', () => {
    approvedFeature(repo);
    repo.write('feature.txt', 'on\n');
    repo.commit();
    verifyAndPass(repo);
    repo.commit('report');
    repo.fw(['reopen', 'search']);
    assert.equal(repo.fw(['status', 'search']).code, 2);
    repo.write('tests/search.sh', 'grep -q on feature.txt && grep -q more feature.txt\n');
    assert.equal(repo.fw(['approve', 'search']).code, 0);
    assert.equal(repo.fw(['status', 'search']).code, 1);
  });

  it('status without an id summarises the plan', () => {
    repo.write('docs/features/PLAN.md', '# Plan\n\n## search: Search\n- Depends on: —\n');
    approvedFeature(repo);
    assert.equal(repo.fw(['status']).code, 1);
    repo.write('feature.txt', 'on\n');
    repo.commit();
    verifyAndPass(repo);
    assert.equal(repo.fw(['status']).code, 0);
  });
});

describe('lock', () => {
  it('a changed locked test breaks the lock and fails fw check', () => {
    approvedFeature(repo);
    repo.write('tests/search.sh', 'true\n');
    repo.write('feature.txt', 'on\n');
    repo.commit();
    assert.match(repo.fw(['status', 'search']).out, /LOCK-BROKEN/);
    assert.equal(repo.fw(['verify', 'search']).code, 1);
    const c = repo.fw(['check']);
    assert.equal(c.code, 1);
    assert.match(c.err, /tests\/search.sh changed after approval/);
  });

  it('check --against rejects a branch that changes an approval next to code', () => {
    approvedFeature(repo);
    repo.git('switch', '-q', '-c', 'feature');
    repo.write('tests/search.sh', 'true\n');
    repo.write('src/app.js', 'x\n');
    repo.fw(['reopen', 'search']);
    repo.fw(['approve', 'search', '--allow-green', 'all']);
    repo.commit();
    const c = repo.fw(['check', '--against', 'main']);
    assert.equal(c.code, 1);
    assert.match(c.err, /approval of search changes in this branch, which also changes other files: src\/app.js/);
  });

  it('check --against accepts a spec-only approval branch', () => {
    repo.git('switch', '-q', '-c', 'spec');
    approvedFeature(repo);
    assert.equal(repo.fw(['check', '--against', 'main']).code, 0);
  });
});

describe('hook', () => {
  const hook = (tool, input, env) => repo.fw(['hook'], { input: hookInput(repo, tool, input), env });

  it('blocks edits to locked files, lock.json and reports', () => {
    approvedFeature(repo);
    for (const p of ['tests/search.sh', 'docs/features/search/spec.md', 'docs/features/search/lock.json', 'docs/features/search/report.json']) {
      const r = hook('Edit', { file_path: `${repo.dir}/${p}` });
      assert.equal(r.code, 2, p);
      assert.match(r.err, /BLOCKED/);
    }
    assert.equal(hook('Write', { file_path: `${repo.dir}/src/app.js` }).code, 0);
  });

  it('lets the spec be edited while it is a draft', () => {
    addFeature(repo, 'search');
    assert.equal(hook('Edit', { file_path: `${repo.dir}/docs/features/search/spec.md` }).code, 0);
    assert.equal(hook('Write', { file_path: `${repo.dir}/docs/features/search/report.json` }).code, 2);
  });

  it('blocks human-only commands and shell writes to locked files', () => {
    approvedFeature(repo);
    assert.equal(hook('Bash', { command: 'fw approve search' }).code, 2);
    assert.equal(hook('Bash', { command: 'cd x && fw signoff search AC-01 --note ok' }).code, 2);
    assert.equal(hook('Bash', { command: 'fw reopen search' }).code, 2);
    assert.equal(hook('Bash', { command: 'echo true > tests/search.sh' }).code, 2);
    assert.equal(hook('Bash', { command: "sed -i '' s/a/b/ docs/features/search/report.json" }).code, 2);
    assert.equal(hook('Bash', { command: 'cat docs/features/search/report.md' }).code, 0);
    assert.equal(hook('Bash', { command: 'fw verify search' }).code, 0);
  });

  it('lets only the evaluator agent judge, and keeps it from verifying', () => {
    approvedFeature(repo);
    const asAgent = (command, agentType) =>
      repo.fw(['hook'], { input: hookInput(repo, 'Bash', { command }, agentType ? { agent_id: 'a1', agent_type: agentType } : {}) }).code;
    const judging = `fw judge search <<'JSON'\n{"verdicts":[{"ac":"AC-01","verdict":"fail","reason":"tests/search.sh only checks x > 0"}]}\nJSON`;
    assert.equal(asAgent(judging), 2, 'the builder');
    assert.equal(asAgent(judging, 'Explore'), 2, 'another subagent');
    assert.equal(asAgent(judging, 'feature-workflow:evaluator'), 0);
    assert.equal(asAgent(judging, 'evaluator'), 0);
    assert.equal(asAgent('fw verify search', 'feature-workflow:evaluator'), 2);
  });

  it('does nothing outside a workflow project', () => {
    repo.rm('.feature-workflow/config.json');
    assert.equal(repo.fw(['hook'], { input: hookInput(repo, 'Bash', { command: 'fw approve x' }) }).code, 0);
  });
});

describe('stop hook (the loop)', () => {
  const stop = (env, session) => repo.fw(['hook'], { input: stopInput(repo, session), env });
  const onBranch = (id = 'search') => repo.git('switch', '-q', '-c', `feature/${id}`);

  it('lets the agent stop off a feature branch, and when the feature waits on a human', () => {
    approvedFeature(repo);
    assert.equal(stop().code, 0, 'main is not a feature run');
    addFeature(repo, 'draft');
    repo.commit('draft');
    onBranch('draft');
    assert.equal(stop().code, 0, 'a draft waits on the human');
  });

  it('keeps the agent going while the branch feature is not done, and says what is next', () => {
    approvedFeature(repo);
    onBranch();
    const r = stop();
    assert.equal(r.code, 2);
    assert.match(r.err, /NOT FINISHED: search is approved\./);
    assert.match(r.err, /Next: implement, then fw verify search/);
    assert.match(r.err, /iteration 1 of 10/);
  });

  it('looks only at the branch feature', () => {
    approvedFeature(repo, 'search');
    approvedFeature(repo, 'other');
    onBranch('search');
    const r = stop();
    assert.equal(r.code, 2);
    assert.doesNotMatch(r.err, /other/);
  });

  it('lets a second stop with nothing changed through, and blocks again after a change', () => {
    approvedFeature(repo);
    onBranch();
    assert.equal(stop().code, 2);
    assert.equal(stop().code, 0);
    assert.equal(stop(undefined, 's2').code, 2, 'a new session is told again');
    repo.write('src/app.js', 'x\n');
    repo.commit('work');
    assert.equal(stop(undefined, 's2').code, 2);
  });

  it('lets the agent stop after maxIterations blocks in one session', () => {
    approvedFeature(repo);
    const config = JSON.parse(repo.read('.feature-workflow/config.json'));
    repo.write('.feature-workflow/config.json', JSON.stringify({ ...config, maxIterations: 2 }));
    repo.commit('cap');
    onBranch();
    for (const [i, want] of [[1, 2], [2, 2], [3, 0]]) {
      repo.write('src/app.js', `${i}\n`);
      repo.commit(`work ${i}`);
      assert.equal(stop().code, want, `stop ${i}`);
    }
  });

  it('asks for uncommitted tracked changes to be committed', () => {
    approvedFeature(repo);
    repo.write('tests/other.sh', 'true\n');
    repo.commit('other');
    onBranch();
    repo.write('tests/other.sh', 'false\n');
    const r = stop();
    assert.equal(r.code, 2);
    assert.match(r.err, /Uncommitted changes; commit them:\n  - tests\/other\.sh/);
  });

  it('lets the agent stop once the feature is done', () => {
    approvedFeature(repo);
    onBranch();
    repo.write('feature.txt', 'on\n');
    repo.commit('build');
    assert.equal(verifyAndPass(repo).code, 0);
    repo.commit('report');
    assert.equal(stop().code, 0);
  });

  it('is off with FW_LOOP=0 and with "loop": false', () => {
    approvedFeature(repo);
    onBranch();
    assert.equal(stop({ FW_LOOP: '0' }).code, 0);
    const config = JSON.parse(repo.read('.feature-workflow/config.json'));
    repo.write('.feature-workflow/config.json', JSON.stringify({ ...config, loop: false }));
    assert.equal(stop(undefined, 'other-session').code, 0);
  });
});
