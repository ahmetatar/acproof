import { EXIT } from '../lib/errors.js';
import { loadSpec, specErrors } from '../lib/load.js';
import { bullets, print, warn } from '../lib/output.js';
import { parsePlan, validatePlan } from '../lib/plan.js';
import { loadProject } from '../lib/project.js';

export default {
  name: 'lint',
  summary: 'Check the structure of PLAN.md and feature specs',
  usage: 'fw lint [<id>...]',
  description: [
    'Without ids: PLAN.md and every feature that has a spec.md.',
    'Checks structure only (fields, Given/When/Then, test paths). Whether the criteria are good is a review job.',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = loadProject(cwd);
    const problems = [];

    if (positionals.length === 0) {
      const text = project.read(project.planPath);
      if (text != null) problems.push(...validatePlan(parsePlan(text)).map((e) => `${project.planPath}: ${e}`));
    }
    const ids = positionals.length ? positionals : project.featureIds();
    for (const id of ids) {
      try {
        const { spec } = loadSpec(project, id);
        problems.push(...specErrors(project, id, spec).map((e) => `${id}: ${e}`));
      } catch (e) {
        problems.push(`${id}: ${e.message}`);
      }
    }

    if (problems.length) {
      warn('Problems:', ...bullets(problems));
      return EXIT.NOT_DONE;
    }
    print(`Clean (${ids.length} feature${ids.length === 1 ? '' : 's'}).`);
    return EXIT.OK;
  },
};
