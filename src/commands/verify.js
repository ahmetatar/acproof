import { designLint, designState } from '../lib/design.js';
import { EXIT, FwError } from '../lib/errors.js';
import { dirtyPaths, head } from '../lib/git.js';
import { loadSpec, requireCleanSpec, requireFeatureId } from '../lib/load.js';
import { lockHash, lockProblems, readLock } from '../lib/lock.js';
import { bullets, print, warn } from '../lib/output.js';
import { loadProject } from '../lib/project.js';
import { writeReport } from '../lib/report.js';
import { runShell, tail } from '../lib/run.js';
import { exitCodeFor, featureState } from '../lib/state.js';

export default {
  name: 'verify',
  summary: 'Run the gates and AC tests on this commit; write the report for the evaluator',
  usage: 'fw verify <id>',
  description: [
    'Needs an approved spec, intact locked files and a clean working tree (commit first).',
    '  1. runs the gates from config.json (and fw design lint, with a design system) and every',
    '     automated AC test, on this commit;',
    '  2. writes report.json and report.md for this commit;',
    '  3. if they pass, the feature is unevaluated: start the feature-workflow:evaluator agent.',
    '     It checks each test against its Given/When/Then, drives the app as REFERENCES.md says,',
    '     and records its verdicts with fw judge. The agent that built it never writes them.',
    'Exit code as in fw status.',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);

    const f = project.feature(id);
    const { spec } = loadSpec(project, id);
    requireCleanSpec(project, id, spec);
    const lock = readLock(project, id);
    if (!lock) throw new FwError(`${id} is not approved yet (no lock.json). A human runs: fw approve ${id}`, EXIT.NEEDS_HUMAN);
    const broken = lockProblems(project, lock);
    const design = designState(project);
    if (design?.state === 'lock-broken') broken.push(...design.reasons);
    if (broken.length) throw new FwError(`locked files changed:\n${bullets(broken).join('\n')}\nRestore them; only a human can change the spec (fw reopen).`);

    const reportFiles = new Set([f.report, f.reportMd]);
    const dirty = dirtyPaths(project.root).filter((p) => !reportFiles.has(p));
    if (dirty.length) throw new FwError(`commit your work first; uncommitted:\n${bullets(dirty).join('\n')}`);

    const commit = head(project.root);
    print(`Verifying ${id} at ${commit.slice(0, 12)}`);

    const gates = project.config.gates.map((command) => {
      const r = runShell(command, { cwd: project.root });
      print(`  gate  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${command}`);
      return { command, code: r.code, output: r.code === 0 ? '' : tail(r.output) };
    });
    if (project.designDir) {
      const { problems } = designLint(project);
      print(`  gate  ${problems.length ? 'FAIL' : 'ok  '}  fw design lint`);
      gates.push({ command: 'fw design lint', code: problems.length ? 1 : 0, output: tail(problems.join('\n')) });
    }

    const results = spec.acs.map((ac) => {
      if (ac.type === 'manual') return { ...pick(ac), run: null, code: null, output: '' };
      const r = runShell(ac.run, { cwd: project.root });
      print(`  test  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${ac.id}  ${ac.run}`);
      return { ...pick(ac), run: ac.run, code: r.code, output: tail(r.output) };
    });

    const testsPass = gates.every((g) => g.code === 0) && results.every((r) => r.code === null || r.code === 0);
    const acs = results.map((r) => ({ ...r, ...firstVerdict(r, testsPass) }));
    writeReport(project, id, {
      feature: id,
      commit,
      lockHash: lockHash(project, id),
      createdAt: new Date().toISOString(),
      gates,
      acs,
      signoffs: {},
      evaluator: testsPass ? { ran: false, pending: true } : { ran: false, skipped: 'gates or AC tests failed' },
    });

    for (const ac of acs) print(`  ${ac.verdict.padEnd(11)} ${ac.id}  ${ac.reason}`);
    const { state, reasons } = featureState(project, id, { strict: true });
    print('', `${id}: ${state}`, ...bullets(reasons));
    print(`Report: ${f.reportMd}.`);
    if (state === 'unevaluated') print(`Next: start the feature-workflow:evaluator agent with "Evaluate ${id}". Do not judge it yourself.`);
    else print('Commit report.json and report.md.');
    if (state !== 'done') warn(`Not done: ${state}.`);
    return exitCodeFor(state);
  },
};

function pick(ac) {
  return { id: ac.id, title: ac.title, type: ac.type, tests: ac.tests };
}

/** Before the evaluator: a failed test fails; with every test passing, the evaluator decides. */
function firstVerdict(result, testsPass) {
  if (result.code !== null && result.code !== 0) return { verdict: 'fail', reason: `test exited ${result.code}` };
  if (!testsPass) return { verdict: 'fail', reason: 'not evaluated: a gate or another AC test failed' };
  return { verdict: 'pending', reason: 'waiting for the evaluator' };
}
