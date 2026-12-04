import { spawnSync } from 'node:child_process';
import { FwError } from './errors.js';

function run(args, cwd, env, input) {
  const r = spawnSync('git', args, { cwd, env: env && { ...process.env, ...env }, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new FwError(`git is not available: ${r.error.message}`);
  return r;
}

/** Runs git and returns trimmed stdout; throws on a non-zero exit. `env`: extra variables (GIT_INDEX_FILE). */
export function git(args, cwd, env) {
  const r = run(args, cwd, env);
  if (r.status !== 0) {
    throw new FwError(`git ${args.join(' ')} failed: ${(r.stderr || r.stdout).trim()}`);
  }
  return r.stdout.trim();
}

/** Like git(), with `input` on stdin (`--stdin`, `--stdin-paths`). */
export function gitInput(args, input, cwd) {
  const r = run(args, cwd, undefined, input);
  if (r.status !== 0) throw new FwError(`git ${args.join(' ')} failed: ${(r.stderr || r.stdout).trim()}`);
  return r.stdout.trim();
}

/** The repository root containing `cwd`, or null outside a repository. */
export function repoRoot(cwd) {
  const r = run(['rev-parse', '--show-toplevel'], cwd);
  return r.status === 0 ? r.stdout.trim() : null;
}

/** The checked-out branch (also before its first commit), or null when HEAD is detached. */
export function currentBranch(cwd) {
  const r = run(['symbolic-ref', '--short', '-q', 'HEAD'], cwd);
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null;
}

export function head(cwd) {
  return git(['rev-parse', 'HEAD'], cwd);
}

export function userName(cwd) {
  const r = run(['config', 'user.name'], cwd);
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : 'unknown';
}

/** Paths whose content differs between `commit` and the working tree, untracked files included. */
export function changedSince(commit, cwd) {
  const tracked = git(['diff', '--name-only', commit, '--'], cwd);
  const untracked = git(['ls-files', '--others', '--exclude-standard'], cwd);
  return [...new Set([...lines(tracked), ...lines(untracked)])];
}

/** True when `ref` names a commit. */
export function refExists(ref, cwd) {
  return run(['rev-parse', '-q', '--verify', `${ref}^{commit}`], cwd).status === 0;
}

/** Commits in `base..HEAD`, oldest first: [{ sha, subject, files }]. Merge commits list no files. */
export function commitsSince(base, cwd) {
  const out = git(['log', '--reverse', '--no-renames', '--name-only', '--format=%x00%H%x09%s', `${base}..HEAD`], cwd);
  return out.split('\0').filter((c) => c.trim()).map((c) => {
    const [head, ...files] = c.split('\n');
    const [sha, subject = ''] = head.split('\t');
    return { sha, subject, files: files.map((f) => f.trim()).filter(Boolean) };
  });
}

/** Uncommitted paths: staged, unstaged and untracked. */
export function dirtyPaths(cwd) {
  const out = run(['status', '--porcelain', '--untracked-files=all'], cwd).stdout;
  return out.split('\n').filter(Boolean).map((line) => {
    const p = line.slice(3);
    const arrow = p.indexOf(' -> ');
    return arrow === -1 ? p : p.slice(arrow + 4);
  });
}

/** Absolute path of a file inside the repository's git directory (per worktree). */
export function gitPath(name, cwd) {
  const p = git(['rev-parse', '--git-path', name], cwd);
  return p.startsWith('/') ? p : `${cwd}/${p}`;
}

function lines(text) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean);
}

/**
 * Switches to the feature's branch (`<featureBranch><id>`), creating it from the base branch when it does not exist.
 * Returns { branch, action: 'on' | 'switched' | 'created' }.
 */
export function switchToFeature(project, id) {
  const branch = `${project.config.featureBranch}${id}`;
  if (currentBranch(project.root) === branch) return { branch, action: 'on' };
  if (refExists(`refs/heads/${branch}`, project.root)) {
    git(['switch', '-q', branch], project.root);
    return { branch, action: 'switched' };
  }
  const base = project.config.base;
  if (!refExists(base, project.root)) throw new FwError(`the base branch ${base} has no commits to start ${branch} from (base in config.json).`);
  git(['switch', '-q', '-c', branch, base], project.root);
  return { branch, action: 'created' };
}

export const BRANCH_ACTION = { on: 'On', switched: 'Switched to', created: 'Created from the base and switched to' };
