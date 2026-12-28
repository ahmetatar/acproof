import { rmSync } from 'node:fs';
import { commitHuman, filesToLock, hashFile, readLock, readReport, requireSigningSetup, writeLock, writeReport } from '../lib/approval.js';
import { EXIT, AcproofError, UsageError, print, tail, warn } from '../lib/core.js';
import { activeOverrules, appendRecord, readCalibration } from '../lib/calibration.js';
import { automatedAcs } from '../lib/docs.js';
import { extensionStates } from '../lib/extensions.js';
import { currentBranch, dirtyPaths, git, hasOwnWork, refExists, userName } from '../lib/git.js';
import { recordWrites } from '../lib/guard.js';
import { closeBuild, phaseArg, phaseStates, readAt } from '../lib/phase.js';
import { CALIBRATION, loadProject, loadSpec, requireCleanSpec, requireFeatureId } from '../lib/project.js';
import { exitCodeFor, featureState, runGates } from '../lib/state.js';
import { requireRoots, snapshotRoots } from '../lib/testroots.js';
import { start } from './setup.js';

/**
 * The human's commands; the hook blocks the agent from running them. Each commits what it changes, signed when the
 * project has .acproof/allowed_signers:
 *   acproof approve  lock a spec's done criteria
 *   acproof reopen   unlock an approved spec
 *   acproof signoff  sign off an AC the report marks needs-human
 *   acproof overrule record an evaluator verdict the human found wrong, for later evaluators (calibration.js)
 */

// ── acproof approve ──────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof approve <id>: lints the spec, checks every automated AC test fails, then writes and commits lock.json. */
export const approve = {
  name: 'approve',
  runLock: () => true,
  summary: 'Human only: approve a spec and lock its done criteria',
  usage: 'acproof approve <id> [--allow-green <AC-01,AC-02|all>] [--build] | acproof approve --phase <n> [--build]',
  description: [
    'Lints the spec, then runs every automated AC test. Each must FAIL: a test that passes',
    'before the feature exists does not prove the feature. Read the failure output: it should',
    'fail because the behaviour is missing, not because of a typo. An exit code that says the',
    'test did not run (126, 127: a command not executable or not found; 128+: killed by a signal)',
    'is refused.',
    'Every extension the project uses must be ready first (acproof status lists their states).',
    'Then runs the gates: each must pass with the new AC tests in place (a gate must not run AC tests).',
    'Then writes lock.json with the sha256 of spec.md and every AC test file, and the git',
    'object of each test root in config.json ("testRoots": tests, helpers, fixtures, runner',
    'config). acproof verify always runs the AC tests with those roots as approved here.',
    'Also records the gates and the extensions: removing or changing one afterwards breaks the lock',
    '(adding one does not).',
    'Approves on the base branch, where acproof new writes the spec, or on the feature\'s own branch (after a',
    'reopen there); refuses on any other branch a spec the base does not have, and a feature whose branch has',
    'work of its own.',
    'Commits spec.md, lock.json, the feature\'s notes and the test roots, so the approved roots are in the history (acproof',
    'verify reads them from there); signed, when .acproof/allowed_signers exists.',
    'With --phase <n>: approves, one after the other, each draft of that phase of the plan (acproof plan) on',
    'the base. For a draft on another branch (one reopened on its own, or the base when it is not checked out)',
    'it switches there and back, which needs a clean working tree. One that is not approved does not stop the',
    'others; it exits 1 when any is not.',
    'With --build: once approved, opens the build too, as acproof start <id> --build (or --phase <n>) does. No build',
    'opens when the spec, or any draft of the phase, is not approved.',
    'The agent cannot run this command (the hook blocks it).',
  ],
  options: {
    'allow-green': { type: 'string', description: 'ACs whose test may already pass (an existing behaviour that is re-specified)' },
    phase: { type: 'string', description: 'approve every draft of this phase' },
    build: { type: 'boolean', description: 'then open the build: the Stop hook keeps the agent on it until it is done' },
  },
  run({ positionals, values, cwd }) {
    if (values.phase !== undefined) {
      if (positionals.length || values['allow-green'] !== undefined) throw new UsageError(`--phase takes no id and no --allow-green. Usage: ${this.usage}`);
      return approvePhase(cwd, phaseArg(values.phase), Boolean(values.build));
    }
    const id = requireFeatureId(positionals, this.usage);
    const code = approveFeature(loadProject(cwd), id, values['allow-green']);
    if (code !== EXIT.OK) return code;
    if (values.build) return startBuild(cwd, id, { positionals: [id], values: { build: true } });
    print(...afterApproval(id));
    return code;
  },
};

