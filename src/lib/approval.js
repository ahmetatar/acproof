import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EXIT, AcproofError } from './core.js';
import { withHook } from './extensions.js';
import { git } from './git.js';
import { recordWrites } from './guard.js';
import { CALIBRATION, CONFIG_FILE } from './project.js';

/**
 * A feature's done criteria, from the human's approval to the verdicts:
 *   lock       lock.json: what the human approved, frozen by hash
 *   signing    the human's commands commit what they change, signed when the project asks for it
 *   report     report.json and report.md: what acproof verify found and the evaluator judged
 *   evaluator  the evaluator agent's verdicts, as acproof judge reads them
 */

/** @typedef {import('./project.js').Project} Project */

// ── lock ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/*
 * lock.json freezes a feature's done criteria when a human approves them:
 * `files`: the sha256 of spec.md and of every AC test file;
 * `tests`: the git object of each test root (testroots.js), the test code every verification runs;
 * `gates`: the gates in config.json at approval; each must still be there (a later one may be added);
 * `extensions`: the extensions on at approval; each must still be on (a later one may be added).
 */

/**
 * @param {string | Buffer} data
 * @returns {string} the sha256, hex
 */
export function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

/**
 * @param {Project} project
 * @param {string} rel repo-relative path
 * @returns {string | null} the file's sha256, or null when it does not exist
 */
export function hashFile(project, rel) {
  const abs = project.abs(rel);
  return existsSync(abs) ? sha256(readFileSync(abs)) : null;
}

/**
 * spec.md plus every test file the ACs name, in a stable order.
 * @param {Project} project
 * @param {string} id
 * @param {{ acs: Array<{ tests: string[] }> }} spec the parsed spec.md
 * @returns {string[]} repo-relative
 */
export function filesToLock(project, id, spec) {
  const tests = spec.acs.flatMap((ac) => ac.tests);
  return [project.feature(id).spec, ...[...new Set(tests)].sort()];
}

/**
 * The feature's lock.json. Throws when it is not valid JSON.
 * @param {Project} project
 * @param {string} id
 * @returns {any} null when the feature is not approved
 */
export function readLock(project, id) {
  const rel = project.feature(id).lock;
  const text = project.read(rel);
  if (text == null) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new AcproofError(`${rel} is not valid JSON: ${e.message}`);
  }
}

/**
 * Writes the feature's lock.json, as the human's write (the hook refuses it in the agent's Bash calls).
 * @param {Project} project
 * @param {string} id
 * @param {object} lock
 */
export function writeLock(project, id, lock) {
  writeFileSync(project.abs(project.feature(id).lock), `${JSON.stringify(lock, null, 2)}\n`);
  recordWrites(project, [project.feature(id).lock], 'human');
}

/**
 * Identifies one approval; a report is only valid for the lock it was made against.
 * @param {Project} project
 * @param {string} id
 * @returns {string | null} the sha256 of lock.json
 */
export function lockHash(project, id) {
  return hashFile(project, project.feature(id).lock);
}

/**
 * Locked files (spec.md, AC tests) that are missing or no longer match their hash. Also for an extension's lock, which
 * has only `files`.
 * @param {Project} project
 * @param {{ files?: Record<string, string>, gates?: string[] }} lock
 * @returns {string[]} empty when the lock is intact
 */
export function lockProblems(project, lock) {
  const problems = [];
  for (const [file, hash] of Object.entries(lock.files || {})) {
    const now = hashFile(project, file);
    if (now == null) problems.push(`${file} is missing`);
    else if (now !== hash) problems.push(`${file} changed after approval`);
  }
  return problems;
}

/**
 * A feature's lock problems: lockProblems, the test roots, extensions and gates acproof approve records (a lock without
 * them is not one acproof approve wrote), every recorded extension still on and every recorded gate still in
 * config.json.
 * @param {Project} project
 * @param {{ files?: Record<string, string>, tests?: unknown, gates?: unknown, extensions?: unknown }} lock
 * @returns {string[]}
 */
