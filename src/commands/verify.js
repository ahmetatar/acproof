import { randomInt } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import {
  SIGNERS, featureLockProblems, judgeAc, lockHash, parseVerdicts, readLock, readReport, renderReport, unsignedHumanCommits,
  writeReport,
} from '../lib/approval.js';
import { calibrationChanges } from '../lib/calibration.js';
import { EXIT, AcproofError, UsageError, FUZZ_ENV, bullets, print, tail, warn } from '../lib/core.js';
import { extensionGates, extensionLockProblems, extensionLocks, withHook } from '../lib/extensions.js';
import { AC_TYPES } from '../lib/schemas.js';
import { changedSince, commitsSince, currentBranch, dirtyPaths, git, head, isAncestor, refExists, sharesHistory } from '../lib/git.js';
import { PROJECT_SETTINGS } from '../lib/harness.js';
import { CALIBRATION, CONFIG_FILE, DEFAULT_CONFIG, featureIdArg, loadProject, loadSpec, requireCleanSpec, requireFeatureId } from '../lib/project.js';
import {
  exitCodeFor, featureState, noteFiles, regressionProblem, regressionScope, regressionTypes, runGates, runRegressions, tampered,
  typesSetting,
} from '../lib/state.js';
import { approvedTests, inRoots, missingObjects, recordTests, restoreTests, withApprovedTests } from '../lib/testroots.js';

/** The largest seed every property test library takes: a signed 32-bit integer. */
const MAX_SEED = 2 ** 31 - 1;

/**
 * Commands that run the checks and record what they found:
 *   acproof gates   the gates, the AC tests that passed last time, and the done features' AC tests
 *   acproof verify  the gates, the AC tests and the done features' AC tests on this commit, into the report
 *   acproof judge   the evaluator's verdicts, into the report
 *   acproof check   CI: locks intact, approvals listed and signed, tests run again
 */

// ── acproof gates ────────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof gates [<id>]: runs the gates, and with an id the AC tests that passed in its last report; writes nothing. */
export const gates = {
  name: 'gates',
  runLock: () => true,
  summary: 'Run the gates; with an id, also the AC tests that passed in its last report and the done features\' AC tests',
  usage: 'acproof gates [<id>]',
  description: [
    `Runs every gate in ${CONFIG_FILE} (and the extensions' gates) on the working tree.`,
    'With an id, also re-runs the AC tests that passed in the feature\'s last report: start a session',
    'with it, to find what is already broken before new work. Like acproof verify, it runs them with',
    'the test roots as approved. Also runs the AC tests of each done feature it depends on in PLAN.md',
    `(directly or not), of the types "regression" in ${CONFIG_FILE} names, each with its own`,
    'test roots as approved. Every other done feature is CI\'s: acproof check --regression.',
    'Writes no report; acproof verify does.',
    'Without an id it fails when no gates are set: setup is not done.',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = loadProject(cwd);
    const id = positionals[0] && featureIdArg(positionals[0]);
    if (restoreTests(project)) print('Restored the test roots an interrupted run left swapped.');
    if (!id && project.config.gates.length === 0 && !extensionGates(project).length) {
      warn(`No gates in ${CONFIG_FILE}: add the build, lint and unit test commands.`);
      return EXIT.NOT_DONE;
    }
    const failed = runGates(project).filter((g) => g.code !== 0);

    if (id) {
      const report = readReport(project, id);
      const passed = (report?.acs ?? []).filter((ac) => ac.run && ac.code === 0);
      if (!report) print(`  ${id} has no report yet: no AC tests to re-run.`);
      const lock = passed.length ? readLock(project, id) : null;
      if (lock) {
        withApprovedTests(project, id, lock, () => {
          for (const ac of passed) {
            const r = project.run(ac.run);
            print(`  test  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${ac.id}  ${ac.run}`);
            if (r.code !== 0) failed.push({ command: `${ac.id}: ${ac.run}`, code: r.code, output: tail(r.output) });
          }
        });
      }
      for (const r of runRegressions(project, { ids: regressionScope(project, id) })) {
        if (r.code !== 0) failed.push({ command: regressionProblem(r), code: r.code, output: r.ac ? r.output : '' });
      }
    }

    if (failed.length) {
      warn('Failed:', ...bullets(failed.map((f) => `${f.command} (exit ${f.code})${f.output ? `\n${f.output}` : ''}`)));
      return EXIT.NOT_DONE;
    }
    print('All passed.');
    return EXIT.OK;
  },
};