/** What comes after an approval: nothing is pushed or built until the human asks. */
function afterApproval(what) {
  return [`Nothing is pushed: the approval goes out with the feature's pull request. To have it built: /acproof:build ${what}`];
}

/**
 * acproof approve --build: opens the build of what was just approved. When it cannot, says that the approval stands.
 * @param {string} cwd
 * @param {string} what what /acproof:build takes: the id, or --phase <n>
 * @param {{ positionals: string[], values: object }} args acproof start's
 * @returns {number} acproof start's exit code
 */
function startBuild(cwd, what, args) {
  const notStarted = `The approval stands, but the build did not start. Once that is settled: /acproof:build ${what}`;
  try {
    const code = start.run({ ...args, cwd });
    if (code !== EXIT.OK) print(notStarted);
    return code;
  } catch (e) {
    if (!(e instanceof AcproofError)) throw e;
    throw new AcproofError(`${e.message}\n${notStarted}`, e.code);
  }
}

/**
 * acproof approve --phase <n>: each draft of the phase approved where it is (the base, or its own branch); the others listed with their state.
 * @param {string} cwd
 * @param {number} n
 * @param {boolean} build --build: then start the phase run, unless a draft was not approved
 * @returns {number} 0 when every draft was approved (and, with build, the run started)
 */
function approvePhase(cwd, n, build) {
  const project = loadProject(cwd);
  const rows = phaseStates(project, n);
  const dirty = git(['status', '--porcelain'], project.root);
  const start = currentBranch(project.root);
  const away = rows.filter((r) => r.state === 'draft' && r.ref !== start);
  if (dirty && away.length) throw new AcproofError(`acproof approve --phase switches branches (${away.map((r) => `${r.id} is on ${r.ref}`).join(', ')}): commit or stash these first:\n${dirty.split('\n').map((l) => `  ${l}`).join('\n')}`);
  const results = [];
  try {
    for (const { id, ref, state } of rows) {
      if (state !== 'draft') {
        results.push({ id, outcome: `skipped: ${state}` });
        continue;
      }
      if (currentBranch(project.root) !== ref) git(['switch', '-q', ref], project.root);
      const here = loadProject(project.root);
      print(`── ${id} (${ref})`);
      let code;
      try {
        code = approveFeature(here, id, undefined);
      } catch (e) {
        if (!(e instanceof AcproofError)) throw e;
        warn(`acproof: ${e.message}`);
        code = e.code;
      }
      results.push({ id, outcome: code === EXIT.OK ? 'approved' : 'NOT approved', failed: code !== EXIT.OK });
      print('');
    }
  } finally {
    if (start && currentBranch(project.root) !== start) git(['switch', '-q', start], project.root);
  }
  print(`Phase ${n}:`, ...results.map((r) => `  ${r.id}: ${r.outcome}`));
  const failed = results.some((r) => r.failed);
  if (build && !failed) return startBuild(cwd, `--phase ${n}`, { positionals: [], values: { phase: String(n) } });
  if (build) print('The build did not start: not every draft of the phase is approved.');
  if (results.some((r) => r.outcome === 'approved')) print(...afterApproval(`--phase ${n}`));
  return failed ? EXIT.NOT_DONE : EXIT.OK;
}

