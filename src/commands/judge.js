import { readFileSync } from 'node:fs';
import { EXIT, FwError } from '../lib/errors.js';
import { judgeAc, parseVerdicts } from '../lib/evaluator.js';
import { requireFeatureId } from '../lib/load.js';
import { bullets, print, warn } from '../lib/output.js';
import { loadProject } from '../lib/project.js';
import { readReport, writeReport } from '../lib/report.js';
import { exitCodeFor, featureState } from '../lib/state.js';

export default {
  name: 'judge',
  summary: 'Evaluator only: record the verdict on each AC in the report',
  usage: 'fw judge <id>   (verdicts as JSON on stdin)',
  description: [
    'Reads { "verdicts": [{ "ac": "AC-01", "verdict": "pass|fail|needs-human", "reason": "..." }] }',
    'on stdin and records it in the report fw verify wrote for this commit.',
    'Only the feature-workflow:evaluator agent runs it (the hook blocks everyone else).',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    const before = featureState(project, id, { strict: true });
    if (before.state !== 'unevaluated') {
      throw new FwError(`${id} is ${before.state}, not waiting for the evaluator.${before.reasons.length ? `\n${bullets(before.reasons).join('\n')}` : ''}`);
    }
    const verdicts = parseVerdicts(readFileSync(0, 'utf8'));

    const report = readReport(project, id);
    const unknown = [...verdicts.keys()].filter((ac) => !report.acs.some((a) => a.id === ac));
    if (unknown.length) {
      throw new FwError(`no such AC in ${id}: ${unknown.join(', ')}. The ACs: ${report.acs.map((a) => a.id).join(', ')}.`);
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
