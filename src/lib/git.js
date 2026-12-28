import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { AcproofError } from './core.js';

/**
 * Everything acproof asks git:
 *   commands   running git, the repository, branches and commits
 *   branches   the feature branch a feature is built on
 *   objects    blobs of files (in the working tree, in a commit) and putting a file back from one; the Bash guard
 *              (guard.js) compares them before and after a command
 */

/** @typedef {import('./project.js').Project} Project */

// ── commands ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Runs git and returns spawnSync's result, whatever the exit code; throws only when git cannot start. */
function run(args, cwd, env, input) {
  const r = spawnSync('git', args, { cwd, env: env && { ...process.env, ...env }, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new AcproofError(`git is not available: ${r.error.message}`);
  return r;
}

/**
 * Runs git and returns trimmed stdout; throws on a non-zero exit.
 * @param {string[]} args
 * @param {string} cwd
 * @param {Record<string, string>} [env] extra variables (GIT_INDEX_FILE)
 * @returns {string}
 */
export function git(args, cwd, env) {
  const r = run(args, cwd, env);
  if (r.status !== 0) {
    throw new AcproofError(`git ${args.join(' ')} failed: ${(r.stderr || r.stdout).trim()}`);
  }
  return r.stdout.trim();
}

/**
 * Like git(), with `input` on stdin (`--stdin`, `--stdin-paths`).
 * @param {string[]} args
 * @param {string} input
 * @param {string} cwd
 * @returns {string}
 */
export function gitInput(args, input, cwd) {
  const r = run(args, cwd, undefined, input);
  if (r.status !== 0) throw new AcproofError(`git ${args.join(' ')} failed: ${(r.stderr || r.stdout).trim()}`);
  return r.stdout.trim();
}

/**
 * The repository root containing `cwd`.
 * @param {string} cwd
 * @returns {string | null} null outside a repository
 */
export function repoRoot(cwd) {
  const r = run(['rev-parse', '--show-toplevel'], cwd);
  return r.status === 0 ? r.stdout.trim() : null;
}

/**
 * The checked-out branch (also before its first commit).
 * @param {string} cwd
 * @returns {string | null} null when HEAD is detached
 */
export function currentBranch(cwd) {
  const r = run(['symbolic-ref', '--short', '-q', 'HEAD'], cwd);
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null;
}

/**
 * The commit HEAD points at; throws before the first commit.
 * @param {string} cwd
 * @returns {string}
 */
export function head(cwd) {
  return git(['rev-parse', 'HEAD'], cwd);
}

/**
 * git's user.name, recorded as who approved or signed off.
 * @param {string} cwd
 * @returns {string} `unknown` when it is not set
 */
export function userName(cwd) {
  const r = run(['config', 'user.name'], cwd);
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : 'unknown';
}

/**
 * Paths whose content differs between `commit` and the working tree, untracked files included.
 * @param {string} commit
 * @param {string} cwd
 * @returns {string[]} repo-relative
 */
export function changedSince(commit, cwd) {
  const tracked = git(['diff', '--name-only', commit, '--'], cwd);
  const untracked = git(['ls-files', '--others', '--exclude-standard'], cwd);
  return [...new Set([...lines(tracked), ...lines(untracked)])];
}

/**
 * True when `ref` names a commit.
 * @param {string} ref
 * @param {string} cwd
 * @returns {boolean}
 */
export function refExists(ref, cwd) {
  return run(['rev-parse', '-q', '--verify', `${ref}^{commit}`], cwd).status === 0;
}

/**
 * Whether `ref` and HEAD share history: false when they do not, or a shallow clone cut it off.
 * @param {string} ref
 * @param {string} cwd
 * @returns {boolean}
 */
export function sharesHistory(ref, cwd) {
  return run(['merge-base', ref, 'HEAD'], cwd).status === 0;
}

/**
 * Commits in `base..HEAD`, oldest first. Merge commits list no files.
 * @param {string} base
 * @param {string} cwd
 * @returns {Array<{ sha: string, subject: string, files: string[] }>}
 */
export function commitsSince(base, cwd) {
  const out = git(['log', '--reverse', '--no-renames', '--name-only', '--format=%x00%H%x09%s', `${base}..HEAD`], cwd);
  return out.split('\0').filter((c) => c.trim()).map((c) => {
    const [head, ...files] = c.split('\n');
    const [sha, subject = ''] = head.split('\t');
    return { sha, subject, files: files.map((f) => f.trim()).filter(Boolean) };
  });
}

/**
 * Uncommitted paths: staged, unstaged and untracked.
 * @param {string} cwd
 * @returns {string[]} repo-relative; a rename gives its new path
 */
export function dirtyPaths(cwd) {
  const out = run(['status', '--porcelain', '--untracked-files=all'], cwd).stdout;
  return out.split('\n').filter(Boolean).map((line) => {
    const p = line.slice(3);
    const arrow = p.indexOf(' -> ');
    return arrow === -1 ? p : p.slice(arrow + 4);
  });
}

/**
 * Absolute path of a file inside the repository's git directory (per worktree), where acproof keeps its own records.
 * @param {string} name
 * @param {string} cwd
 * @returns {string}
 */
export function gitPath(name, cwd) {
  const p = git(['rev-parse', '--git-path', name], cwd);
  return p.startsWith('/') ? p : `${cwd}/${p}`;
}

/** The text's non-empty lines, trimmed. */
function lines(text) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean);
}