/**
 * Throws when the checked-out branch is not where the feature's spec is approved or reopened: the base, or the
 * feature's own branch once that has work of its own. Another branch (a fix) will do for a feature the base has already.
 * @param {import('../lib/project.js').Project} project
 * @param {string} id
 */
function requireItsBranch(project, id) {
  const { base, featureBranch } = project.config;
  const branch = currentBranch(project.root);
  const own = `${featureBranch}${id}`;
  if (branch === own || !refExists(`refs/heads/${base}`, project.root)) return;
  if (hasOwnWork(project, id)) {
    throw new AcproofError(`${id} is being built on ${own}, and this is ${branch ?? 'no branch'}: two versions of its spec would exist. Switch there first: acproof start ${id} (or delete ${own}, if its work is merged or not wanted).`);
  }
  if (branch === base) return;
  if (!readAt(project, base, (p) => p.exists(p.feature(id).spec))) {
    throw new AcproofError(`${base} has no spec for ${id}, and this is ${branch ?? 'no branch'}: its spec would be committed on the wrong branch. Specs are approved on ${base}: move the files there, then approve.`);
  }
}

/**
 * acproof approve <id>.
 * @param {import('../lib/project.js').Project} project
 * @param {string} id
 * @param {string | undefined} allowGreenArg --allow-green
 * @returns {number}
 */
function approveFeature(project, id, allowGreenArg) {
  const { spec } = loadSpec(project, id);
  requireItsBranch(project, id);
  requireCleanSpec(project, id, spec);
  requireSigningSetup(project);
  const waiting = extensionStates(project).find((e) => !e.ready);
  if (waiting) {
    throw new AcproofError(`${waiting.label} is ${waiting.state}: ${waiting.next}. A feature is approved only on top of it.`, EXIT.NEEDS_HUMAN);
  }

  const allowGreen = parseAllowGreen(allowGreenArg, spec);
  const files = filesToLock(project, id, spec);
  const missing = files.filter((f) => !project.exists(f));
  if (missing.length) throw new AcproofError(`files to lock do not exist yet: ${missing.join(', ')}`);
  const roots = requireRoots(project, spec);
  const tests = snapshotRoots(project, roots);

  const red = {};
  const unexpectedGreen = [];
  const broken = [];
  for (const ac of automatedAcs(spec)) {
    print(`Running ${ac.id}: ${ac.run}`);
    const r = project.run(ac.run);
    red[ac.id] = r.code;
    print(indent(tail(r.output, 15)), `→ exit ${r.code}`, '');
    if (r.code === 0 && !allowGreen.has(ac.id)) unexpectedGreen.push(ac.id);
    const why = r.timedOut ? 'it ran longer than commandTimeout in config.json and was stopped' : brokenTest(r.code);
    if (why) broken.push(`${ac.id}: exit ${r.code}, ${why}`);
  }
  if (broken.length) {
    warn(
      `Not approved: ${broken.length === 1 ? 'an AC test does' : 'AC tests do'} not run:`,
      ...broken.map((b) => `  - ${b}`),
      'This is the test or its setup failing, not the missing behaviour: a lock on it would send the agent',
      'implementing against a test that can never pass. Fix the test or install what it needs, then approve again.',
    );
    return EXIT.NOT_DONE;
  }
  if (unexpectedGreen.length) {
    warn(
      `Not approved: ${unexpectedGreen.join(', ')} already pass${unexpectedGreen.length === 1 ? 'es' : ''}.`,
      'A test that passes before the feature exists does not prove the feature.',
      'Fix the test, or, if the behaviour already exists on purpose (after a reopen, the feature is built), approve with:',
      `  acproof approve ${id} --allow-green ${unexpectedGreen.join(',')}`,
    );
    return EXIT.NOT_DONE;
  }

  // the gates run on every verification of every feature: one that runs this spec's red AC tests fails them all
  const failedGates = runGates(project).filter((g) => g.code !== 0);
  if (failedGates.length) {
    warn(
      `Not approved: with ${id}'s AC tests in place, ${failedGates.length === 1 ? 'a gate fails' : 'gates fail'}:`,
      ...failedGates.map((g) => `  - ${g.command} (exit ${g.code})`),
      'A gate must not run AC tests: acproof runs them (acproof verify this feature\'s, "regression" in config.json the done',
      'features\'). A gate that runs a red AC test fails every feature until this one is built. Narrow the gate to the',
      'build, lint and unit tests, or, if the base is broken, fix that first.',
    );
    return EXIT.NOT_DONE;
  }

  const after = snapshotRoots(project, roots);
  const touched = roots.filter((r) => JSON.stringify(after[r]) !== JSON.stringify(tests[r]));
  if (touched.length) {
    throw new AcproofError(`running the AC tests changed files under ${touched.join(', ')}: put test output in an ignored folder (.gitignore), so the approved roots are what gets committed.`);
  }

  const previous = readLock(project, id);
  writeLock(project, id, {
    feature: id,
    approvedBy: userName(project.root),
    approvedAt: new Date().toISOString(),
    files: Object.fromEntries(files.map((f) => [f, hashFile(project, f)])),
    tests,
    gates: [...project.config.gates],
    extensions: project.extensionNames,
    redExitCodes: red,
  });
  closeBuild(project, id);
  const f = project.feature(id);
  const commit = commitHuman(project, [f.spec, f.lock, f.progress, ...roots], `${previous ? 'Re-approve' : 'Approve'} ${id}`);
  print(
    `${previous ? 'Re-approved' : 'Approved'} ${id}: ${files.length} files locked in ${project.feature(id).lock}; test roots recorded: ${Object.keys(tests).join(', ')}.`,
    `Committed the spec, lock.json and the test roots as approved${commit ? ` in ${commit.slice(0, 12)}` : ''}.`,
  );
  return EXIT.OK;
}

