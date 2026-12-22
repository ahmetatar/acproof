// A test extension: notes for the evaluator, a setup step, a stop hook that holds the agent while .git/alpha-hold exists,
// what it owes for a feature of a phase run while .git/alpha-owes-<id> exists, and a wait while .git/alpha-wait exists.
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
  phaseStop: (project, { id, branch }) => (existsSync(join(project.root, `.git/alpha-owes-${id}`)) ? `ALPHA OWES ${id} on ${branch}` : null),
  waiting: (project) => (existsSync(join(project.root, '.git/alpha-wait')) ? 'alpha waits' : null),
});
