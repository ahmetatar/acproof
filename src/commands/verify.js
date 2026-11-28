import { EXIT, FwError } from '../lib/errors.js';
import { buildPrompt, runEvaluator } from '../lib/evaluator.js';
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
  summary: 'Run the gates and AC tests, then the independent evaluator; write the report',
  usage: 'fw verify <id>',
  description: [
    'Needs an approved spec, intact locked files and a clean working tree (commit first).',
    '  1. runs the gates from config.json and every automated AC test, on this commit;',
    '  2. if they pass, starts the evaluator: a separate Claude session that reads the spec,',
    '     checks each test against its Given/When/Then and drives the app as REFERENCES.md says;',
    '  3. writes report.json and report.md for this commit.',
    'The agent never writes the verdict. Exit code as in fw status.',
    'The evaluator can take a while: run it in the background when a tool call has a time limit.',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    if (process.env.FW_EVALUATOR) throw new FwError('fw verify cannot run inside the evaluator.');

    const f = project.feature(id);
    const { text: specText, spec } = loadSpec(project, id);
    requireCleanSpec(project, id, spec);
    const lock = readLock(project, id);
    if (!lock) throw new FwError(`${id} is not approved yet (no lock.json). A human runs: fw approve ${id}`, EXIT.NEEDS_HUMAN);
    const broken = lockProblems(project, lock);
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

    const results = spec.acs.map((ac) => {
      if (ac.type === 'manual') return { ...pick(ac), run: null, code: null, output: '' };
      const r = runShell(ac.run, { cwd: project.root });
      print(`  test  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${ac.id}  ${ac.run}`);
      return { ...pick(ac), run: ac.run, code: r.code, output: tail(r.output) };
    });

    const testsPass = gates.every((g) => g.code === 0) && results.every((r) => r.code === null || r.code === 0);
    let verdicts = new Map();
    let evaluator = { ran: false, skipped: 'gates or AC tests failed' };
    if (testsPass) {
      print('  evaluator running…');
      const prompt = buildPrompt({ id, specText, referencesText: project.read(project.referencesPath), results });
      const r = runEvaluator(project, prompt);
      verdicts = r.verdicts;
      evaluator = { ran: true, durationMs: r.durationMs };
    }

    const acs = results.map((r) => ({ ...r, ...judge(r, verdicts, testsPass) }));
    writeReport(project, id, {
      feature: id,
      commit,
      lockHash: lockHash(project, id),
      createdAt: new Date().toISOString(),
      gates,
      acs,
      signoffs: {},
      evaluator,
    });

    for (const ac of acs) print(`  ${ac.verdict.padEnd(11)} ${ac.id}  ${ac.reason}`);
    const { state, reasons } = featureState(project, id, { strict: true });
    print('', `${id}: ${state}`, ...bullets(reasons));
    print(`Report: ${f.reportMd}. Commit report.json and report.md.`);
    if (state !== 'done') warn(`Not done: ${state}.`);
    return exitCodeFor(state);
  },
};

function pick(ac) {
  return { id: ac.id, title: ac.title, type: ac.type, tests: ac.tests };
}

/** The verdict for one AC: a failed test fails; a manual AC always needs a human; otherwise the evaluator decides. */
function judge(result, verdicts, testsPass) {
  if (result.code !== null && result.code !== 0) return { verdict: 'fail', reason: `test exited ${result.code}` };
  if (!testsPass) return { verdict: 'fail', reason: 'not evaluated: a gate or another AC test failed' };
  const v = verdicts.get(result.id);
  if (result.type === 'manual') {
    return { verdict: v?.verdict === 'fail' ? 'fail' : 'needs-human', reason: v?.reason || 'manual check' };
  }
  if (!v) return { verdict: 'fail', reason: 'the evaluator gave no verdict for this AC' };
  return v;
}