// ── acproof verify ───────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof verify <id>: runs the gates and AC tests on this commit and writes the report for the evaluator. */
export const verify = {
  name: 'verify',
  runLock: () => true,
  summary: 'Run the gates and AC tests on this commit; write the report for the evaluator',
  usage: 'acproof verify <id>',
  description: [
    'Needs an approved spec, intact locked files and a clean working tree (commit first), the last',
    'report included: a new run replaces it, and git keeps every earlier one.',
    '  1. runs the gates from config.json (and the extensions\' gates) and every',
    '     automated AC test, on this commit; the AC tests run with the test roots as approved',
    '     (lock.json): a helper or fixture changed since approval does not change the result;',
    '     After a run in which an AC failed (its test, or the evaluator\'s verdict), only the tests of the',
    '     ACs that failed run again: the others keep their result, with the commit it is of (testedAt).',
    '     CI runs them all (acproof check --rerun); "retest" in config.json names the types it cannot',
    '     run, which always run here. The evaluator judges every AC again either way;',
    '     It also runs the AC tests of each done feature it depends on in PLAN.md (directly or',
    '     not), of the types "regression" in config.json names, each with its own test',
    '     roots as approved: one that fails here fails this feature, as does a dependency whose',
    '     locked files changed. Every other done feature is CI\'s (acproof check --regression);',
    '  2. writes report.json and report.md for this commit;',
    '  3. if they pass, the feature is unevaluated: start the acproof:evaluator agent.',
    '     It checks each test against its Given/When/Then, exercises the product as REFERENCES.md says,',
    '     and records its verdicts with acproof judge. The agent that built it never writes them.',
    'Exit code as in acproof status.',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    regressionTypes(project);
    typesSetting(project, 'retest');

    const f = project.feature(id);
    const { spec } = loadSpec(project, id);
    requireCleanSpec(project, id, spec);
    const lock = readLock(project, id);
    if (!lock) throw new AcproofError(`${id} is not approved yet (no lock.json). A human runs: acproof approve ${id}`, EXIT.NEEDS_HUMAN);
    const tests = approvedTests(project, id, lock);
    if (restoreTests(project)) print('Restored the test roots an interrupted run left swapped.');
    const broken = [...featureLockProblems(project, lock), ...tampered(project, id, lock), ...extensionLockProblems(project)];
    if (broken.length) throw new AcproofError(`locked files changed:\n${bullets(broken).join('\n')}\nRestore them; only a human can change the spec (acproof reopen).`);

    const notes = new Set(noteFiles(project, id));
    const uncommitted = dirtyPaths(project.root);
    const dirty = uncommitted.filter((p) => !notes.has(p));
    if (dirty.length) throw new AcproofError(`commit your work first; uncommitted:\n${bullets(dirty).join('\n')}`);
    const unsaved = uncommitted.filter((p) => p === f.report || p === f.reportMd);
    if (unsaved.length) {
      throw new AcproofError(`commit the last report first, so its gates, test runs and verdicts stay in the history:\n${bullets(unsaved).join('\n')}`);
    }

    const commit = head(project.root);
    print(`Verifying ${id} at ${commit.slice(0, 12)}`);

    const gates = runGates(project);

    const kept = keptResults(project, id, spec);
    const results = withApprovedTests(project, id, lock, (swapped) => {
      if (swapped.length) print(`  AC tests run with the approved ${swapped.join(', ')} (changed since approval)`);
      const tests = Object.fromEntries([...kept.keys()].map((ac) => [ac, 'pass']));
      const record = (ac, state) => recordTests(project, Object.assign(tests, { [ac.id]: state }));
      return spec.acs.map((ac) => {
        if (ac.type === 'manual') return { ...pick(ac), run: null, code: null, output: '' };
        if (kept.has(ac.id)) {
          const last = kept.get(ac.id);
          print(`  test  kept  ${ac.id}  passed at ${last.testedAt.slice(0, 12)}, before the fix`);
          return { ...pick(ac), run: ac.run, code: 0, testedAt: last.testedAt, output: last.output };
        }
        record(ac, 'running');
        const r = project.run(ac.run);
        record(ac, r.code === 0 ? 'pass' : 'fail');
        print(`  test  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${ac.id}  ${ac.run}`);
        return { ...pick(ac), run: ac.run, code: r.code, ...(r.timedOut ? { timedOut: true } : {}), output: tail(r.output) };
      });
    });

    const regressions = runRegressions(project, { ids: regressionScope(project, id) });

    const testsPass = gates.every((g) => g.code === 0) && regressions.every((r) => r.code === 0)
      && results.every((r) => r.code === null || r.code === 0);
    const acs = results.map((r) => ({ ...r, ...firstVerdict(r, testsPass) }));
    writeReport(project, id, {
      feature: id,
      commit,
      lockHash: lockHash(project, id),
      createdAt: new Date().toISOString(),
      gates,
      tests,
      regressions,
      acs,
      signoffs: {},
      evaluator: testsPass ? { ran: false, pending: true } : { ran: false, skipped: 'gates, AC tests or earlier features\' AC tests failed' },
    });

    for (const ac of acs) print(`  ${ac.verdict.padEnd(11)} ${ac.id}  ${ac.reason}`);
    const { state, reasons } = featureState(project, id, { strict: true });
    print('', `${id}: ${state}`, ...bullets(reasons));
    print(`Report: ${f.reportMd}.`);
    if (state === 'unevaluated') print(`Next: start the acproof:evaluator agent with "Evaluate ${id}". Do not judge it yourself.`);
    else print('Commit report.json and report.md.');
    if (state !== 'done') warn(`Not done: ${state}.`);
    return exitCodeFor(state);
  },
};

/**
 * The AC tests that need no new run after a fix: they passed in the last report, of this approval and in this history,
 * and another AC failed in it by itself. Empty when none did (new work on a feature, a failed gate): then all run.
 * @returns {Map<string, { testedAt: string, output: string }>} by AC id; testedAt: the commit it last ran on
 */
function keptResults(project, id, spec) {
  const last = readReport(project, id);
  if (!last || last.lockHash !== lockHash(project, id) || !isAncestor(last.commit, project.root)) return new Map();
  const failed = (ac) => ac.run && (ac.code !== 0 || (last.evaluator?.ran && ac.verdict === 'fail'));
  if (!last.acs.some(failed)) return new Map();
  const always = typesSetting(project, 'retest');
  const runs = new Map(spec.acs.map((ac) => [ac.id, ac.run]));
  return new Map(last.acs
    .filter((ac) => ac.run && !failed(ac) && !always.includes(ac.type) && runs.get(ac.id) === ac.run)
    .map((ac) => [ac.id, { testedAt: ac.testedAt ?? last.commit, output: ac.output }]));
}

