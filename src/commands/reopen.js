import { rmSync } from 'node:fs';
import { EXIT, FwError } from '../lib/errors.js';
import { requireFeatureId } from '../lib/load.js';
import { print } from '../lib/output.js';
import { loadProject } from '../lib/project.js';

export default {
  name: 'reopen',
  summary: 'Human only: unlock an approved spec so it can change',
  usage: 'fw reopen <id>',
  description: [
    'Removes lock.json and the report. The feature goes back to draft: change the spec',
    'and its tests, then fw approve it again. The agent cannot run this command.',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    const f = project.feature(id);
    if (!project.exists(f.lock)) throw new FwError(`${id} is not approved; nothing to reopen.`);
    for (const rel of [f.lock, f.report, f.reportMd]) rmSync(project.abs(rel), { force: true });
    print(`Reopened ${id}: it is a draft again. Change the spec, then: fw approve ${id}`);
    return EXIT.OK;
  },
};