/**
 * Why an exit code says the test did not run at all, rather than fail an assertion: the shell's codes for a command it
 * cannot find or execute, and a process killed by a signal. Null for an ordinary failure (or a pass).
 * @param {number} code
 * @returns {string | null}
 */
export function brokenTest(code) {
  if (code === 127) return 'a command was not found (a typo, or a runner that is not installed)';
  if (code === 126) return 'a command is not executable (permissions, or not a program)';
  if (code >= 128) return `it was killed by signal ${code - 128} (a crash, out of memory, or a timeout)`;
  return null;
}

/** --allow-green's AC ids (`all` or a list) as a Set; throws on an AC the spec does not have. */
function parseAllowGreen(value, spec) {
  if (!value) return new Set();
  if (value === 'all') return new Set(spec.acs.map((a) => a.id));
  const ids = value.split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = ids.filter((i) => !spec.acs.some((a) => a.id === i));
  if (unknown.length) throw new AcproofError(`--allow-green: no such AC: ${unknown.join(', ')}`);
  return new Set(ids);
}

/** The text indented by four spaces, under the command that printed it. */
function indent(text) {
  return text.split('\n').map((l) => `    ${l}`).join('\n');
}

// ── acproof reopen ───────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof reopen <id>: removes lock.json and the report and commits that; the feature is a draft again. */
export const reopen = {
  name: 'reopen',
  summary: 'Human only: unlock an approved spec so it can change',
  usage: 'acproof reopen <id>',
  description: [
    'Removes lock.json and the report, and commits that (signed, when .acproof/allowed_signers',
    'exists). The feature goes back to draft: change the spec and its tests, then acproof approve it again.',
    'The agent cannot run this command.',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    const f = project.feature(id);
    if (!project.exists(f.lock)) throw new AcproofError(`${id} is not approved; nothing to reopen.`);
    requireItsBranch(project, id);
    requireSigningSetup(project);
    for (const rel of [f.lock, f.report, f.reportMd]) rmSync(project.abs(rel), { force: true });
    recordWrites(project, [f.lock, f.report, f.reportMd], 'human');
    commitHuman(project, [f.lock, f.report, f.reportMd], `Reopen ${id}`);
    print(
      `Reopened ${id}: it is a draft again. Change the spec or its tests, then: acproof approve ${id}`,
      `(when ${id} is already built, its AC tests may pass: add --allow-green with the ACs that pass).`,
    );
    return EXIT.OK;
  },
};

