import { EXIT } from '../lib/errors.js';
import { changedBetween, showFile } from '../lib/git.js';
import { lockProblems, readLock } from '../lib/lock.js';
import { bullets, print, warn } from '../lib/output.js';
import { loadProject } from '../lib/project.js';

export default {
  name: 'check',
  summary: 'CI check: locked files are intact, and no branch re-locks a spec next to code',
  usage: 'fw check [<id>...] [--against <base-ref>]',
  description: [
    'Every locked file must match the hash in its lock.json.',
    'With --against (CI on a pull request): a branch that adds or changes a lock.json may only',
    'change feature folders and locked test files. Done criteria change in their own PR,',
    'never next to the code they judge.',
  ],
  options: {
    against: { type: 'string', description: 'base ref to compare the branch with, e.g. origin/main' },
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    const ids = positionals.length ? positionals : project.featureIds();
    const problems = [];
    const locks = new Map();

    for (const id of ids) {
      const lock = readLock(project, id);
      if (!lock) continue;
      locks.set(id, lock);
      problems.push(...lockProblems(project, lock).map((p) => `${id}: ${p}`));
    }

    if (values.against) problems.push(...relockProblems(project, values.against, ids, locks));

    if (problems.length) {
      warn('fw check failed:', ...bullets(problems));
      return EXIT.NOT_DONE;
    }
    print(`fw check: ${locks.size} locked feature${locks.size === 1 ? '' : 's'} intact.`);
    return EXIT.OK;
  },
};

/** A lock added, changed or removed in this branch is a spec change: nothing but specs and their tests may change with it. */
function relockProblems(project, base, ids, locks) {
  const relocked = ids.filter((id) => {
    const rel = project.feature(id).lock;
    return showFile(base, rel, project.root) !== project.read(rel);
  });
  if (relocked.length === 0) return [];

  const allowed = new Set([...locks.values()].flatMap((l) => Object.keys(l.files || {})));
  const inFeatureDir = (p) => p.startsWith(`${project.featuresDir}/`);
  const other = changedBetween(base, 'HEAD', project.root).filter((p) => !inFeatureDir(p) && !allowed.has(p));
  if (other.length === 0) return [];
  return [
    `the approval of ${relocked.join(', ')} changes in this branch, which also changes other files: ${other.slice(0, 10).join(', ')}${other.length > 10 ? ' …' : ''}`,
  ];
}
