import { EXIT } from '../lib/errors.js';
import { runGates } from '../lib/gates.js';
import { bullets, print, warn } from '../lib/output.js';
import { CONFIG_FILE, loadProject } from '../lib/project.js';
import { readReport } from '../lib/report.js';
import { runShell, tail } from '../lib/run.js';
import { readLock } from '../lib/lock.js';
import { restoreTests, withApprovedTests } from '../lib/testroots.js';

export default {
  name: 'gates',
  summary: 'Run the gates; with an id, also the AC tests that passed in its last report',
  usage: 'fw gates [<id>]',
  description: [
    `Runs every gate in ${CONFIG_FILE} (and fw design lint, with a design system) on the working tree.`,
    'With an id, also re-runs the AC tests that passed in the feature\'s last report: start a session',
    'with it, to find what is already broken before new work. Like fw verify, it runs them with',
    'the test roots as approved. Writes no report; fw verify does.',
    'Without an id it fails when no gates are set: setup is not done.',
  ],
  options: {},
  run({ positionals, cwd }) {
    const project = loadProject(cwd);
    const id = positionals[0];
    if (restoreTests(project)) print('Restored the test roots an interrupted run left swapped.');
    if (!id && project.config.gates.length === 0 && !project.designDir) {
      warn(`No gates in ${CONFIG_FILE}: add the build, lint and unit test commands.`);
      return EXIT.NOT_DONE;
    }
    const failed = runGates(project).filter((g) => g.code !== 0);

    if (id) {
      const report = readReport(project, id);
      const passed = (report?.acs ?? []).filter((ac) => ac.run && ac.code === 0);
      if (!report) print(`  ${id} has no report yet: no AC tests to re-run.`);
      const lock = passed.length ? readLock(project, id) : null;
      if (lock) {
        withApprovedTests(project, id, lock, () => {
          for (const ac of passed) {
            const r = runShell(ac.run, { cwd: project.root });
            print(`  test  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${ac.id}  ${ac.run}`);
            if (r.code !== 0) failed.push({ command: `${ac.id}: ${ac.run}`, code: r.code, output: tail(r.output) });
          }
        });
      }
    }

    if (failed.length) {
      warn('Failed:', ...bullets(failed.map((f) => `${f.command} (exit ${f.code})${f.output ? `\n${f.output}` : ''}`)));
      return EXIT.NOT_DONE;
    }
    print('All passed.');
    return EXIT.OK;
  },
};