// ── acproof signoff ──────────────────────────────────────────────────────────────────────────────────────────────────

/** acproof signoff <id> <AC-NN>: records the human's sign-off in the report and commits it. */
export const signoff = {
  name: 'signoff',
  summary: 'Human only: sign off an AC the report marks needs-human',
  usage: 'acproof signoff <id> <AC-NN> --note "<what you checked>"',
  description: [
    'For manual ACs (real device, payment, third-party login) and evaluator questions.',
    'Only for the verified commit: check the app built from exactly that code.',
    'Commits the report (signed, when .acproof/allowed_signers exists).',
    'The agent cannot run this command (the hook blocks it).',
  ],
  options: {
    note: { type: 'string', description: 'what you checked and saw (required)' },
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    const acId = positionals[1];
    if (!acId) throw new AcproofError(`an AC id is needed. Usage: ${this.usage}`, EXIT.USAGE);
    if (!values.note?.trim()) throw new AcproofError('--note is required: say what you checked.', EXIT.USAGE);

    const { state, reasons } = featureState(project, id, { strict: true });
    if (state !== 'needs-human') {
      throw new AcproofError(`${id} is ${state}, not needs-human.${reasons.length ? `\n  - ${reasons.join('\n  - ')}` : ''}`);
    }
    const report = readReport(project, id);
    const ac = report.acs.find((a) => a.id === acId);
    if (!ac) throw new AcproofError(`${acId} is not in the report.`);
    if (ac.verdict !== 'needs-human') throw new AcproofError(`${acId} is ${ac.verdict}; only needs-human can be signed off.`);

    requireSigningSetup(project);
    report.signoffs = { ...report.signoffs, [acId]: { by: userName(project.root), at: new Date().toISOString(), note: values.note.trim() } };
    writeReport(project, id, report, 'human');
    const f = project.feature(id);
    const commit = commitHuman(project, [f.report, f.reportMd], `Sign off ${id} ${acId}`);

    const after = featureState(project, id, { strict: true }).state;
    print(`Signed off ${id} ${acId}${commit ? ` in ${commit.slice(0, 12)}` : ''}. ${id}: ${after}`);
    return exitCodeFor(after);
  },
};

// ── acproof overrule ─────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * acproof overrule <id> <AC-NN> --verdict pass|fail --note "...": records that a human found the evaluator's verdict
 * wrong, in calibration.json, and commits it; every later evaluator reads it (acproof notes evaluator). --retire takes
 * the AC's overrules back. Changes no verdict and no state.
 */