// ── branches ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Whether the feature's branch has something the base lacks: false when there is no branch, or every commit on it is on
 * the base too (just created, or merged and not deleted).
 * @param {Project} project
 * @param {string} id
 * @returns {boolean}
 */
export function hasOwnWork(project, id) {
  const { root, config: { base, featureBranch } } = project;
  const own = `refs/heads/${featureBranch}${id}`;
  if (!refExists(own, root)) return false;
  return !refExists(`refs/heads/${base}`, root) || run(['merge-base', '--is-ancestor', own, `refs/heads/${base}`], root).status !== 0;
}

/**
 * Throws when switching to `branch` would take uncommitted specs or tests along: they would be committed there, on
 * another feature's branch.
 * @param {Project} project
 * @param {string} branch
 */
function requireNoDrafts(project, branch) {
  const here = currentBranch(project.root);
  if (here === branch) return;
  const { testRoots } = project.config;
  const roots = [project.featuresDir, ...(Array.isArray(testRoots) ? testRoots : [])].map((r) => String(r).replace(/\/+$/, ''));
  const drafts = dirtyPaths(project.root).filter((p) => roots.some((r) => p === r || p.startsWith(`${r}/`)));
  if (!drafts.length) return;
  throw new AcproofError([
    `uncommitted specs or tests would come along to ${branch}. Commit them on ${here ?? 'the branch they belong to'} first (or remove them), then run this again:`,
    ...drafts.map((p) => `  - ${p}`),
  ].join('\n'));
}

/**
 * Switches to the base branch, where specs are written and approved.
 * @param {Project} project
 * @returns {boolean} false when it was checked out already
 */
export function switchToBase(project) {
  const { base } = project.config;
  if (currentBranch(project.root) === base) return false;
  if (!refExists(`refs/heads/${base}`, project.root)) throw new AcproofError(`there is no local base branch ${base} to write the spec on (base in config.json).`);
  requireNoDrafts(project, base);
  git(['switch', '-q', base], project.root);
  return true;
}

/**
 * Switches to the feature's branch (`<featureBranch><id>`), creating it from the base branch when it does not exist. A
 * branch with nothing of its own is brought up to the base first. Throws rather than take uncommitted specs or tests along.
 * @param {Project} project
 * @param {string} id
 * @returns {{ branch: string, action: 'on' | 'switched' | 'created' }}
 */
