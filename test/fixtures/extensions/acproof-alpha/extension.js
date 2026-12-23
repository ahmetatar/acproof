// A test extension: notes for the evaluator, a setup step, a stop hook that holds the agent while .git/alpha-hold exists,
// what it owes for a feature of a phase run while .git/alpha-owes-<id> exists, a wait while .git/alpha-wait exists, and
// what it wants after a phase run while .git/alpha-ended (written at its end while .git/alpha-follows exists) exists.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
  phaseEnd: (project, { features }) => existsSync(join(project.root, '.git/alpha-follows')) && writeFileSync(join(project.root, '.git/alpha-ended'), features.map((f) => `${f.id} on ${f.branch}`).join(', ')),
  pending: (project) => (existsSync(join(project.root, '.git/alpha-ended')) ? `ALPHA WANTS ${readFileSync(join(project.root, '.git/alpha-ended'), 'utf8')}` : null),
  waiting: (project) => (existsSync(join(project.root, '.git/alpha-wait')) ? 'alpha waits' : null),
});
