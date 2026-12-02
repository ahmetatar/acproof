import { DESIGN_NEXT, designState } from '../lib/design.js';
import { EXIT } from '../lib/errors.js';
import { loadPlan } from '../lib/load.js';
import { bullets, print, printJson, table } from '../lib/output.js';
import { buildOrder } from '../lib/plan.js';
import { loadProject } from '../lib/project.js';
import { NEXT_ACTION, featureState } from '../lib/state.js';

/** Features that can be worked on now: not done, with every dependency done. */
export function nextFeatures(project) {
  const plan = loadPlan(project);
  if (!plan) return [];
  const states = new Map(plan.features.map((f) => [f.id, featureState(project, f.id).state]));
  return buildOrder(plan)
    .filter((f) => states.get(f.id) !== 'done' && f.dependsOn.every((d) => states.get(d) === 'done'))
    .map((f) => ({ id: f.id, title: f.title, state: states.get(f.id), action: NEXT_ACTION[states.get(f.id)].replaceAll('<id>', f.id) }));
}

export default {
  name: 'next',
  summary: 'List the features that can be worked on now, and what each needs',
  usage: 'fw next [--json]',
  description: [
    'A feature is ready when every feature it depends on is done.',
    'Features listed together do not depend on each other and can be built in parallel.',
    'With a design system that is not approved yet, it says so first: features wait for it.',
  ],
  options: {
    json: { type: 'boolean', description: 'print machine-readable output' },
  },
  run({ values, cwd }) {
    const project = loadProject(cwd);
    const next = nextFeatures(project);
    const design = designState(project);
    if (values.json) {
      printJson(next);
      return EXIT.OK;
    }
    if (design && design.state !== 'approved') {
      print(`Design system: ${design.state}. ${DESIGN_NEXT[design.state]}`, ...bullets(design.reasons), 'Features are approved only on top of an approved design system.', '');
    }
    if (next.length === 0) {
      print(loadPlan(project) ? 'Nothing to do: every feature in the plan is done.' : `No features in ${project.planPath} yet.`);
      return EXIT.OK;
    }
    print(...table([['FEATURE', 'STATE', 'NEXT'], ...next.map((f) => [f.id, f.state, f.action])]));
    return EXIT.OK;
  },
};
