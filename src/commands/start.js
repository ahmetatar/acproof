import { EXIT, FwError } from '../lib/errors.js';
import { BRANCH_ACTION, switchToFeature } from '../lib/git.js';
import { loadPlan, requireFeatureId } from '../lib/load.js';
import { bullets, print } from '../lib/output.js';
import { loadProject } from '../lib/project.js';
import { NEXT_ACTION, featureState } from '../lib/state.js';

export default {
  name: 'start',
  summary: "Switch to a feature's branch (creating it from the base) and say what it needs",
  usage: 'fw start <id>',
  description: [
    'One feature is built on one branch, feature/<id> (featureBranch in config.json): the spec, the',
    'build and the PR share it, and the Stop hook keeps the agent working only there.',
    'Switches to it, or creates it from the base branch. fw new does the same for a new feature.',
    'Uncommitted changes come along, as with git switch; git refuses when they would be overwritten.',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    const planned = loadPlan(project)?.features.some((f) => f.id === id);
    if (!planned && !project.featureIds().includes(id)) throw new FwError(`${id} is neither in ${project.planPath} nor a feature with a spec.`);

    const { branch, action } = switchToFeature(project, id);
    print(`${BRANCH_ACTION[action]} ${branch}.`);
    const { state, reasons } = featureState(project, id, { strict: true });
    print(`${id}: ${state.toUpperCase()}`, ...bullets(reasons));
    if (state !== 'done') print(`Next: ${NEXT_ACTION[state].replaceAll('<id>', id)}`);
    return EXIT.OK;
  },
};