/**
 * The automated AC types of the features `ids` that `covered` leaves out, each as "<type>: <feature> <ACs>".
 * @returns {string[]}
 */
function unrunTypes(project, ids, covered) {
  return ids.filter((id) => project.exists(project.feature(id).spec)).flatMap((id) => {
    const acs = loadSpec(project, id).spec.acs.filter((ac) => ac.type !== 'manual' && !covered.includes(ac.type));
    return [...new Set(acs.map((ac) => ac.type))].map((type) => `${type}: ${id} ${acs.filter((ac) => ac.type === type).map((ac) => ac.id).join(', ')}`);
  });
}

/** The fields of a spec AC the report keeps. */
function pick(ac) {
  return { id: ac.id, title: ac.title, type: ac.type, tests: ac.tests };
}

/** Before the evaluator: a failed test fails; with every test passing, the evaluator decides. */
function firstVerdict(result, testsPass) {
  if (result.timedOut) return { verdict: 'fail', reason: `test timed out (exit ${result.code}): it ran longer than commandTimeout` };
  if (result.code !== null && result.code !== 0) return { verdict: 'fail', reason: `test exited ${result.code}` };
  if (!testsPass) return { verdict: 'fail', reason: 'not evaluated: a gate, another AC test or an earlier feature\'s AC test failed' };
  return { verdict: 'pending', reason: 'waiting for the evaluator' };
}

// ── acproof judge ────────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof judge <id>: records the evaluator's verdicts (JSON on stdin) in the report. Evaluator only. */
export const judge = {
  name: 'judge',
  summary: 'Evaluator only: record the verdict on each AC in the report',
  usage: 'acproof judge <id>   (verdicts as JSON on stdin)',
  description: [
    'Reads { "verdicts": [{ "ac": "AC-01", "verdict": "pass|fail|needs-human", "reason": "..." }] }',
    'on stdin and records it in the report acproof verify wrote for this commit.',
    'Only the acproof:evaluator agent runs it (the hook blocks everyone else).',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    const before = featureState(project, id, { strict: true });
    if (before.state !== 'unevaluated') {
      throw new AcproofError(`${id} is ${before.state}, not waiting for the evaluator.${before.reasons.length ? `\n${bullets(before.reasons).join('\n')}` : ''}`);
    }
    const verdicts = parseVerdicts(readFileSync(0, 'utf8'));

    const report = readReport(project, id);
    const unknown = [...verdicts.keys()].filter((ac) => !report.acs.some((a) => a.id === ac));
    if (unknown.length) {
      throw new AcproofError(`no such AC in ${id}: ${unknown.join(', ')}. The ACs: ${report.acs.map((a) => a.id).join(', ')}.`);
    }
    report.acs = report.acs.map((ac) => (ac.verdict === 'pending' ? { ...ac, ...judgeAc(ac, verdicts) } : ac));
    report.evaluator = { ran: true, at: new Date().toISOString() };
    writeReport(project, id, report, 'judge');

    for (const ac of report.acs) print(`  ${ac.verdict.padEnd(11)} ${ac.id}  ${ac.reason}`);
    const { state, reasons } = featureState(project, id, { strict: true });
    print('', `${id}: ${state}`, ...bullets(reasons));
    if (state !== 'done') warn(`Not done: ${state}.`);
    return exitCodeFor(state);
  },
};

