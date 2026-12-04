import { designLint, designPaths, readDesignLock } from '../lib/design.js';
import { EXIT, UsageError } from '../lib/errors.js';
import { runGates } from '../lib/gates.js';
import { commitsSince, git, refExists } from '../lib/git.js';
import { PROJECT_SETTINGS } from '../lib/harness.js';
import { loadSpec } from '../lib/load.js';
import { lockProblems, readLock } from '../lib/lock.js';
import { bullets, print, warn } from '../lib/output.js';
import { CONFIG_FILE, DEFAULT_CONFIG, loadProject } from '../lib/project.js';
import { readReport } from '../lib/report.js';
import { runShell } from '../lib/run.js';
import { SIGNERS, unsignedHumanCommits } from '../lib/signing.js';
import { AC_TYPES } from '../lib/spec.js';
import { missingObjects, withApprovedTests } from '../lib/testroots.js';

export default {
  name: 'check',
  summary: 'CI check: every locked file matches its approval; approvals made after code are listed',
  usage: 'fw check [<id>...] [--base <ref>] [--rerun <all|e2e,integration,unit>]',
  description: [
    'Fails when spec.md or an AC test of an approved feature no longer matches lock.json.',
    'Run it in CI on every pull request. Helpers and fixtures may change: fw verify runs the',
    'AC tests with the test roots as they were approved.',
    '',
    'Fails when a lock.json changed in this branch records test roots the branch does not',
    'contain: fw verify could not run its AC tests as approved. Needs the full history.',
    'Also lists every approval (lock.json change) in this branch, marking those made after (or',
    'together with) code: nothing proves who ran fw approve, so the reviewer confirms each was',
    'theirs. It does not fail the check, since a human may reopen and re-approve a spec mid-build.',
    'Lists every setting in config.json that differs from the base (gates, loop, design ...), and every',
    'commit that changes .claude/settings.json or .claude/settings.local.json.',
    'With .feature-workflow/allowed_signers on the base: fails a commit in this branch that changes a',
    'lock.json (an approval or a reopen) or a report\'s sign-offs, unless a key in that file signed it.',
    'Base: --base, else origin/<base>, else <base>.',
    '',
    'With an approved design system: fails when its locked files changed, the generated code',
    'does not match tokens.json, or code uses a raw value DESIGN.md forbids (fw design lint).',
    'Lists the design approvals in this branch too.',
    '',
    'With --rerun: runs the gates and, for each feature whose report.json changed in this branch (every',
    'feature with a report when there is no base), the AC tests of the listed types that the report does',
    'not mark failed, with the test roots as approved. Fails when one fails here: the report claimed',
    'what this checkout does not do. The AC tests need the tools REFERENCES.md names; list only the',
    'types CI can run. It cannot re-check the evaluator\'s verdicts; the PR reviewer reads those.',
  ],
  options: {
    base: { type: 'string', description: 'the branch the pull request goes into (default: origin/<base> from config.json)' },
    rerun: { type: 'string', description: 'run the gates and these AC types again: all, or a list such as integration,unit' },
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

    const types = values.rerun === undefined ? null : rerunTypes(values.rerun);
    let reported = [...locks.keys()];
    const base = values.base || [`origin/${project.config.base}`, project.config.base].find((r) => refExists(r, project.root));
    if (base && refExists(base, project.root)) {
      const commits = commitsSince(base, project.root);
      const touched = new Set(commits.flatMap((c) => c.files));
      reported = reported.filter((id) => touched.has(project.feature(id).report));
      for (const [id, lock] of locks) {
        if (!touched.has(project.feature(id).lock) || !lock.tests) continue;
        const missing = missingObjects(project, lock.tests);
        if (missing.length) problems.push(`${id}: the approved test roots are not in this branch: ${missing.join(', ')} (commit the roots exactly as fw approve staged them; CI needs the full history)`);
      }
      const approvals = approvalsInBranch(project, commits, locks, design);
      if (approvals.length) print(`Approvals in this branch (confirm each was a human's; review them in the PR):`, ...bullets(approvals));
      const unsigned = unsignedHumanCommits(project, base, commits, (c) => isHumanCommit(project, c));
      if (unsigned) problems.push(...unsigned);
      else print(`fw check: no ${SIGNERS} on ${base}, so approvals are not checked for signatures.`);
      const settings = configChanges(project, base);
      if (settings.length) print(`Settings changed in this branch (review them in the PR):`, ...bullets(settings));
      const harness = commits.flatMap((c) => c.files.filter((f) => PROJECT_SETTINGS.includes(f)).map((f) => `${f} changed in ${c.sha.slice(0, 12)} "${c.subject}"`));
      if (harness.length) print('Claude Code settings changed in this branch (they can turn the hooks off; review them in the PR):', ...bullets(harness));
    } else {
      print(`fw check: no base branch to compare with (${values.base || `origin/${project.config.base}`}); approval history not checked.`);
    }

    if (types) {
      const intact = reported.filter((id) => !problems.some((p) => p.startsWith(`${id}: `)) && readReport(project, id));
      problems.push(...rerun(project, intact, locks, types));
    }

    if (problems.length) {
      warn('fw check failed:', ...bullets(problems));
      return EXIT.NOT_DONE;
    }
    print(`fw check: ${locks.size} locked feature${locks.size === 1 ? '' : 's'} intact.`);
    return EXIT.OK;
  },
};

