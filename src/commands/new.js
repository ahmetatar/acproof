import { mkdirSync, writeFileSync } from 'node:fs';
import { EXIT, FwError } from '../lib/errors.js';
import { BRANCH_ACTION, switchToFeature } from '../lib/git.js';
import { loadPlan, requireFeatureId } from '../lib/load.js';
import { print } from '../lib/output.js';
import { ID_PATTERN } from '../lib/plan.js';
import { loadProject } from '../lib/project.js';
import { renderTemplate } from '../lib/templates.js';

export default {
  name: 'new',
  summary: 'Switch to the feature branch and create spec.md, tasks.md and progress.md',
  usage: 'fw new <id> [--title <title>]',
  description: [
    'With a PLAN.md, the id must be a feature in it; the title comes from the plan.',
    'First switches to the feature\'s branch, feature/<id>, creating it from the base (as fw start):',
    'the spec, the build and the PR share that branch.',
  ],
  options: {
    title: { type: 'string', description: 'feature title (default: from the plan, else the id)' },
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    if (!ID_PATTERN.test(id)) throw new FwError(`"${id}" is not a valid id: use lowercase letters, digits and dashes.`);

    const plan = loadPlan(project);
    const planned = plan?.features.find((f) => f.id === id);
    if (plan && !planned) throw new FwError(`${id} is not in ${project.planPath}. Add it to the plan first.`);

    const f = project.feature(id);
    if (project.exists(f.spec)) throw new FwError(`${f.spec} already exists.`);

    const { branch, action } = switchToFeature(project, id);
    print(`${BRANCH_ACTION[action]} ${branch}.`);
    if (project.exists(f.spec)) throw new FwError(`${f.spec} already exists on ${branch}.`);

    const vars = { id, title: values.title || planned?.title || id, scope: planned?.scope || '' };
    mkdirSync(project.abs(f.dir), { recursive: true });
    writeFileSync(project.abs(f.spec), renderTemplate('feature/spec.md', vars));
    for (const [rel, name] of [[f.tasks, 'tasks.md'], [f.progress, 'progress.md']]) {
      if (!project.exists(rel)) writeFileSync(project.abs(rel), renderTemplate(`feature/${name}`, vars));
    }

    print(`Created ${f.spec}, ${f.tasks} and ${f.progress}.`, `Fill the spec and write the AC tests, then: fw lint ${id}`);
    return EXIT.OK;
  },
};
