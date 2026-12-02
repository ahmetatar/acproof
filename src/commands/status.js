import { designState } from '../lib/design.js';
import { EXIT } from '../lib/errors.js';
import { loadPlan } from '../lib/load.js';
import { bullets, print, printJson, table } from '../lib/output.js';
import { buildOrder } from '../lib/plan.js';
import { loadProject } from '../lib/project.js';
import { NEXT_ACTION, exitCodeFor, featureState } from '../lib/state.js';

export default {
  name: 'status',
  summary: 'Is the feature done? Exit 0 only when it is: use it as a /goal condition',
  usage: 'fw status [<id>] [--json]',
  description: [
    'With an id: done only when every AC passed in a report for exactly the code in the',
    'working tree (only report files may differ), made against the current approval.',
    'Without an id: every feature in the plan (or every spec) and whether all are done,',
    'and the design system\'s state when there is one (fw design status).',
    '',
    'Exit codes:',
    '  0  done',
    '  1  not done: the agent can move it on (implement, fix, verify again)',
    '  2  needs a human: write or approve the spec, or sign off a manual check',
  ],
  options: {
    json: { type: 'boolean', description: 'print machine-readable output' },
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    return positionals[0] ? one(project, positionals[0], values.json) : all(project, values.json);
  },
};

function one(project, id, json) {
  const { state, reasons } = featureState(project, id, { strict: true });
  const code = exitCodeFor(state);
  if (json) {
    printJson({ id, state, done: state === 'done', reasons, next: NEXT_ACTION[state].replaceAll('<id>', id) });
    return code;
  }
  print(`${id}: ${state.toUpperCase()}`, ...bullets(reasons));
  if (state !== 'done') print(`Next: ${NEXT_ACTION[state].replaceAll('<id>', id)}`);
  return code;
}

function all(project, json) {
  const plan = loadPlan(project);
  const ids = plan ? buildOrder(plan).map((f) => f.id) : project.featureIds();
  const rows = ids.map((id) => ({ id, ...featureState(project, id) }));
  const design = designState(project);
  const code = rows.every((r) => r.state === 'done')
    ? EXIT.OK
    : rows.some((r) => exitCodeFor(r.state) === EXIT.NOT_DONE) ? EXIT.NOT_DONE : EXIT.NEEDS_HUMAN;
  if (json) {
    printJson({ done: code === EXIT.OK, ...(design ? { design: design.state } : {}), features: rows });
    return code;
  }
  if (design) print(`Design system: ${design.state}`, '');
  if (rows.length === 0) {
    print('No features yet.');
    return EXIT.OK;
  }
  print(...table([['FEATURE', 'STATE'], ...rows.map((r) => [r.id, r.state])]));
  print('', code === EXIT.OK ? 'All done.' : `${rows.filter((r) => r.state === 'done').length}/${rows.length} done.`);
  return code;
}
