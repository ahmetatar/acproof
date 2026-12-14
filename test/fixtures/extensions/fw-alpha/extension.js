// A test extension: notes for the evaluator, a setup step, and a stop hook that holds the agent while .git/alpha-hold exists.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const api = 1;

export default () => ({
  name: 'alpha',
  summary: 'the alpha test extension',
  notes: { evaluator: 'Alpha: check the alpha thing.' },
  onAdd: () => ['alpha set up'],
  stop: (project, { id, session, done }) =>
    (existsSync(join(project.root, '.git/alpha-hold')) ? `ALPHA HOLDS ${id} (session ${session}, done ${done})` : null),
});