/** A commit only the human's commands make: it changes a lock.json (feature or design), or a report's sign-offs. */
function isHumanCommit(project, commit) {
  const locks = new Set(project.featureIds().map((id) => project.feature(id).lock));
  if (project.designDir) locks.add(designPaths(project.designDir).lock);
  for (const file of commit.files) {
    if (locks.has(file) || (file.startsWith(`${project.featuresDir}/`) && file.endsWith('/lock.json'))) return true;
    if (file.startsWith(`${project.featuresDir}/`) && file.endsWith('/report.json')) {
      // a sign-off added or changed, or kept for another verified commit; a new fw verify drops them, needing no human
      const before = reportAt(project, `${commit.sha}^`, file);
      const after = reportAt(project, commit.sha, file);
      const signoffs = Object.entries(after.signoffs ?? {});
      if (signoffs.length && (after.commit !== before.commit || after.lockHash !== before.lockHash)) return true;
      if (signoffs.some(([ac, s]) => JSON.stringify(s) !== JSON.stringify(before.signoffs?.[ac]))) return true;
    }
  }
  return false;
}

function reportAt(project, rev, file) {
  try {
    return JSON.parse(git(['show', `${rev}:${file}`], project.root)) ?? {};
  } catch {
    return {};
  }
}

function rerunTypes(value) {
  const automated = AC_TYPES.filter((t) => t !== 'manual');
  if (value === 'all') return automated;
  const types = value.split(',').map((t) => t.trim()).filter(Boolean);
  const unknown = types.filter((t) => !automated.includes(t));
  if (!types.length || unknown.length) throw new UsageError(`--rerun takes all, or a list of ${automated.join(', ')}${unknown.length ? ` (not ${unknown.join(', ')})` : ''}.`);
  return types;
}

/**
 * The gates, then each feature's AC tests of `types` that its report does not mark failed, run here with the
 * approved test roots. Problems: what failed here.
 */
function rerun(project, ids, locks, types) {
  if (!ids.length) {
    print('fw check --rerun: no report changed in this branch; nothing to run again.');
    return [];
  }
  print(`Running again: the gates, and the AC tests of ${ids.join(', ')}`);
  const problems = runGates(project).filter((g) => g.code !== 0).map((g) => `gate fails here: ${g.command} (exit ${g.code})`);
  for (const id of ids) {
    const { spec } = loadSpec(project, id);
    const claimed = new Map(readReport(project, id).acs.map((ac) => [ac.id, ac.verdict]));
    const acs = spec.acs.filter((ac) => types.includes(ac.type) && claimed.get(ac.id) !== 'fail');
    withApprovedTests(project, id, locks.get(id), () => {
      for (const ac of acs) {
        const r = runShell(ac.run, { cwd: project.root });
        print(`  test  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${id} ${ac.id}  ${ac.run}`);
        if (r.code !== 0) problems.push(`${id}: ${ac.id} fails here (exit ${r.code}), but its report says ${claimed.get(ac.id) ?? 'nothing'}: ${ac.run}`);
      }
    });
  }
  return problems;
}

/**
 * Every lock.json change in the branch (features and the design system), marked when it comes after, or carries, a
 * change outside the feature folders, the design system and locked files. `designLock`: the design system's lock, when it is approved.
 */
export function approvalsInBranch(project, commits, locks, designLock = null) {
  const locked = new Set([...locks.values(), ...(designLock ? [designLock] : [])].flatMap((l) => Object.keys(l.files || {})));
  const designDir = project.designDir && `${project.designDir}/`;
  const isCode = (p) => !p.startsWith(`${project.featuresDir}/`) && !(designDir && p.startsWith(designDir)) && !locked.has(p);
  const lockFiles = [...locks.keys()].map((id) => [id, project.feature(id).lock]);
  if (designLock) lockFiles.push(['design', designPaths(project.designDir).lock]);
  const out = [];
  let codeSeen = false;
  for (const c of commits) {
    const hasCode = c.files.some(isCode);
    const when = codeSeen ? ' after code was committed' : hasCode ? ' together with code' : '';
    for (const [id, file] of lockFiles) {
      if (c.files.includes(file)) out.push(`${id}: ${file} changed in ${c.sha.slice(0, 12)} "${c.subject}"${when}`);
    }
    codeSeen ||= hasCode;
  }
  return out;
}

/** Each setting in config.json that differs from the base's (a removed gate, the loop switched off, the design system moved). */
function configChanges(project, base) {
  let before;
  try {
    before = { ...DEFAULT_CONFIG, ...JSON.parse(git(['show', `${base}:${CONFIG_FILE}`], project.root)) };
  } catch {
    return [];
  }
  const keys = [...new Set([...Object.keys(before), ...Object.keys(project.config)])].sort();
  return keys
    .filter((k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(project.config[k] ?? null))
    .map((k) => `${CONFIG_FILE}: "${k}" was ${JSON.stringify(before[k] ?? null)} on ${base}, is ${JSON.stringify(project.config[k] ?? null)} here`);
}