export const overrule = {
  name: 'overrule',
  summary: 'Human only: record an evaluator verdict you found wrong, for every later evaluator to learn from',
  usage: 'acproof overrule <id> <AC-NN> --verdict <pass|fail> --note "<what you saw>"  |  acproof overrule <id> <AC-NN> --retire --note "<why>"',
  description: [
    'For an AC the evaluator judged in the committed report, when you found its verdict wrong: it passed',
    'behaviour that does not work, or failed behaviour that does. Appends the evaluator\'s verdict and reason,',
    'yours and your note to .acproof/calibration.json and commits it (signed, when',
    '.acproof/allowed_signers exists). Every later evaluator gets the overrules as examples',
    '(acproof notes evaluator), so write the note as what the evaluator should have checked.',
    'It changes no verdict: the report and the feature\'s state stay as they are. To have the code fixed, ask',
    'for changes in the PR; if the AC test passes while the behaviour is wrong, the test does not prove the',
    'AC: acproof reopen <id>.',
    '--retire: the AC\'s overrules are no longer shown (a lesson moved into the plugin\'s evaluator, or one',
    'that no longer holds). The records stay in the file; acproof check fails a branch that changes or drops one.',
    'The agent cannot run this command (the hook blocks it).',
  ],
  options: {
    verdict: { type: 'string', description: 'the verdict the evaluator should have given: pass or fail' },
    note: { type: 'string', description: 'what you checked and saw, or with --retire why (required)' },
    retire: { type: 'boolean', description: 'stop showing this AC\'s overrules to the evaluator' },
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    const acId = positionals[1];
    if (!acId) throw new AcproofError(`an AC id is needed. Usage: ${this.usage}`, EXIT.USAGE);
    const note = values.note?.trim();
    if (!note) throw new AcproofError(`--note is required: ${values.retire ? 'say why' : 'say what you checked and saw'}.`, EXIT.USAGE);
    if (values.retire && values.verdict) throw new AcproofError('--retire takes no --verdict.', EXIT.USAGE);
    if (!values.retire && !['pass', 'fail'].includes(values.verdict)) throw new AcproofError('--verdict pass or --verdict fail is needed.', EXIT.USAGE);
    const at = new Date().toISOString();
    const by = userName(project.root);

    if (values.retire) {
      if (!activeOverrules(readCalibration(project)).some((r) => r.feature === id && r.ac === acId)) {
        throw new AcproofError(`${id} ${acId} has no overrule the evaluator is shown; nothing to retire.`);
      }
      requireSigningSetup(project);
      appendRecord(project, { kind: 'retire', feature: id, ac: acId, note, by, at });
      const commit = commitHuman(project, [CALIBRATION], `Retire the overrules of ${id} ${acId}`);
      print(`Retired the overrules of ${id} ${acId}${commit ? ` in ${commit.slice(0, 12)}` : ''}: the evaluator no longer gets them.`);
      return EXIT.OK;
    }

    const f = project.feature(id);
    if (dirtyPaths(project.root).some((p) => p === f.report)) throw new AcproofError(`${f.report} is not committed: overrule a verdict of a committed report.`);
    const report = readReport(project, id);
    if (!report) throw new AcproofError(`${id} has no report; nothing to overrule.`);
    if (!report.evaluator?.ran) throw new AcproofError(`the evaluator has not judged ${id}'s report (acproof verify, then the evaluator); nothing to overrule.`);
    const ac = report.acs.find((a) => a.id === acId);
    if (!ac) throw new AcproofError(`${acId} is not in ${id}'s report.`);
    if (ac.type === 'manual') throw new AcproofError(`${acId} is manual: its verdict is a human's (acproof signoff), not the evaluator's.`);
    if (ac.code !== 0) throw new AcproofError(`${acId}'s test failed (exit ${ac.code}): that verdict is the test's, not the evaluator's.`);
    if (ac.verdict === values.verdict) throw new AcproofError(`the evaluator already said ${ac.verdict} for ${acId}; nothing to overrule.`);

    requireSigningSetup(project);
    appendRecord(project, {
      kind: 'overrule',
      feature: id,
      ac: acId,
      title: ac.title,
      type: ac.type,
      commit: report.commit,
      evaluator: { verdict: ac.verdict, reason: ac.reason, at: report.evaluator.at ?? null },
      human: { verdict: values.verdict, note },
      by,
      at,
    });
    const commit = commitHuman(project, [CALIBRATION], `Overrule ${id} ${acId}: ${ac.verdict} → ${values.verdict}`);
    print(
      `Recorded${commit ? ` in ${commit.slice(0, 12)}` : ''}: the evaluator said ${ac.verdict} for ${id} ${acId}, you found ${values.verdict}.`,
      'Every later evaluator gets it as an example (acproof notes evaluator). The report and the state are unchanged:',
      values.verdict === 'fail'
        ? `ask for the fix in the PR; if ${acId}'s test passes while the behaviour is wrong, the test does not prove it: acproof reopen ${id}.`
        : `an AC the evaluator failed stays failed until acproof verify and the evaluator run again.`,
    );
    return EXIT.OK;
  },
};