// ── acproof check ────────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof check: the CI check; fails on a broken lock, an unsigned approval or a test that fails here. */
export const check = {
  name: 'check',
  runLock: (values) => values.rerun !== undefined || values.regression !== undefined,
  summary: 'CI check: every locked file matches its approval; approvals made after code are listed',
  usage: 'acproof check [<id>...] [--base <ref> | --without-base] [--head <branch>] [--rerun <all|e2e,integration,unit>] [--regression <all|e2e,integration,unit> [--shard <k>/<n>]]',
  description: [
    'Fails when spec.md or an AC test of an approved feature no longer matches lock.json.',
    'Run it in CI on every pull request. Helpers and fixtures may change: acproof verify runs the',
    'AC tests with the test roots as they were approved.',
    '',
    'Fails when a lock.json changed in this branch records test roots the branch does not',
    'contain: acproof verify could not run its AC tests as approved. Needs the full history.',
    'Also lists every approval (lock.json change) in this branch, marking those made after (or',
    'together with) code: nothing proves who ran acproof approve, so the reviewer confirms each was',
    'theirs. It does not fail the check, since a human may reopen and re-approve a spec mid-build.',
    'Lists every feature approved on the base that the branch un-approves or removes (its AC tests no',
    'longer run). A feature with a lock.json and no spec.md fails: its lock is broken.',
    'Lists every setting in config.json that differs from the base (gates, loop, extensions ...), every',
    'commit that changes .claude/settings.json or .claude/settings.local.json, and every file the CI job,',
    'the gates, the Run commands or the evaluator rely on that the branch changed: .github/workflows,',
    'files at the repository root (manifests, runner config, CLAUDE.md), an .xcodeproj, REFERENCES.md and',
    'the folders and files "watchPaths" in config.json lists (here or on the base).',
    '',
    'Fails when a feature this branch builds (its folder changed here) is not done: its state (acproof status),',
    'a report whose commit is not in the branch, or a file the branch changed after that commit. The feature a',
    'feature/<id> branch is named after must be done even when its folder did not change here. Another feature',
    'that is only approved here (its spec waits on the local base, which every branch of its phase starts from)',
    'is listed. The branch: --head, else the checked-out one, else GITHUB_HEAD_REF. Lists',
    'every evaluator run committed in the branch, failing ones included, for the reviewer.',
    'With .acproof/allowed_signers on the base: fails a commit in this branch that changes a',
    'lock.json (an approval or a reopen), a report\'s sign-offs or calibration.json (acproof overrule), unless a key',
    'in that file signed it.',
    'Fails a branch that changes or drops a record of calibration.json the base has (acproof overrule only appends),',
    'and lists each overrule the branch adds.',
    'Base: --base, else origin/<base>, else <base>. Fails when there is none, or it shares no history with',
    'HEAD (a shallow clone: fetch-depth: 0), since the checks above need it; --without-base runs the rest',
    'without them, on purpose (a first commit, a branch with no base yet).',
    '',
    'Runs the checks of the extensions the project uses (acproof ext list): fails on what they find, and',
    'lists the changes to their lock files in this branch too.',
    '',
    'With --rerun: runs the gates (always) and, for each feature whose report.json changed in this branch (every',
    'feature with a report when there is no base), the AC tests of the listed types that the report does',
    'not mark failed, with the test roots as approved, and the earlier features\' AC tests of those types',
    'the report says passed, each with its own approved roots. Fails when one fails here: the report claimed',
    'what this checkout does not do. The AC tests need the tools REFERENCES.md names; list only the',
    'types CI can run, and the others in "retest" in config.json: a type of these features in neither is listed.',
    'It cannot re-check the evaluator\'s verdicts; the PR reviewer reads those.',
    '',
    'With --regression: runs the AC tests of the listed types of every done feature (those --rerun',
    'already ran left out), each with its test roots as approved. Fails when one fails here: the branch',
    'breaks a feature that was done.',
    'With --shard k/n: runs only the k-th of n even parts of those AC tests, so n parallel CI jobs share',
    'them (ci.acproof.yml splits e2e in 4); a job joining them is the required check.',
    '',
    'With --fuzz <runs>: the property AC tests among them (an AC with Inputs) try that many inputs from a new seed',
    'instead of their fixed ones; the seed is printed, and --seed <n> runs it again. For a scheduled run on the',
    'base, never the required check: it can fail on a defect the pull request did not bring.',
  ],
  options: {
    base: { type: 'string', description: 'the branch the pull request goes into (default: origin/<base> from config.json)' },
    'without-base': { type: 'boolean', description: 'skip the checks that compare with the base, instead of failing without one' },
    head: { type: 'string', description: 'the branch being checked, when CI checks out a commit (default: the checked-out branch, else GITHUB_HEAD_REF)' },
    rerun: { type: 'string', description: 'run the gates and these AC types again: all, or a list such as integration,unit' },
    regression: { type: 'string', description: 'run these AC types of every done feature: all, or a list such as integration,unit' },
    shard: { type: 'string', description: 'with --regression: run only part k of n of those AC tests, as k/n' },
    fuzz: { type: 'string', description: 'with --regression: how many inputs each property AC test tries, from a new seed' },
    seed: { type: 'string', description: 'with --fuzz: the seed to use again, as an earlier run printed it' },
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    // every approved feature, a spec.md or not: a lock whose spec is gone is a broken lock, not one to skip
    const ids = positionals.length ? positionals : [...new Set([...project.featureIds(), ...lockedIds(project)])].sort();
    const problems = [];
    const locks = new Map();

    for (const id of ids) {
      const lock = readLock(project, id);
      if (!lock) continue;
      locks.set(id, lock);
      problems.push(...featureLockProblems(project, lock).map((p) => `${id}: ${p}`));
    }

    const extLocks = extensionLocks(project);
    if (!positionals.length) {
      for (const ext of withHook(project, 'check')) {
        const found = ext.check(project);
        problems.push(...found.problems.map((p) => `${ext.name}: ${p}`));
        if (found.notes.length) print(...found.notes);
      }
    }

    const types = values.rerun === undefined ? null : rerunTypes(values.rerun, '--rerun');
    const retest = typesSetting(project, 'retest');
    const regression = values.regression === undefined ? null : rerunTypes(values.regression, '--regression');
    const shard = parseShard(values.shard, regression);
    const fuzz = parseFuzz(values, regression);
    let reported = [...locks.keys()];
    const base = resolveBase(project, values, problems);
    if (base) {
      const commits = commitsSince(base, project.root);
      const touched = new Set(commits.flatMap((c) => c.files));
      reported = reported.filter((id) => touched.has(project.feature(id).report));
      for (const [id, lock] of locks) {
        if (!touched.has(project.feature(id).lock) || !lock.tests || typeof lock.tests !== 'object') continue; // no roots: a broken lock above
        const missing = missingObjects(project, lock.tests);
        if (missing.length) problems.push(`${id}: the approved test roots are not in this branch: ${missing.join(', ')} (commit the roots exactly as acproof approve staged them; CI needs the full history)`);
      }
      // with feature ids, only theirs are listed; the extensions' folders still are not code
      const approvals = approvalsInBranch(project, commits, locks, positionals.length ? extLocks.map((l) => ({ ...l, files: null })) : extLocks);
      if (approvals.length) print(`Approvals in this branch (confirm each was a human's; review them in the PR):`, ...bullets(approvals));
      if (!positionals.length) {
        const unapproved = unapprovedInBranch(project, base, commits, locks);
        if (unapproved.length) {
          print(`Features approved on ${base} that this branch un-approves or removes (their AC tests no longer run in CI; confirm a human reopened each):`, ...bullets(unapproved));
        }
      }
      const calibration = calibrationChanges(project, base);
      problems.push(...calibration.problems);
      if (calibration.added.length) print('Evaluator verdicts overruled in this branch (confirm each was a human\'s; every later evaluator learns from them):', ...bullets(calibration.added));
      const unsigned = unsignedHumanCommits(project, base, commits, (c) => isHumanCommit(project, c));
      if (unsigned) problems.push(...unsigned);
      else print(`acproof check: no ${SIGNERS} on ${base}, so approvals are not checked for signatures.`);
      const settings = configChanges(project, base);
      if (settings.length) print(`Settings changed in this branch (review them in the PR):`, ...bullets(settings));
      const harness = commits.flatMap((c) => c.files.filter((f) => PROJECT_SETTINGS.includes(f)).map((f) => `${f} changed in ${c.sha.slice(0, 12)} "${c.subject}"`));
      if (harness.length) print('Claude Code settings changed in this branch (they can turn the hooks off; review them in the PR):', ...bullets(harness));
      const relied = reliedOnChanges(project, commits, watchPaths(project, base));
      if (relied.length) {
        print('CI workflows, root config (manifests, runner config, CLAUDE.md), watchPaths and REFERENCES.md changed in this branch (the CI job, the gates, the AC tests\' Run commands and the evaluator rely on them; review them in the PR):', ...bullets(relied));
      }

      // the features this branch builds: each must be done, for code in this branch
      const named = commits.length ? namedFeature(project, values.head) : null;
      const changed = (id) => [...touched].some((f) => f.startsWith(`${project.feature(id).dir}/`));
      const waiting = [...locks.keys()].filter((id) => id !== named && changed(id) && notBuilt(project, commits, id));
      const built = [...locks.keys()].filter((id) => !waiting.includes(id)
        && (changed(id) || (id === named && !project.exists(project.feature(id).report))));
      if (named && ids.includes(named) && !locks.has(named)) problems.push(`${named}: this is its branch, but its spec is not approved`);
      const brought = waiting.filter((id) => touched.has(project.feature(id).lock));
      if (brought.length) print('Approved in this branch, not built yet (each is built on its own branch):', ...bullets(brought));
      for (const id of built) {
        if (problems.some((p) => p.startsWith(`${id}: `))) continue; // its lock is broken: already a problem
        problems.push(...notDone(project, id, touched).map((p) => `${id}: ${p}`));
      }
      const { runs, problems: forged } = evaluatorRuns(project, commits, built);
      problems.push(...forged);
      if (runs.length) print('Evaluator runs in this branch, oldest first (the last one counts; confirm the verdicts match what the app does):', ...bullets(runs));
    }

    let rerunIds = [];
    if (types) {
      rerunIds = reported.filter((id) => !problems.some((p) => p.startsWith(`${id}: `)) && readReport(project, id));
      const missed = unrunTypes(project, reported, [...types, ...retest]);
      if (missed.length) {
        print(`AC types neither --rerun nor "retest" in ${CONFIG_FILE} names: after a fix acproof verify kept the results of those tests, and this run does not repeat them. Add each to --rerun or, when CI cannot run it, to "retest" (nothing to do when another CI job runs it):`, ...bullets(missed));
      }
      problems.push(...rerun(project, rerunIds, locks, types));
    }
    if (regression) {
      print(`Running the ${regression.join(', ')} AC tests of every done feature${shard ? `, part ${shard.index} of ${shard.count}` : ''}${fuzz ? `, with ${fuzz.runs} inputs per property from seed ${fuzz.seed}` : ''}`);
      // a feature whose locked files changed is already a problem above
      const exclude = !fuzz && regression.every((t) => types?.includes(t)) ? rerunIds : [];
      const env = fuzz ? { [FUZZ_ENV.runs]: String(fuzz.runs), [FUZZ_ENV.seed]: String(fuzz.seed) } : undefined;
      const results = runRegressions(project, { ids, exclude, types: regression, shard, env }).filter((r) => r.ac);
      if (fuzz) {
        // the smallest failing input is in the test's output, and nowhere else
        for (const r of results.filter((x) => x.code !== 0)) print('', `${r.feature} ${r.ac}, seed ${fuzz.seed}:`, r.output);
      }
      problems.push(...results.filter((r) => r.code !== 0).map(regressionProblem));
    }

    if (problems.length) {
      warn('acproof check failed:', ...bullets(problems));
      return EXIT.NOT_DONE;
    }
    print(`acproof check: ${locks.size} locked feature${locks.size === 1 ? '' : 's'} intact.`);
    return EXIT.OK;
  },
};