export function featureLockProblems(project, lock) {
  const problems = lockProblems(project, lock);
  if (!lock.tests || typeof lock.tests !== 'object' || Array.isArray(lock.tests)) problems.push('lock.json records no test roots ("tests"): it is not one acproof approve wrote');
  if (!Array.isArray(lock.extensions)) {
    problems.push('lock.json records no extensions ("extensions"): it is not one acproof approve wrote');
  } else {
    const on = new Set(project.extensionNames);
    for (const name of lock.extensions) {
      if (!on.has(name)) problems.push(`the ${name} extension was on at approval and is off in ${CONFIG_FILE} now: turn it back on (acproof ext add ${name}), or a human reopens the spec`);
    }
  }
  if (!Array.isArray(lock.gates)) {
    problems.push('lock.json records no gates ("gates"): it is not one acproof approve wrote');
    return problems;
  }
  const gates = new Set(project.config.gates);
  for (const gate of lock.gates) {
    if (!gates.has(gate)) problems.push(`gate removed or changed in ${CONFIG_FILE} after approval: ${gate}`);
  }
  return problems;
}

/** Where the CI workflows live: the job that runs acproof check. */
export const WORKFLOWS_DIR = '.github/workflows';

/**
 * @param {Project} project
 * @returns {string[]} the CI workflow files, repo-relative
 */
export function workflowFiles(project) {
  const dir = project.abs(WORKFLOWS_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isFile()).map((d) => `${WORKFLOWS_DIR}/${d.name}`);
}

/**
 * Every repo-relative path an agent must not write: spec.md and AC tests of approved features, lock and report files,
 * allowed_signers, calibration.json and what the extensions protect; once a feature is approved, or an extension says so,
 * config.json too (gates, the loop and the extensions live there); once a feature is approved, the CI workflows (the
 * job running acproof check). Helpers and fixtures stay writable: acproof verify runs the approved ones.
 * @param {Project} project
 * @returns {Set<string>}
 */
export function protectedPaths(project) {
  const paths = new Set();
  for (const ext of withHook(project, 'protects')) {
    const { paths: own, config: locksConfig } = ext.protects(project);
    for (const p of own) paths.add(p);
    if (locksConfig) paths.add(CONFIG_FILE);
  }
  for (const id of project.featureIds()) {
    const f = project.feature(id);
    paths.add(f.lock).add(f.report).add(f.reportMd);
    if (!project.exists(f.lock)) continue;
    paths.add(CONFIG_FILE);
    for (const w of workflowFiles(project)) paths.add(w);
    try {
      const lock = readLock(project, id);
      for (const file of Object.keys(lock.files || {})) paths.add(file);
    } catch {
      // A broken lock still protects its own file; `acproof check` reports the rest.
    }
  }
  paths.add(SIGNERS); // who may approve is the human's to say
  paths.add(CALIBRATION); // what the evaluator learns from is the human's to say
  return paths;
}