export function switchToFeature(project, id) {
  const branch = `${project.config.featureBranch}${id}`;
  if (currentBranch(project.root) === branch) return { branch, action: 'on' };
  requireNoDrafts(project, branch);
  const base = project.config.base;
  if (refExists(`refs/heads/${branch}`, project.root)) {
    if (!hasOwnWork(project, id)) run(['branch', '-q', '-f', branch, base], project.root); // refused when another worktree has it checked out
    git(['switch', '-q', branch], project.root);
    return { branch, action: 'switched' };
  }
  if (!refExists(base, project.root)) throw new AcproofError(`the base branch ${base} has no commits to start ${branch} from (base in config.json).`);
  git(['switch', '-q', '-c', branch, base], project.root);
  return { branch, action: 'created' };
}

/** How long updateBase waits for the remote (ms): offline or a prompt nobody answers must not hang a command. */
const FETCH_TIMEOUT = 30_000;

/**
 * Fetches the base branch from origin and brings the local one up to it, whatever is checked out: a fast-forward, or a
 * merge when the local base has commits of its own (approved specs no pull request has brought there yet). Never resets
 * or throws: a conflict, uncommitted changes on the base or no network leaves it as it is.
 * @param {Project} project
 * @returns {{ updated: number, problem: string | null }} updated: how many commits it moved; problem: why the local base
 *   may lack what was merged. Both empty without an origin or a local base.
 */