/**
 * The base acproof check compares with, or null: with --without-base (said so), or when there is none (a problem:
 * acproof check must not pass a branch whose history it could not check).
 * @param {import('../lib/project.js').Project} project
 * @param {{ base?: string, 'without-base'?: boolean }} values
 * @param {string[]} problems
 * @returns {string | null}
 */
function resolveBase(project, values, problems) {
  if (values['without-base']) {
    if (values.base) throw new UsageError('--base and --without-base: give one.');
    warn('acproof check --without-base: the approvals, sign-offs, settings and reports in this branch are NOT checked against a base.');
    return null;
  }
  const tried = values.base ? [values.base] : [`origin/${project.config.base}`, project.config.base];
  const base = tried.find((r) => refExists(r, project.root));
  if (!base) {
    problems.push(`no base branch to compare with (${tried.join(', ')} not found), so the approvals and reports in this branch are not checked: fetch it (in CI: actions/checkout with fetch-depth: 0), pass --base <ref>, or --without-base on purpose`);
    return null;
  }
  if (!sharesHistory(base, project.root)) {
    problems.push(`${base} shares no history with HEAD (a shallow clone?), so the approvals and reports in this branch cannot be checked: fetch the full history (in CI: actions/checkout with fetch-depth: 0)`);
    return null;
  }
  return base;
}