// ── signing ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/*
 * The human's commands (acproof approve, signoff, reopen, overrule, and the extensions') commit what they change
 * themselves. With `.acproof/allowed_signers` (git's SSH allowed-signers format) they sign the commit, and
 * acproof check, reading that file from the base branch, fails a branch whose approval or sign-off commit is not signed
 * by one of its keys. The agent can run a command the hook misses, but it cannot sign: the key must ask the human
 * every time (a security key or Touch ID), or an agent with the key loaded signs too.
 */

/** The keys that may sign the human's commits (git's SSH allowed-signers format). Its presence turns signing on. */
export const SIGNERS = '.acproof/allowed_signers';

/**
 * @param {Project} project
 * @returns {boolean} true when the project has allowed_signers, so the human's commits are signed
 */
export function signingRequired(project) {
  return project.exists(SIGNERS);
}

/**
 * Before a human command changes anything: with allowed_signers, git must be set up to sign with SSH. Throws if not.
 * @param {Project} project
 */
export function requireSigningSetup(project) {
  if (!signingRequired(project)) return;
  const format = config(project, 'gpg.format');
  const key = config(project, 'user.signingkey');
  if (format !== 'ssh' || !key) {
    throw new AcproofError(
      `${SIGNERS} asks for signed approvals, but git is not set up to sign with SSH here: run\n` +
        '  git config gpg.format ssh\n  git config user.signingkey <your key, one that asks you every time>',
      EXIT.NEEDS_HUMAN,
    );
  }
}

/**
 * Commits `paths` (and only them) with `message`, signed when allowed_signers exists. Paths neither in the working
 * tree nor tracked are left out.
 * @param {Project} project
 * @param {string[]} paths repo-relative
 * @param {string} message
 * @returns {string | null} the commit, or null when there was nothing to commit
 */
export function commitHuman(project, paths, message) {
  const present = paths.filter((p) => project.exists(p) || tracked(project, p));
  if (!present.length) return null;
  git(['add', '-A', '--', ...present], project.root);
  if (!git(['diff', '--cached', '--name-only', '--', ...present], project.root)) return null;
  const sign = signingRequired(project) ? ['-S'] : [];
  git(['commit', '-q', ...sign, '-m', message, '--', ...present], project.root);
  return git(['rev-parse', 'HEAD'], project.root);
}

/**
 * Commits in the branch that approve, reopen or sign off without a signature by a key in the base's allowed_signers.
 * @param {Project} project
 * @param {string} base
 * @param {Array<{ sha: string, subject: string, files: string[] }>} commits the commits since the base
 * @param {(commit: { sha: string, subject: string, files: string[] }) => boolean} isHumanCommit whether it needs a signature
 * @returns {string[] | null} one line per unsigned commit; null when the base has no allowed_signers (signing not asked for)
 */
export function unsignedHumanCommits(project, base, commits, isHumanCommit) {
  let signers;
  try {
    signers = git(['show', `${base}:${SIGNERS}`], project.root);
  } catch {
    return null;
  }
  const dir = mkdtempSync(join(tmpdir(), 'acproof-signers-'));
  try {
    const file = join(dir, 'allowed_signers');
    writeFileSync(file, `${signers}\n`);
    return commits
      .filter(isHumanCommit)
      .filter((c) => spawnSync('git', ['-c', `gpg.ssh.allowedSignersFile=${file}`, 'verify-commit', c.sha], { cwd: project.root }).status !== 0)
      .map((c) => `${c.sha.slice(0, 12)} "${c.subject}" is not signed by a key in ${SIGNERS} on ${base}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** True when git tracks the path. */
function tracked(project, p) {
  return Boolean(git(['ls-files', '--', p], project.root));
}

/** A git config value, or '' when it is not set. */
function config(project, key) {
  const r = spawnSync('git', ['config', key], { cwd: project.root, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : '';
}

// ── report ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/*
 * report.json is written by `acproof verify` (and `acproof signoff`), never by the agent.
 * report.md is the same content for people.
 */

/** The verdicts the evaluator may give an AC. */
export const VERDICTS = ['pass', 'fail', 'needs-human'];

/**
 * The feature's report.json. Throws when it is not valid JSON.
 * @param {Project} project
 * @param {string} id
 * @returns {any} null before the first acproof verify
 */
export function readReport(project, id) {
  const rel = project.feature(id).report;
  const text = project.read(rel);
  if (text == null) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new AcproofError(`${rel} is not valid JSON: ${e.message}`);
  }
}

/**
 * Writes report.json and report.md.
 * @param {Project} project
 * @param {string} id
 * @param {object} report
 * @param {'acproof' | 'judge' | 'human'} [by] the command writing it, for the hook: 'acproof' (acproof verify), 'judge'
 *   (acproof judge) or 'human' (acproof signoff)
 */
export function writeReport(project, id, report, by = 'acproof') {
  const f = project.feature(id);
  writeFileSync(project.abs(f.report), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(project.abs(f.reportMd), renderReport(report));
  recordWrites(project, [f.report, f.reportMd], by);
}

/**
 * The verdict that counts for an AC: a human sign-off turns needs-human into pass.
 * @param {{ signoffs?: Record<string, unknown> }} report
 * @param {{ id: string, verdict: string }} ac an AC of the report
 * @returns {string}
 */
export function effectiveVerdict(report, ac) {
  if (ac.verdict === 'needs-human' && report.signoffs?.[ac.id]) return 'pass';
  return ac.verdict;
}

/**
 * report.md: the report as people read it.
 * @param {any} r report.json's content
 * @returns {string} Markdown
 */
export function renderReport(r) {
  const out = [
    `# Verification report — ${r.feature}`,
    '',
    '<!-- Written by acproof verify. Do not edit. -->',
    '',
    `- Commit: \`${r.commit}\``,
    `- Created: ${r.createdAt}`,
    `- Evaluator: ${r.evaluator?.ran ? `ran ${r.evaluator.at ?? ''}`.trim() : r.evaluator?.pending ? 'pending' : `did not run (${r.evaluator?.skipped || 'unknown'})`}`,
    '',
  ];
  if (r.gates.length) {
    out.push('## Gates', '', '| Command | Exit |', '|---|---|');
    for (const g of r.gates) out.push(`| \`${g.command}\` | ${g.code} |`);
    out.push('');
  }
  if (r.tests) {
    out.push('## Test roots (as approved; the AC tests ran with these)', '', '| Root | Object |', '|---|---|');
    for (const [root, entry] of Object.entries(r.tests)) out.push(`| \`${root}\` | ${entry ? `\`${entry.object}\`` : 'absent'} |`);
    out.push('');
  }
  if (r.regressions?.length) {
    out.push('## Earlier features (their AC tests, run again)', '', '| Feature | AC | Type | Exit |', '|---|---|---|---|');
    for (const g of r.regressions) out.push(`| ${g.feature} | ${g.ac ?? 'locked files changed'} | ${g.type ?? '—'} | ${g.code} |`);
    for (const g of r.regressions.filter((x) => x.code !== 0)) {
      out.push('', `### ${g.feature} ${g.ac ?? '(locked files)'}`, '', g.run ? `\`${g.run}\` → exit ${g.code}` : 'Its locked files changed:');
      if (g.output) out.push('', '```', g.output, '```');
    }
    out.push('');
  }
  out.push('## Acceptance criteria', '', '| AC | Type | Test exit | Verdict |', '|---|---|---|---|');
  for (const ac of r.acs) {
    out.push(`| ${ac.id} | ${ac.type} | ${ac.code ?? '—'}${ac.testedAt ? ` (at ${ac.testedAt.slice(0, 12)})` : ''} | ${effectiveVerdict(r, ac)} |`);
  }
  for (const ac of r.acs) {
    out.push('', `### ${ac.id}: ${ac.title}`, '', `**Verdict:** ${ac.verdict} — ${ac.reason}`);
    const s = r.signoffs?.[ac.id];
    if (s) out.push('', `**Signed off** by ${s.by} on ${s.at}: ${s.note}`);
    if (ac.run) out.push('', `\`${ac.run}\` → exit ${ac.code}${ac.testedAt ? `, at \`${ac.testedAt}\` (not run again after the fix)` : ''}`);
    if (ac.output) out.push('', '```', ac.output, '```');
  }
  return `${out.join('\n')}\n`;
}

// ── evaluator ────────────────────────────────────────────────────────────────────────────────────────────────────────

/*
 * The evaluator is a separate agent (agents/evaluator.md) with a fresh context and no edit tools.
 * It hands its verdicts to `acproof judge` as JSON; the agent that built the feature never writes them.
 */

/**
 * The evaluator's verdicts. Throws on any other shape, an unknown verdict or a verdict without a reason.
 * @param {string} text `{ "verdicts": [{ "ac", "verdict", "reason" }] }`
 * @returns {Map<string, { verdict: string, reason: string }>} by AC id
 */
export function parseVerdicts(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AcproofError(`the verdicts are not JSON: ${String(text).slice(0, 500)}`);
  }
  if (!Array.isArray(data?.verdicts)) throw new AcproofError('expected { "verdicts": [{ "ac": "AC-01", "verdict": "pass", "reason": "..." }] }');

  const verdicts = new Map();
  for (const v of data.verdicts) {
    if (!VERDICTS.includes(v.verdict)) throw new AcproofError(`unknown verdict "${v.verdict}" for ${v.ac}; use ${VERDICTS.join(', ')}`);
    const reason = String(v.reason || '').trim();
    if (!reason) throw new AcproofError(`${v.ac}: a verdict needs a reason (what you checked and saw)`);
    verdicts.set(v.ac, { verdict: v.verdict, reason });
  }
  return verdicts;
}

/**
 * The final verdict for one AC with a passing test: a manual AC always needs a human; otherwise the evaluator decides.
 * @param {{ id: string, type: string }} ac
 * @param {ReturnType<typeof parseVerdicts>} verdicts
 * @returns {{ verdict: string, reason: string }}
 */
export function judgeAc(ac, verdicts) {
  const v = verdicts.get(ac.id);
  if (ac.type === 'manual') return { verdict: v?.verdict === 'fail' ? 'fail' : 'needs-human', reason: v?.reason || 'manual check' };
  if (!v) return { verdict: 'fail', reason: 'the evaluator gave no verdict for this AC' };
  return v;
}
