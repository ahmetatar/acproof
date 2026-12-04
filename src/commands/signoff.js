import { EXIT, FwError } from '../lib/errors.js';
import { userName } from '../lib/git.js';
import { requireFeatureId } from '../lib/load.js';
import { print } from '../lib/output.js';
import { loadProject } from '../lib/project.js';
import { commitHuman, requireSigningSetup } from '../lib/signing.js';
import { readReport, writeReport } from '../lib/report.js';
import { exitCodeFor, featureState } from '../lib/state.js';

export default {
  name: 'signoff',
  summary: 'Human only: sign off an AC the report marks needs-human',
  usage: 'fw signoff <id> <AC-NN> --note "<what you checked>"',
  description: [
    'For manual ACs (real device, payment, third-party login) and evaluator questions.',
    'Only for the verified commit: check the app built from exactly that code.',
    'Commits the report (signed, when .feature-workflow/allowed_signers exists).',
    'The agent cannot run this command (the hook blocks it).',
  ],
  options: {
    note: { type: 'string', description: 'what you checked and saw (required)' },
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    const acId = positionals[1];
    if (!acId) throw new FwError(`an AC id is needed. Usage: ${this.usage}`, EXIT.USAGE);
    if (!values.note?.trim()) throw new FwError('--note is required: say what you checked.', EXIT.USAGE);

    const { state, reasons } = featureState(project, id, { strict: true });
    if (state !== 'needs-human') {
      throw new FwError(`${id} is ${state}, not needs-human.${reasons.length ? `\n  - ${reasons.join('\n  - ')}` : ''}`);
    }
    const report = readReport(project, id);
    const ac = report.acs.find((a) => a.id === acId);
    if (!ac) throw new FwError(`${acId} is not in the report.`);
    if (ac.verdict !== 'needs-human') throw new FwError(`${acId} is ${ac.verdict}; only needs-human can be signed off.`);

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