export function updateBase(project) {
  const { root, config: { base } } = project;
  const local = `refs/heads/${base}`;
  const remote = `refs/remotes/origin/${base}`;
  if (!refExists(local, root) || run(['remote', 'get-url', 'origin'], root).status !== 0) return { updated: 0, problem: null };
  const why = (r) => (r.stderr || r.error?.message || `exit ${r.status}`).trim().split('\n')[0];
  const fetched = spawnSync('git', ['fetch', '-q', 'origin', base], {
    cwd: root, encoding: 'utf8', timeout: FETCH_TIMEOUT, stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (fetched.status !== 0) return { updated: 0, problem: `git fetch origin ${base} failed: ${why(fetched)}` };
  if (!refExists(remote, root)) return { updated: 0, problem: null };
  const [ahead, behind] = git(['rev-list', '--left-right', '--count', `${local}...${remote}`], root).split(/\s+/).map(Number);
  if (!behind) return { updated: 0, problem: null };
  let moved;
  if (currentBranch(root) === base) {
    if (run(['status', '--porcelain', '--untracked-files=no'], root).stdout.trim()) return { updated: 0, problem: `${base} is checked out with uncommitted changes` };
    if (ahead) {
      moved = run(['-c', 'commit.gpgsign=false', 'merge', '-q', '--no-edit', '--no-verify', '-m', mergeMessage(base), remote], root);
      if (moved.status !== 0) {
        run(['merge', '--abort'], root);
        return { updated: 0, problem: diverged(base, ahead) };
      }
    } else {
      moved = run(['merge', '-q', '--ff-only', remote], root);
    }
  } else if (ahead) {
    // merged without a checkout, so another worktree that has the base checked out would not follow
    if (run(['worktree', 'list', '--porcelain'], root).stdout.split('\n').includes(`branch ${local}`)) {
      return { updated: 0, problem: `${base} is checked out in another worktree` };
    }
    const tree = run(['merge-tree', '--write-tree', local, remote], root);
    if (tree.status !== 0) return { updated: 0, problem: diverged(base, ahead) };
    const was = git(['rev-parse', local], root);
    const commit = run(['-c', 'commit.gpgsign=false', 'commit-tree', tree.stdout.trim().split('\n')[0], '-p', was, '-p', remote, '-m', mergeMessage(base)], root);
    moved = commit.status === 0 ? run(['update-ref', local, commit.stdout.trim(), was], root) : commit;
  } else {
    moved = run(['fetch', '-q', '.', `${remote}:${local}`], root); // a fast-forward only; refused when another worktree has it checked out
  }
  return moved.status === 0 ? { updated: behind, problem: null } : { updated: 0, problem: `${base} could not be updated: ${why(moved)}` };
}

/** The message of the merge updateBase makes. */
function mergeMessage(base) {
  return `Merge origin/${base} into ${base}`;
}

/** updateBase's problem when the local base and origin's could not be merged. */
function diverged(base, ahead) {
  return `${base} has ${ahead} commit${ahead === 1 ? '' : 's'} origin/${base} does not have, and the two could not be merged: git merge origin/${base} on ${base} shows why`;
}

/** How acproof new and acproof start say what switchToFeature did. */
export const BRANCH_ACTION = { on: 'On', switched: 'Switched to', created: 'Created from the base and switched to' };

// ── objects ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Each path's blob in the working tree. Repo-relative paths are the project's files; absolute ones anywhere else
 * (the harness's).
 * @param {Project} project
 * @param {string[]} paths
 * @param {boolean} [write] also store the content in the object store, so it can be restored
 * @returns {Record<string, string | null>} null: absent
 */
export function blobs(project, paths, write = false) {
  const out = Object.fromEntries(paths.map((p) => [p, null]));
  const files = paths.filter((p) => isFile(absPath(project, p)));
  if (files.length) {
    const ids = gitInput(['hash-object', ...(write ? ['-w'] : []), '--stdin-paths'], `${files.join('\n')}\n`, project.root).split('\n');
    files.forEach((p, i) => {
      out[p] = ids[i];
    });
  }
  return out;
}

/**
 * Each path's blob in `rev`.
 * @param {Project} project
 * @param {string} rev
 * @param {string[]} paths repo-relative
 * @returns {Record<string, string>} a path absent in `rev` is missing from it
 */
export function treeBlobs(project, rev, paths) {
  const out = {};
  const raw = git(['ls-tree', '-z', rev, '--', ...paths], project.root);
  for (const entry of raw.split('\0').filter(Boolean)) {
    const [meta, path] = entry.split('\t');
    out[path] = meta.split(/\s+/)[2];
  }
  return out;
}

/**
 * Puts a file back as `blob` has it, or removes it when `blob` is null.
 * @param {Project} project
 * @param {string} p repo-relative or absolute
 * @param {string | null} blob
 */
export function restore(project, p, blob) {
  const abs = absPath(project, p);
  if (!blob) {
    rmSync(abs, { force: true });
    return;
  }
  const r = spawnSync('git', ['cat-file', 'blob', blob], { cwd: project.root, maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) return;
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, r.stdout);
}

/**
 * A blob's content as text.
 * @param {Project} project
 * @param {string | null} blob
 * @returns {string | null} null for no blob, or one git does not have
 */
export function blobText(project, blob) {
  if (!blob) return null;
  const r = spawnSync('git', ['cat-file', 'blob', blob], { cwd: project.root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}

/**
 * The commit `rev` names.
 * @param {Project} project
 * @param {string} rev
 * @returns {string | null} null when it names none (HEAD before the first commit)
 */
export function revParse(project, rev) {
  try {
    return git(['rev-parse', '-q', '--verify', rev], project.root) || null;
  } catch {
    return null;
  }
}

/**
 * The commits every branch, remote branch and tag points at (or only those of `namespaces`).
 * @param {Project} project
 * @param {string[]} [namespaces]
 * @returns {string[]}
 */
export function refs(project, namespaces = ['refs/heads', 'refs/remotes', 'refs/tags']) {
  const out = git(['for-each-ref', '--format=%(objectname)', ...namespaces], project.root);
  return [...new Set(out.split('\n').filter(Boolean))];
}

/**
 * An object id from `git log --raw`, or null for the all-zero id of an absent file.
 * @param {string | undefined} id
 * @returns {string | null}
 */
export function blobOrNull(id) {
  return !id || /^0+$/.test(id) ? null : id;
}

/** True for a regular file (not a folder, not missing). */
function isFile(abs) {
  try {
    return statSync(abs).isFile();
  } catch {
    return false;
  }
}

/** Repo-relative paths are the guarded files; absolute ones the harness's. */
function absPath(project, p) {
  return p.startsWith('/') ? p : project.abs(p);
}

/**
 * True when `commit` is HEAD or in its history.
 * @param {string} commit
 * @param {string} cwd
 */
export function isAncestor(commit, cwd) {
  try {
    git(['merge-base', '--is-ancestor', commit, 'HEAD'], cwd);
    return true;
  } catch {
    return false;
  }
}
