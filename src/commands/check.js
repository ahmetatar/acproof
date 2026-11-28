import { EXIT } from '../lib/errors.js';
import { commitsSince, refExists } from '../lib/git.js';
import { lockProblems, readLock } from '../lib/lock.js';
import { bullets, print, warn } from '../lib/output.js';
import { loadProject } from '../lib/project.js';

export default {
  name: 'check',
  summary: 'CI check: every locked file matches its approval; approvals made after code are listed',
  usage: 'fw check [<id>...] [--base <ref>]',
  description: [
    'Fails when spec.md or an AC test of an approved feature no longer matches lock.json.',
    'Run it in CI on every pull request. Test support files are checked by fw verify and',
    'fw status <id> instead: they can be shared, so a later feature may change them.',
    '',
    'Also lists every lock.json changed in this branch after (or together with) code:',
    'a re-approval the reviewer should look at. It does not fail the check, since a human',
    'may reopen and re-approve a spec mid-build. Base: --base, else origin/<base>, else <base>.',
  ],
  options: {
    base: { type: 'string', description: 'the branch the pull request goes into (default: origin/<base> from config.json)' },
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
      problems.push(...lockProblems(project, lock, { support: false }).map((p) => `${id}: ${p}`));
    }

    const base = values.base || [`origin/${project.config.base}`, project.config.base].find((r) => refExists(r, project.root));
    if (base && refExists(base, project.root)) {
      const late = lateApprovals(project, commitsSince(base, project.root), locks);
      if (late.length) print(`Approvals changed after code in this branch (review them in the PR):`, ...bullets(late));
    } else {
      print(`fw check: no base branch to compare with (${values.base || `origin/${project.config.base}`}); approval history not checked.`);
    }

    if (problems.length) {
      warn('fw check failed:', ...bullets(problems));
      return EXIT.NOT_DONE;
    }
    print(`fw check: ${locks.size} locked feature${locks.size === 1 ? '' : 's'} intact.`);
    return EXIT.OK;
  },
};

/** lock.json changes in commits that come after, or carry, a change outside the feature folders and locked files. */
export function lateApprovals(project, commits, locks) {
  const locked = new Set([...locks.values()].flatMap((l) => [...Object.keys(l.files || {}), ...Object.keys(l.support || {})]));
  const isCode = (p) => !p.startsWith(`${project.featuresDir}/`) && !locked.has(p);
  const late = [];
  let codeSeen = false;
  for (const c of commits) {
    const hasCode = c.files.some(isCode);
    for (const id of locks.keys()) {
      if (c.files.includes(project.feature(id).lock) && (codeSeen || hasCode)) {
        late.push(`${id}: ${project.feature(id).lock} changed in ${c.sha.slice(0, 12)} "${c.subject}" ${hasCode && !codeSeen ? 'together with code' : 'after code was committed'}`);
      }
    }
    codeSeen ||= hasCode;
  }
  return late;
}
