import { EXIT } from '../lib/errors.js';
import { bullets, print, printJson, table, warn } from '../lib/output.js';
import { buildOrder, parsePlan, validatePlan } from '../lib/plan.js';
import { loadProject } from '../lib/project.js';
import { featureState } from '../lib/state.js';

export default {
  name: 'plan',
  summary: 'Check PLAN.md and show the build order with each feature\'s state',
  usage: 'fw plan [--json]',
  description: [
    'Checks ids, dependencies and cycles, then lists the features dependencies first.',
    'Exits 1 when the plan has problems.',
  ],
  options: {
    json: { type: 'boolean', description: 'print machine-readable output' },
  },
  run({ values, cwd }) {
    const project = loadProject(cwd);
    const text = project.read(project.planPath);
    if (text == null) {
      warn(`no ${project.planPath}. Run: fw init`);
      return EXIT.NOT_DONE;
    }
    const plan = parsePlan(text);
    const errors = validatePlan(plan);
    if (errors.length) {
      warn(`${project.planPath} has problems:`, ...bullets(errors));
      return EXIT.NOT_DONE;
    }
    const rows = buildOrder(plan).map((f) => ({ ...f, state: featureState(project, f.id).state }));
    if (values.json) {
      printJson(rows);
      return EXIT.OK;
    }
    if (rows.length === 0) {
      print(`${project.planPath} lists no features yet (## <id>: <title>).`);
      return EXIT.OK;
    }
    print(...table([
      ['#', 'FEATURE', 'STATE', 'DEPENDS ON'],
      ...rows.map((f, i) => [i + 1, f.id, f.state, f.dependsOn.join(', ') || '—']),
    ]));
    return EXIT.OK;
  },
};
