import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EXIT, FwError } from './errors.js';
import { git } from './git.js';

/**
 * The human's commands (fw approve, signoff, reopen, design approve, design reopen) commit what they change
 * themselves. With `.feature-workflow/allowed_signers` (git's SSH allowed-signers format) they sign the commit, and
 * fw check, reading that file from the base branch, fails a branch whose approval or sign-off commit is not signed by
 * one of its keys. The agent can run a command the hook misses, but it cannot sign: the key must ask the human
 * every time (a security key or Touch ID), or an agent with the key loaded signs too.
 */

export const SIGNERS = '.feature-workflow/allowed_signers';

export function signingRequired(project) {
  return project.exists(SIGNERS);
}

/** Before a human command changes anything: with allowed_signers, git must be set up to sign with SSH. */
export function requireSigningSetup(project) {
  if (!signingRequired(project)) return;
  const format = config(project, 'gpg.format');
  const key = config(project, 'user.signingkey');
  if (format !== 'ssh' || !key) {
    throw new FwError(
      `${SIGNERS} asks for signed approvals, but git is not set up to sign with SSH here: run\n` +
        '  git config gpg.format ssh\n  git config user.signingkey <your key, one that asks you every time>',
      EXIT.NEEDS_HUMAN,
    );
  }
}

/**
 * Commits `paths` (and only them) with `message`, signed when allowed_signers exists. Paths neither in the working
 * tree nor tracked are left out. Returns the commit, or null when there was nothing to commit.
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
 * `commits`: [{ sha, subject, files }] since the base; `isHumanCommit(commit)`: whether it needs a signature.
 * Null when the base has no allowed_signers (signing not asked for).
 */
export function unsignedHumanCommits(project, base, commits, isHumanCommit) {
  let signers;
  try {
    signers = git(['show', `${base}:${SIGNERS}`], project.root);
  } catch {
    return null;
  }
  const dir = mkdtempSync(join(tmpdir(), 'fw-signers-'));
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

function tracked(project, p) {
  return Boolean(git(['ls-files', '--', p], project.root));
}

function config(project, key) {
  const r = spawnSync('git', ['config', key], { cwd: project.root, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : '';
}