/**
 * A commit only the human's commands make: it changes a lock.json (a feature's or an extension's), a report's
 * sign-offs, or calibration.json (acproof overrule).
 */
function isHumanCommit(project, commit) {
  const locks = new Set(project.featureIds().map((id) => project.feature(id).lock));
  for (const l of extensionLocks(project)) locks.add(l.path);
  for (const file of commit.files) {
    if (file === CALIBRATION) return true;
    if (locks.has(file) || (file.startsWith(`${project.featuresDir}/`) && file.endsWith('/lock.json'))) return true;
    if (file.startsWith(`${project.featuresDir}/`) && file.endsWith('/report.json')) {
      // a sign-off added or changed, or kept for another verified commit; a new acproof verify drops them, needing no
      // human
      const before = reportAt(project, `${commit.sha}^`, file);
      const after = reportAt(project, commit.sha, file);
      const signoffs = Object.entries(after.signoffs ?? {});
      if (signoffs.length && (after.commit !== before.commit || after.lockHash !== before.lockHash)) return true;
      if (signoffs.some(([ac, s]) => JSON.stringify(s) !== JSON.stringify(before.signoffs?.[ac]))) return true;
    }
  }
  return false;
}

/** A report.json as commit `rev` has it, or {} when it has none. */
function reportAt(project, rev, file) {
  try {
    return JSON.parse(git(['show', `${rev}:${file}`], project.root)) ?? {};
  } catch {
    return {};
  }
}

/** --shard's k/n, or null without it; a usage error for anything else, or without --regression. */
function parseShard(value, regression) {
  if (value === undefined) return null;
  const m = /^(\d+)\/(\d+)$/.exec(value);
  const index = m ? Number(m[1]) : 0;
  const count = m ? Number(m[2]) : 0;
  if (!m || count < 1 || index < 1 || index > count) throw new UsageError(`--shard takes k/n with 1 <= k <= n, such as 2/4; it is ${value}.`);
  if (!regression) throw new UsageError('--shard splits the --regression AC tests: give --regression too.');
  return { index, count };
}

/** --fuzz's run count and its seed (--seed, else a new one), or null without it; a usage error for anything else. */
function parseFuzz({ fuzz, seed }, regression) {
  if (fuzz === undefined) {
    if (seed !== undefined) throw new UsageError('--seed is the seed of --fuzz: give --fuzz too.');
    return null;
  }
  if (!regression) throw new UsageError('--fuzz is for the --regression AC tests: give --regression too.');
  const number = (value, flag) => {
    const n = /^[1-9]\d*$/.test(value) ? Number(value) : 0;
    if (n < 1 || n > MAX_SEED) throw new UsageError(`${flag} takes a whole number from 1 to ${MAX_SEED}; it is ${value}.`);
    return n;
  };
  return { runs: number(fuzz, '--fuzz'), seed: seed === undefined ? randomInt(1, MAX_SEED) : number(seed, '--seed') };
}

/** --rerun's (or --regression's) AC types: `all` or a list of automated types; throws a usage error on anything else. */
function rerunTypes(value, flag) {
  const automated = AC_TYPES.filter((t) => t !== 'manual');
  if (value === 'all') return automated;
  const types = value.split(',').map((t) => t.trim()).filter(Boolean);
  const unknown = types.filter((t) => !automated.includes(t));
  if (!types.length || unknown.length) throw new UsageError(`${flag} takes all, or a list of ${automated.join(', ')}${unknown.length ? ` (not ${unknown.join(', ')})` : ''}.`);
  return types;
}

/**
 * The gates, then each feature's AC tests of `types` that its report does not mark failed, run here with the
 * approved test roots. Problems: what failed here.
 */
function rerun(project, ids, locks, types) {
  print(ids.length
    ? `Running again: the gates, and the AC tests of ${ids.join(', ')}`
    : 'Running again: the gates (no report changed in this branch, so no AC tests).');
  const problems = runGates(project).filter((g) => g.code !== 0).map((g) => `gate fails here: ${g.command} (exit ${g.code})`);
  for (const id of ids) {
    const { spec } = loadSpec(project, id);
    const claimed = new Map(readReport(project, id).acs.map((ac) => [ac.id, ac.verdict]));
    const acs = spec.acs.filter((ac) => types.includes(ac.type) && claimed.get(ac.id) !== 'fail');
    withApprovedTests(project, id, locks.get(id), () => {
      for (const ac of acs) {
        const r = project.run(ac.run);
        print(`  test  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${id} ${ac.id}  ${ac.run}`);
        if (r.code !== 0) problems.push(`${id}: ${ac.id} fails here (exit ${r.code}), but its report says ${claimed.get(ac.id) ?? 'nothing'}: ${ac.run}`);
      }
    });
    problems.push(...rerunRegressions(project, id, types));
  }
  return problems;
}

/**
 * The feature the branch being checked is named after (`<featureBranch><id>`), or null.
 * @param {import('../lib/project.js').Project} project
 * @param {string | undefined} head --head
 * @returns {string | null}
 */
