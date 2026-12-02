import { designLint, designPaths, readDesignLock } from '../lib/design.js';
import { EXIT } from '../lib/errors.js';
import { commitsSince, git, refExists } from '../lib/git.js';
import { lockProblems, readLock } from '../lib/lock.js';
import { bullets, print, warn } from '../lib/output.js';
import { CONFIG_FILE, loadProject } from '../lib/project.js';
import { missingObjects } from '../lib/testroots.js';

export default {
  name: 'check',
  summary: 'CI check: every locked file matches its approval; approvals made after code are listed',
  usage: 'fw check [<id>...] [--base <ref>]',
  description: [
    'Fails when spec.md or an AC test of an approved feature no longer matches lock.json.',
    'Run it in CI on every pull request. Helpers and fixtures may change: fw verify runs the',
    'AC tests with the test roots as they were approved.',
    '',
    'Fails when a lock.json changed in this branch records test roots the branch does not',
    'contain: fw verify could not run its AC tests as approved. Needs the full history.',
    'Also lists every lock.json changed in this branch after (or together with) code:',
    'a re-approval the reviewer should look at. It does not fail the check, since a human',
    'may reopen and re-approve a spec mid-build. Base: --base, else origin/<base>, else <base>.',
    '',
    'With an approved design system: fails when its locked files changed, the generated code',
    'does not match tokens.json, or code uses a raw value DESIGN.md forbids (fw design lint).',
    'Lists a design re-approval after code, and a "design" setting that differs from the base.',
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
      problems.push(...lockProblems(project, lock).map((p) => `${id}: ${p}`));
    }

    let design = null;
    if (project.designDir && !positionals.length) {
      design = readDesignLock(project);
      if (design) problems.push(...designLint(project).problems.map((p) => `design: ${p}`));
      else print(`fw check: the design system in ${project.designDir} is not approved yet.`);
    }

    const base = values.base || [`origin/${project.config.base}`, project.config.base].find((r) => refExists(r, project.root));
    if (base && refExists(base, project.root)) {
      const commits = commitsSince(base, project.root);
      const touched = new Set(commits.flatMap((c) => c.files));
      for (const [id, lock] of locks) {
        if (!touched.has(project.feature(id).lock) || !lock.tests) continue;
        const missing = missingObjects(project, lock.tests);
        if (missing.length) problems.push(`${id}: the approved test roots are not in this branch: ${missing.join(', ')} (commit the roots exactly as fw approve staged them; CI needs the full history)`);
      }
      const late = lateApprovals(project, commits, locks, design);
      if (late.length) print(`Approvals changed after code in this branch (review them in the PR):`, ...bullets(late));
      const moved = designSettingChange(project, base);
      if (moved) print(`The design system setting changed in this branch (review it in the PR):`, ...bullets([moved]));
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

/**
 * lock.json changes in commits that come after, or carry, a change outside the feature folders, the design system
 * and locked files. `designLock`: the design system's lock, when it is approved.
 */
export function lateApprovals(project, commits, locks, designLock = null) {
  const locked = new Set([...locks.values(), ...(designLock ? [designLock] : [])].flatMap((l) => Object.keys(l.files || {})));
  const designDir = project.designDir && `${project.designDir}/`;
  const isCode = (p) => !p.startsWith(`${project.featuresDir}/`) && !(designDir && p.startsWith(designDir)) && !locked.has(p);
  const designLockPath = designLock && designPaths(project.designDir).lock;
  const late = [];
  let codeSeen = false;
  for (const c of commits) {
    const hasCode = c.files.some(isCode);
    for (const id of locks.keys()) {
      if (c.files.includes(project.feature(id).lock) && (codeSeen || hasCode)) {
        late.push(`${id}: ${project.feature(id).lock} changed in ${c.sha.slice(0, 12)} "${c.subject}" ${hasCode && !codeSeen ? 'together with code' : 'after code was committed'}`);
      }
    }
    if (designLockPath && c.files.includes(designLockPath) && (codeSeen || hasCode)) {
      late.push(`design: ${designLockPath} changed in ${c.sha.slice(0, 12)} "${c.subject}" ${hasCode && !codeSeen ? 'together with code' : 'after code was committed'}`);
    }
    codeSeen ||= hasCode;
  }
  return late;
}

/** The "design" setting in config.json, when it differs from the base's (turning the design system off or moving it). */
function designSettingChange(project, base) {
  let before = null;
  try {
    before = JSON.parse(git(['show', `${base}:${CONFIG_FILE}`], project.root)).design ?? null;
  } catch {
    return null;
  }
  const now = project.config.design ?? null;
  return before === now ? null : `${CONFIG_FILE}: "design" was ${JSON.stringify(before)} on ${base}, is ${JSON.stringify(now)} here`;
}
