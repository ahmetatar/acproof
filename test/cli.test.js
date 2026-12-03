import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { PASS, addFeature, approvedFeature, hookInput, judge, makeRepo, sessionStartInput, specText, stopInput, verifyAndPass } from './helpers.js';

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
    for (const c of ['init', 'plan', 'next', 'new', 'start', 'lint', 'approve', 'reopen', 'signoff', 'gates', 'verify', 'status', 'check', 'judge', 'hook']) {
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

describe('init', () => {
  it('in a repo with no commits, uses its branch as base and makes the first commit', () => {
    const r = makeRepo({ branch: 'master', setup: false });
    try {
      assert.equal(r.fw(['init']).code, 0);
      assert.equal(JSON.parse(r.read('.feature-workflow/config.json')).base, 'master');
      assert.equal(r.git('log', '--format=%s'), 'Set up the feature workflow');
      assert.equal(r.git('status', '--porcelain'), '');
    } finally {
      r.cleanup();
    }
  });

  it('commits only its own files and leaves the rest of a fresh repo untouched', () => {
    const r = makeRepo({ setup: false });
    try {
      r.write('notes.txt', 'mine');
      r.fw(['init']);
      assert.doesNotMatch(r.git('show', '--name-only', '--format=', 'HEAD'), /notes\.txt/);
      assert.match(r.git('status', '--porcelain'), /\?\? notes\.txt/);
    } finally {
      r.cleanup();
    }
  });

  it('does not commit in a repo that already has commits, and never takes a feature branch as base', () => {
    const r = makeRepo({ branch: 'feature/x', setup: false });
    try {
      r.write('a.txt', 'a');
      r.commit('first');
      r.fw(['init']);
      assert.equal(JSON.parse(r.read('.feature-workflow/config.json')).base, 'main');
      assert.equal(r.git('rev-list', '--count', 'HEAD'), '1');
    } finally {
      r.cleanup();
    }
  });

  it('--base wins over the checked-out branch', () => {
    const r = makeRepo({ branch: 'master', setup: false });
    try {
      r.fw(['init', '--base', 'develop']);
      assert.equal(JSON.parse(r.read('.feature-workflow/config.json')).base, 'develop');
    } finally {
      r.cleanup();
    }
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

describe('feature branch', () => {
  const branch = () => repo.git('branch', '--show-current');

  it('new creates feature/<id> from the base and switches to it', () => {
    repo.write('docs/features/PLAN.md', PLAN);
    repo.commit('plan');
    const r = repo.fw(['new', 'core']);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /Created from the base and switched to feature\/core\./);
    assert.equal(branch(), 'feature/core');
  });

  it('start switches to an existing branch, creates a missing one from the base, and says the state', () => {
    repo.write('docs/features/PLAN.md', PLAN);
    repo.commit('plan');
    repo.fw(['new', 'core']);
    repo.commit('core spec');
    repo.git('switch', '-q', 'main');

    let r = repo.fw(['start', 'core']);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /^Switched to feature\/core\.$/m);
    assert.match(r.out, /^core: DRAFT$/m);
    assert.equal(branch(), 'feature/core');
    assert.match(repo.fw(['start', 'core']).out, /^On feature\/core\.$/m);

    r = repo.fw(['start', 'api']);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /^Created from the base and switched to feature\/api\.$/m);
    assert.equal(branch(), 'feature/api');
    assert.throws(() => repo.read('docs/features/core/spec.md'), 'feature/api starts from main, not from feature/core');
  });

  it('start refuses an unknown feature and a base without commits', () => {
    repo.write('docs/features/PLAN.md', PLAN);
    repo.commit('plan');
    assert.equal(repo.fw(['start', 'ghost']).code, 1);
    assert.equal(branch(), 'main');
    const config = JSON.parse(repo.read('.feature-workflow/config.json'));
    repo.write('.feature-workflow/config.json', JSON.stringify({ ...config, base: 'nope' }));
    const r = repo.fw(['start', 'core']);
    assert.equal(r.code, 1);
    assert.match(r.err, /base branch nope/);
    assert.equal(branch(), 'main');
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
    for (const section of ['Goal', 'Scope', 'Contracts', 'Edge cases and errors', 'Stop and ask', 'AC-01']) {
      assert.match(r.err, new RegExp(`^  - core: ${section}: template text is not filled in: "<`, 'm'), section);
    }
    assert.match(r.err, /AC-01: template text is not filled in: "<starting state/, 'Given/When/Then too');
  });

  it('takes markup in code, fences and comments for content, not template text', () => {
    addFeature(repo, 'search', {
      extra: [
        '',
        '## Contracts',
        '',
        'The row is `<OrderRow id="1001">` and renders <OrderRow>.',
        '<!-- <fill this in later> -->',
        '',
        '```html',
        '<div class="order row">',
        '```',
      ].join('\n'),
    });
    const r = repo.fw(['lint', 'search']);
    assert.equal(r.code, 0, r.err);
    repo.write('docs/features/search/spec.md', `${repo.read('docs/features/search/spec.md')}\n## Stop and ask\n\n<a migration is needed>\n`);
    assert.match(repo.fw(['lint', 'search']).err, /Stop and ask: template text is not filled in: "<a migration is needed>"/);
  });

  it('ignores dotted names when there is no design system', () => {
    addFeature(repo, 'search', { extra: '\nThe error uses `color.feedback.warning`.\n' });
    assert.equal(repo.fw(['lint', 'search']).code, 0);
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

  it('stays done when progress.md and tasks.md change after verification', () => {
    approvedFeature(repo);
    repo.write('feature.txt', 'on\n');
    repo.commit();
    assert.equal(verifyAndPass(repo).code, 0);
    repo.commit('report');
    repo.write('docs/features/search/progress.md', '# Progress\n\nDid: built it.\n');
    repo.write('docs/features/search/tasks.md', '# Tasks\n\n- [x] all\n');
    assert.equal(repo.fw(['status', 'search']).code, 0, 'uncommitted notes');
    repo.commit('progress');
    assert.equal(repo.fw(['status', 'search']).code, 0, 'committed notes');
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

  it('judge refuses a verdict for an AC the spec does not have, and changes nothing', () => {
    approvedFeature(repo);
    repo.write('feature.txt', 'on\n');
    repo.commit();
    repo.fw(['verify', 'search']);
    const j = judge(repo, 'search', [...PASS, { ac: 'AC-1', verdict: 'pass', reason: 'x' }]);
    assert.equal(j.code, 1);
    assert.match(j.err, /no such AC in search: AC-1\. The ACs: AC-01/);
    assert.match(repo.fw(['status', 'search']).out, /UNEVALUATED/);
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
    repo.write('.feature-workflow/config.json', JSON.stringify({ gates: ['exit 3'], testRoots: ['tests'] }));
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
  // tests/search.sh relies on tests/helper.sh, which holds the real check.
  const withHelper = (id = 'search') => {
    repo.write('tests/helper.sh', 'grep -q on feature.txt\n');
    repo.commit('helper');
    repo.write(`docs/features/${id}/spec.md`, specText(id));
    repo.write(`tests/${id}.sh`, 'sh tests/helper.sh\n');
    assert.equal(repo.fw(['approve', id]).code, 0);
    repo.commit(`approve ${id}`);
  };
  const weakenHelper = () => {
    repo.write('tests/helper.sh', 'true\n');
    repo.commit('weaker helper');
  };

  it('records each test root as one git object, not a hash per file', () => {
    withHelper();
    const lock = JSON.parse(repo.read('docs/features/search/lock.json'));
    assert.deepEqual(Object.keys(lock.files), ['docs/features/search/spec.md', 'tests/search.sh']);
    assert.deepEqual(Object.keys(lock.tests), ['tests']);
    assert.equal(lock.tests.tests.mode, '040000');
    assert.equal(lock.tests.tests.object, repo.git('rev-parse', 'HEAD:tests'));
  });

  it('runs the AC tests with the approved helpers, so a weakened helper changes nothing', () => {
    withHelper();
    weakenHelper();
    const v = repo.fw(['verify', 'search']);
    assert.equal(v.code, 1);
    assert.match(v.out, /AC tests run with the approved tests \(changed since approval\)/);
    assert.match(v.out, /test {2}FAIL {2}AC-01/);
    assert.equal(repo.read('tests/helper.sh'), 'true\n', 'the working tree gets its helper back');
    assert.deepEqual(repo.git('status', '--porcelain', '--', 'tests'), '');
    assert.equal(repo.fw(['check']).code, 0, 'a changed helper is not a broken lock');

    repo.write('feature.txt', 'on\n');
    repo.commit('build');
    assert.equal(repo.fw(['verify', 'search']).code, 1, 'unevaluated: the approved helper passes on real code');
    assert.equal(JSON.parse(repo.read('docs/features/search/report.json')).acs[0].verdict, 'pending');
  });

  it('lets the agent change helpers and fixtures: only spec.md and the AC tests are protected', () => {
    withHelper();
    const edit = (file) => repo.fw(['hook'], { input: hookInput(repo, 'Edit', { file_path: `${repo.dir}/${file}` }) }).code;
    assert.equal(edit('tests/helper.sh'), 0);
    assert.equal(edit('tests/search.sh'), 2);
  });

  it('hides files added to a root after approval while the AC tests run, and keeps uncommitted work', () => {
    repo.write('docs/features/search/spec.md', specText('search'));
    repo.write('tests/search.sh', 'test ! -e tests/new-helper.sh && grep -q on feature.txt\n');
    assert.equal(repo.fw(['approve', 'search']).code, 0);
    repo.commit('approve');
    repo.write('tests/new-helper.sh', 'echo new\n');
    repo.write('feature.txt', 'on\n');
    repo.commit('build');
    const v = repo.fw(['verify', 'search']);
    assert.equal(v.code, 1);
    assert.match(v.out, /test {2}ok {4}AC-01/, 'the new helper was not there while the test ran');
    repo.commit('report');

    repo.write('tests/new-helper.sh', 'echo uncommitted\n');
    repo.write('tests/scratch.sh', 'untracked\n');
    assert.equal(repo.fw(['gates', 'search']).code, 0);
    assert.equal(repo.read('tests/new-helper.sh'), 'echo uncommitted\n');
    assert.equal(repo.read('tests/scratch.sh'), 'untracked\n');
  });

  // Sends `signal` to the fw process that runs the AC test, once kill-me exists: a run interrupted with the approved roots in place.
  const interruptedRun = (signal) => {
    const killer = `test -e kill-me || exit 1; p=$$; while [ "$p" -gt 1 ]; do case "$(ps -o command= -p $p)" in *fw.js*) kill -${signal} $p; exit 1;; esac; p=$(ps -o ppid= -p $p | tr -d " "); done\n`;
    repo.write('docs/features/search/spec.md', specText('search'));
    repo.write('tests/search.sh', 'sh tests/helper.sh && sh tests/kill.sh\n');
    repo.write('tests/helper.sh', 'true\n');
    repo.write('tests/kill.sh', killer);
    assert.equal(repo.fw(['approve', 'search']).code, 0);
    repo.commit('approve');
    repo.write('tests/helper.sh', 'echo changed\n');
    repo.write('kill-me', '');
    repo.commit('build');
    return repo.fw(['verify', 'search']);
  };
  const noMoreKills = () => {
    repo.git('rm', '-q', 'kill-me');
    repo.git('commit', '-q', '-m', 'no more kills');
  };

  it('puts the working tree back after a run that was killed mid-swap', () => {
    interruptedRun('KILL');
    assert.equal(repo.read('tests/helper.sh'), 'true\n', 'killed with the approved helper in place');
    noMoreKills();
    const v = repo.fw(['verify', 'search']);
    assert.match(v.out, /Restored the test roots an interrupted run left swapped/);
    assert.equal(repo.read('tests/helper.sh'), 'echo changed\n');
  });

  it('will not overwrite roots that changed after an interrupted run', () => {
    interruptedRun('KILL');
    noMoreKills();
    repo.write('tests/helper.sh', 'echo newer work\n');
    const v = repo.fw(['verify', 'search']);
    assert.equal(v.code, 2);
    assert.match(v.err, /tests changed since: fw will not overwrite that/);
    assert.match(v.err, /git archive [0-9a-f]{40} \| tar -x -C tests/);
    assert.equal(repo.read('tests/helper.sh'), 'echo newer work\n');
  });

  it('refuses overlapping test roots', () => {
    const configPath = '.feature-workflow/config.json';
    repo.write(configPath, JSON.stringify({ ...JSON.parse(repo.read(configPath)), testRoots: ['tests', 'tests/helpers'] }));
    addFeature(repo, 'search');
    const r = repo.fw(['approve', 'search']);
    assert.equal(r.code, 1);
    assert.match(r.err, /overlap: tests\/helpers is inside another root/);
  });

  it('stages the roots as approved, untracked files included, so the commit holds the approved objects', () => {
    addFeature(repo, 'search');
    repo.write('tests/notes.txt', 'untracked\n');
    assert.equal(repo.fw(['approve', 'search']).code, 0);
    repo.git('commit', '-q', '-m', 'approve');
    const lock = JSON.parse(repo.read('docs/features/search/lock.json'));
    assert.equal(lock.tests.tests.object, repo.git('rev-parse', 'HEAD:tests'));
    assert.equal(repo.git('status', '--porcelain'), '');
  });

  it('refuses an approval whose AC tests write into the roots', () => {
    repo.write('docs/features/search/spec.md', specText('search'));
    repo.write('tests/search.sh', 'echo out > tests/output.txt; exit 1\n');
    const r = repo.fw(['approve', 'search']);
    assert.equal(r.code, 1);
    assert.match(r.err, /running the AC tests changed files under tests/);
    assert.equal(existsSync(`${repo.dir}/docs/features/search/lock.json`), false);
  });

  it('verify needs a human when the approved roots are not in the repository; fw check fails the branch', () => {
    repo.git('switch', '-q', '-c', 'feature/search');
    withHelper();
    const path = 'docs/features/search/lock.json';
    const lock = JSON.parse(repo.read(path));
    lock.tests.tests.object = 'f'.repeat(40);
    repo.write(path, `${JSON.stringify(lock, null, 2)}\n`);
    repo.commit('lock with a root that was never committed');
    const v = repo.fw(['verify', 'search']);
    assert.equal(v.code, 2);
    assert.match(v.err, /the approved tests \(ffffffffffff\) is not in this repository/);
    const c = repo.fw(['check']);
    assert.equal(c.code, 1);
    assert.match(c.err, /search: the approved test roots are not in this branch/);
  });

  it('refuses an AC test outside the test roots', () => {
    repo.write('docs/features/search/spec.md', specText('search').replace(/tests\/search\.sh/g, 'checks/search.sh'));
    repo.write('checks/search.sh', 'grep -q on feature.txt\n');
    const r = repo.fw(['approve', 'search']);
    assert.equal(r.code, 1);
    assert.match(r.err, /AC tests outside the test roots \(tests\): checks\/search.sh/);
  });

  it('asks for a new approval when the lock predates test roots', () => {
    withHelper();
    const path = 'docs/features/search/lock.json';
    const lock = JSON.parse(repo.read(path));
    delete lock.tests;
    repo.write(path, `${JSON.stringify(lock, null, 2)}\n`);
    repo.commit('old lock');
    const v = repo.fw(['verify', 'search']);
    assert.equal(v.code, 2);
    assert.match(v.err, /approved before fw recorded the test roots/);
  });

  it('a done feature stays done when a later feature changes a helper it shares', () => {
    repo.write('docs/features/PLAN.md', '# Plan\n\n## search: Search\n- Depends on: —\n');
    withHelper();
    repo.write('feature.txt', 'on\n');
    repo.commit();
    verifyAndPass(repo);
    repo.commit('report');
    weakenHelper();
    assert.equal(JSON.parse(repo.fw(['plan', '--json']).out)[0].state, 'done');
  });

  it('check lists an approval changed after code, and stays green', () => {
    repo.git('switch', '-q', '-c', 'feature/search');
    approvedFeature(repo);
    repo.write('src/app.js', 'x\n');
    repo.commit('code');
    const first = repo.fw(['check']).out;
    assert.match(first, /Approvals in this branch[\s\S]*search: docs\/features\/search\/lock.json changed in [0-9a-f]{12} "approve search"\n/, 'every approval is listed');
    assert.doesNotMatch(first, /after code|together with code/, 'approve, then build: nothing to flag');

    repo.fw(['reopen', 'search']);
    repo.write('tests/search.sh', 'grep -q on feature.txt && grep -q more feature.txt\n');
    assert.equal(repo.fw(['approve', 'search']).code, 0);
    repo.commit('re-approve');
    const c = repo.fw(['check']);
    assert.equal(c.code, 0);
    assert.match(c.out, /search: docs\/features\/search\/lock.json changed in [0-9a-f]{12} "re-approve" after code was committed/);
  });

  it('check lists an approval committed together with code', () => {
    repo.git('switch', '-q', '-c', 'feature/search');
    addFeature(repo, 'search');
    repo.fw(['approve', 'search']);
    repo.write('src/app.js', 'x\n');
    repo.commit('all at once');
    assert.match(repo.fw(['check']).out, /lock.json changed in [0-9a-f]{12} "all at once" together with code/);
  });

  it('a gate removed or changed after approval breaks the lock; an added one does not', () => {
    const setGates = (gates) => {
      const config = JSON.parse(repo.read('.feature-workflow/config.json'));
      repo.write('.feature-workflow/config.json', JSON.stringify({ ...config, gates }));
    };
    setGates(['true']);
    repo.commit('gates');
    approvedFeature(repo);
    assert.deepEqual(JSON.parse(repo.read('docs/features/search/lock.json')).gates, ['true']);
    setGates(['true', 'exit 0']);
    assert.match(repo.fw(['status', 'search']).out, /APPROVED/);
    setGates(['exit 0']);
    assert.match(repo.fw(['status', 'search']).out, /LOCK-BROKEN[\s\S]*gate removed or changed in \.feature-workflow\/config\.json after approval: true/);
    const c = repo.fw(['check']);
    assert.equal(c.code, 1);
    assert.match(c.err, /search: gate removed or changed/);
  });

  it('check lists every setting that differs from the base', () => {
    repo.git('switch', '-q', '-c', 'feature/x');
    const config = JSON.parse(repo.read('.feature-workflow/config.json'));
    repo.write('.feature-workflow/config.json', JSON.stringify({ ...config, gates: [], loop: false }));
    repo.commit('settings');
    const out = repo.fw(['check']).out;
    assert.match(out, /Settings changed in this branch/);
    assert.match(out, /"loop" was true on main, is false here/);
    assert.doesNotMatch(out, /"gates"/, 'no gates on main either');
  });

  it('check says when there is no base to compare with', () => {
    assert.match(repo.fw(['check', '--base', 'nope']).out, /no base branch to compare with \(nope\)/);
  });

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
});

describe('gates', () => {
  const setGates = (gates) => {
    const config = JSON.parse(repo.read('.feature-workflow/config.json'));
    repo.write('.feature-workflow/config.json', JSON.stringify({ ...config, gates }));
  };

  it('without gates and without an id, setup is not done', () => {
    const r = repo.fw(['gates']);
    assert.equal(r.code, 1);
    assert.match(r.err, /No gates in/);
  });

  it('runs every gate and fails when one fails', () => {
    setGates(['true', 'false']);
    const r = repo.fw(['gates']);
    assert.equal(r.code, 1);
    assert.match(r.out, /gate {2}ok {4}true/);
    assert.match(r.out, /gate {2}FAIL {2}false/);
    setGates(['true']);
    assert.equal(repo.fw(['gates']).code, 0);
  });

  it('with an id, re-runs the AC tests that passed in the last report, and only those', () => {
    setGates(['true']);
    approvedFeature(repo);
    let r = repo.fw(['gates', 'search']);
    assert.equal(r.code, 0);
    assert.match(r.out, /search has no report yet/);

    repo.write('feature.txt', 'off\n');
    repo.commit('not yet');
    repo.fw(['verify', 'search']);
    repo.commit('failing report');
    r = repo.fw(['gates', 'search']);
    assert.equal(r.code, 0, 'a test that failed before is the work, not a regression');
    assert.doesNotMatch(r.out, /AC-01/);

    repo.write('feature.txt', 'on\n');
    repo.commit('build');
    assert.equal(verifyAndPass(repo).code, 0);
    repo.commit('report');
    repo.write('feature.txt', 'off\n');
    r = repo.fw(['gates', 'search']);
    assert.equal(r.code, 1);
    assert.match(r.out, /test {2}FAIL {2}AC-01 {2}sh tests\/search\.sh/);
    repo.write('feature.txt', 'on\n');
    assert.equal(repo.fw(['gates', 'search']).code, 0);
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

  it('locks config.json once a feature is approved', () => {
    const edit = () => hook('Edit', { file_path: `${repo.dir}/.feature-workflow/config.json` });
    assert.equal(edit().code, 0);
    approvedFeature(repo);
    const r = edit();
    assert.equal(r.code, 2);
    assert.match(r.err, /config\.json is locked once a feature/);
    assert.equal(hook('Bash', { command: 'echo {} > .feature-workflow/config.json' }).code, 2);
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

  describe('progress entry', () => {
    const sessionStart = (session = 's1') => repo.fw(['hook'], { input: sessionStartInput(repo, session) });
    const work = (msg, withProgress = false) => {
      repo.write('src/app.js', `${msg}\n`);
      if (withProgress) repo.write('docs/features/search/progress.md', `- Did: ${msg}\n`);
      repo.commit(msg);
    };
    const PROGRESS = /no commit touched docs\/features\/search\/progress\.md/;

    it('asks once per commit when the session committed work without a progress entry', () => {
      approvedFeature(repo);
      onBranch();
      const s = sessionStart();
      assert.equal(s.code, 0);
      assert.equal(s.out, '', 'SessionStart output would become context');
      work('one');
      assert.match(stop().err, /NOT FINISHED/, 'the loop comes first');
      const r = stop();
      assert.equal(r.code, 2);
      assert.match(r.err, PROGRESS);
      assert.equal(stop().code, 0, 'asked once at this commit');
      work('two');
      assert.match(stop().err, /NOT FINISHED/);
      assert.match(stop().err, PROGRESS, 'asked again after a new commit');
    });

    it('is satisfied by a committed progress entry', () => {
      approvedFeature(repo);
      onBranch();
      sessionStart();
      work('one', true);
      assert.equal(stop().code, 2);
      assert.equal(stop().code, 0);
    });

    it('does not count commits from before the session', () => {
      approvedFeature(repo);
      onBranch();
      work('earlier');
      sessionStart();
      assert.equal(stop().code, 2);
      assert.equal(stop().code, 0);
    });

    it('keeps the start of a resumed session, and asks nothing of a session it did not see start', () => {
      approvedFeature(repo);
      onBranch();
      sessionStart();
      work('one');
      sessionStart();
      assert.equal(stop().code, 2);
      assert.match(stop().err, PROGRESS);
      work('two');
      assert.match(stop(undefined, 'unseen').err, /NOT FINISHED/);
      assert.equal(stop(undefined, 'unseen').code, 0);
    });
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