function namedFeature(project, head) {
  const branch = head ?? currentBranch(project.root) ?? process.env.GITHUB_HEAD_REF;
  if (!branch) {
    print('acproof check: the branch is not known (a commit is checked out), so whether it is a feature\'s own is not checked: pass --head <branch>.');
    return null;
  }
  const { featureBranch } = project.config;
  return branch.startsWith(featureBranch) ? branch.slice(featureBranch.length) : null;
}

/**
 * Whether the branch does not build the feature, only brings its approval or none: no report in it or in any of its
 * commits, and nothing in its folder changed after the last approval, but for a tasks.md from acproof 1.
 */
function notBuilt(project, commits, id) {
  const f = project.feature(id);
  if (project.exists(f.report) || commits.some((c) => c.files.includes(f.report))) return false;
  const approved = commits.findLastIndex((c) => c.files.includes(f.lock));
  return !commits.slice(approved + 1).some((c) => c.files.some((p) => p.startsWith(`${f.dir}/`) && p !== `${f.dir}/tasks.md`));
}

/**
 * Why a feature this branch builds is not done for the code in the branch: its state, a report whose commit is not in
 * the branch (history rewritten after acproof verify), or a file the branch changed after that commit.
 * @returns {string[]} empty when it is done
 */
function notDone(project, id, touched) {
  const { state, reasons } = featureState(project, id);
  if (state !== 'done') {
    return [`built in this branch, but ${state}${reasons.length ? `: ${reasons.join('; ')}` : ''}`];
  }
  const report = readReport(project, id);
  const { commit } = report;
  // report.md is what the reviewer reads: it must say what report.json says, as acproof writes both
  const md = project.feature(id).reportMd;
  if (project.read(md) !== renderReport(report)) {
    return [`${md} does not match report.json (acproof writes both from the same run): run acproof verify and the evaluator again`];
  }
  try {
    git(['merge-base', '--is-ancestor', commit, 'HEAD'], project.root);
  } catch {
    return [`its report is for commit ${String(commit).slice(0, 12)}, which is not in this branch (history rewritten after acproof verify?): run acproof verify and the evaluator again`];
  }
  const notes = new Set(noteFiles(project, id));
  const changed = changedSince(commit, project.root).filter((p) => touched.has(p) && !notes.has(p));
  if (changed.length) {
    return [`the branch changed ${changed.slice(0, 5).join(', ')}${changed.length > 5 ? ` and ${changed.length - 5} more` : ''} after its verified commit ${commit.slice(0, 12)}: run acproof verify and the evaluator again`];
  }
  return [];
}

/**
 * Every evaluator run (acproof judge) committed in the branch for `ids`, oldest first: one line each, with its
 * verdicts. Each commit's report is compared with its parent's: verdicts changed with no new evaluator run, or a new
 * acproof verify that carries the evaluator's verdicts, were not written by acproof (problems).
 * @returns {{ runs: string[], problems: string[] }}
 */
function evaluatorRuns(project, commits, ids) {
  const runs = [];
  const problems = [];
  const verdictsOf = (r) => JSON.stringify((r.acs ?? []).map((ac) => [ac.id, ac.verdict, ac.reason]));
  for (const id of ids) {
    const file = project.feature(id).report;
    for (const c of commits) {
      if (!c.files.includes(file)) continue;
      const before = reportAt(project, `${c.sha}^`, file);
      const r = reportAt(project, c.sha, file);
      const judged = Boolean(r.evaluator?.ran) && r.evaluator.at !== before.evaluator?.at;
      const at = `${c.sha.slice(0, 12)} "${c.subject}"`;
      if (judged) {
        const verdicts = (r.acs ?? []).map((ac) => (ac.verdict === 'pass' ? `${ac.id} pass` : `${ac.id} ${ac.verdict} (${ac.reason})`));
        runs.push(`${id}: committed in ${c.sha.slice(0, 12)}, for code ${String(r.commit).slice(0, 12)}: ${verdicts.join(', ')}`);
      } else if (r.createdAt !== before.createdAt) {
        const carried = (r.acs ?? []).filter((ac) => ac.verdict === 'pass' || ac.verdict === 'needs-human');
        if (carried.length) problems.push(`${id}: ${at} is a new acproof verify, but its report has the evaluator's verdicts (${carried.map((ac) => ac.id).join(', ')}) and no evaluator run: acproof did not write it`);
      } else if (verdictsOf(r) !== verdictsOf(before)) {
        problems.push(`${id}: ${at} changed the evaluator's verdicts without an evaluator run (acproof judge): acproof did not write them`);
      }
    }
  }
  return { runs, problems };
}

/**
 * Files the CI job, the gates, the AC tests' Run commands or the evaluator rely on, changed in the branch: CI workflows,
 * files at the repository root (manifests, runner config, CLAUDE.md), Xcode projects, REFERENCES.md and the watchPaths
 * (`watched`). One line per file.
 */
function reliedOnChanges(project, commits, watched) {
  const references = `${project.featuresDir}/REFERENCES.md`;
  const relied = (f) => f.startsWith('.github/workflows/') || !f.includes('/') || /^[^/]+\.xcodeproj\//.test(f) || f === references
    || inRoots(f, watched);
  const last = new Map();
  for (const c of commits) for (const f of c.files.filter(relied)) last.set(f, { c, n: (last.get(f)?.n ?? 0) + 1 });
  return [...last].sort(([a], [b]) => a.localeCompare(b))
    .map(([f, { c, n }]) => `${f} changed in ${n} commit${n === 1 ? '' : 's'}, last ${c.sha.slice(0, 12)} "${c.subject}"`);
}

/** The earlier features' AC tests of `types` that id's report says passed, run here with each feature's approved roots. */
function rerunRegressions(project, id, types) {
  const problems = [];
  const byFeature = new Map();
  for (const r of readReport(project, id).regressions ?? []) {
    if (r.ac && r.code === 0 && types.includes(r.type)) byFeature.set(r.feature, [...(byFeature.get(r.feature) ?? []), r]);
  }
  for (const [feature, entries] of byFeature) {
    const lock = readLock(project, feature);
    if (!lock) {
      problems.push(`${id}: its report ran ${feature}'s AC tests, but ${feature} is not approved here`);
      continue;
    }
    const runAll = () => {
      for (const e of entries) {
        const r = project.run(e.run);
        print(`  regr  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${feature} ${e.ac}  ${e.run}`);
        if (r.code !== 0) problems.push(`${id}: ${feature} ${e.ac} fails here (exit ${r.code}), but ${id}'s report says it passed: ${e.run}`);
      }
    };
    withApprovedTests(project, feature, lock, runAll);
  }
  return problems;
}

/**
 * Every lock.json change in the branch (the features' and the extensions' held ones), marked when it comes after, or
 * carries, a change outside the feature folders, the extensions' folders and locked files.
 * `extLocks`: the extensions' locks (extensionLocks); one with no files is not held, and only its folder counts.
 */
export function approvalsInBranch(project, commits, locks, extLocks = []) {
  const locked = new Set([...locks.values(), ...extLocks].flatMap((l) => Object.keys(l.files || {})));
  const dirs = extLocks.filter((l) => l.dir).map((l) => `${l.dir}/`);
  const isCode = (p) => !p.startsWith(`${project.featuresDir}/`) && !dirs.some((d) => p.startsWith(d)) && !locked.has(p);
  const lockFiles = [...locks.keys()].map((id) => [id, project.feature(id).lock]);
  for (const l of extLocks) if (l.files) lockFiles.push([l.label, l.path]);
  const out = [];
  let codeSeen = false;
  for (const c of commits) {
    const hasCode = c.files.some(isCode);
    const when = codeSeen ? ' after code was committed' : hasCode ? ' together with code' : '';
    for (const [id, file] of lockFiles) {
      if (c.files.includes(file)) out.push(`${id}: ${file} changed in ${c.sha.slice(0, 12)} "${c.subject}"${when}`);
    }
    codeSeen ||= hasCode;
  }
  return out;
}

/** The features with a lock.json in the working tree, whether or not their spec.md is there. */
function lockedIds(project) {
  const dir = project.abs(project.featuresDir);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && project.exists(project.feature(d.name).lock))
    .map((d) => d.name);
}

/**
 * The features approved on the base that have no lock.json here, each with the commit that removed it: a reopen, or
 * a feature taken out of acproof check's sight (its AC tests no longer run in CI).
 */
function unapprovedInBranch(project, base, commits, locks) {
  let onBase;
  try {
    onBase = git(['ls-tree', '-r', '--name-only', base, '--', `${project.featuresDir}/`], project.root).split('\n');
  } catch {
    return [];
  }
  const ids = onBase.map((p) => p.slice(project.featuresDir.length + 1).split('/'))
    .filter((parts) => parts.length === 2 && parts[1] === 'lock.json').map(([id]) => id);
  return ids.filter((id) => !locks.has(id)).map((id) => {
    const file = project.feature(id).lock;
    const c = [...commits].reverse().find((x) => x.files.includes(file));
    return `${id}: ${file} ${c ? `removed in ${c.sha.slice(0, 12)} "${c.subject}"` : 'is gone'}`;
  });
}

/**
 * The watchPaths in config.json here and on the base, normalised: a branch that drops one from the list still has
 * its changes to it listed (and the list's change is a setting change).
 */
function watchPaths(project, base) {
  const here = project.config.watchPaths;
  if (!Array.isArray(here) || here.some((p) => typeof p !== 'string' || !p.trim() || p.startsWith('/') || p.split('/').includes('..'))) {
    throw new AcproofError(`"watchPaths" in ${CONFIG_FILE} lists folders (or files) in the repository that steer a gate or a Run, as paths from its root (such as ".cargo"); it is ${JSON.stringify(here)}.`);
  }
  const list = (v) => (Array.isArray(v) ? v : []).map((p) => String(p).trim().replace(/^\.\//, '').replace(/\/+$/, '')).filter(Boolean);
  let before = [];
  try {
    before = list(JSON.parse(git(['show', `${base}:${CONFIG_FILE}`], project.root)).watchPaths);
  } catch {
    // no config.json on the base
  }
  return [...new Set([...before, ...list(project.config.watchPaths)])];
}

/** Each setting in config.json that differs from the base's (a removed gate, the loop switched off, an extension turned off). */
function configChanges(project, base) {
  let before;
  try {
    before = { ...DEFAULT_CONFIG, ...JSON.parse(git(['show', `${base}:${CONFIG_FILE}`], project.root)) };
  } catch {
    return [];
  }
  const keys = [...new Set([...Object.keys(before), ...Object.keys(project.config)])].sort();
  return keys
    .filter((k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(project.config[k] ?? null))
    .map((k) => `${CONFIG_FILE}: "${k}" was ${JSON.stringify(before[k] ?? null)} on ${base}, is ${JSON.stringify(project.config[k] ?? null)} here`);
}
