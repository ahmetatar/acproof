import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { isStartedEvaluator } from './agents.js';
import { git, gitInput, gitPath } from './git.js';
import {
  PLUGIN_IS_CHECKOUT, PROJECT_SETTINGS, keepPermissionsOnly, onlyPermissions, pluginFiles, settingsFiles,
} from './harness.js';
import { hashFile, protectedPaths, sha256 } from './lock.js';
import { findProject } from './project.js';

/**
 * Only fw writes the guarded files (lock.json, reports, approved specs and AC tests, config.json once approved, the
 * approved design system). The hook does not read a Bash command to guess what it writes; it compares the files
 * before and after it:
 *   PreToolUse   snapshotBash: the git blob of every guarded file (written to the object store, so it can be restored)
 *   PostToolUse  checkBash: a guarded file that changed to content nothing vouches for is put back; a commit made by
 *                the command that carries such content is reported.
 * A Bash call in the background is checked when it starts, not when it ends: what it writes later gets past this.
 * Content is vouched for when fw wrote it (the ledger fw keeps in .git; fw judge's writes only for an evaluator, the
 * human's commands' never), when it matches its lock.json hash, when it
 * is in the file's history on a ref that existed before the command (git switch, checkout, rebase), or, for the
 * working tree, when it is what HEAD has.
 * The same snapshot covers the harness (harness.js): Claude Code's settings, where a change to anything but
 * "permissions" is put back, and the plugin's own files, put back (or, in a git checkout of the plugin, reported).
 */

const LEDGER = 'fw-written.json';
const KEEP = 20;
const DAY = 24 * 60 * 60 * 1000;

/** Every path only fw may write: the protected paths, and lock.json and the reports of every feature folder. */
export function guardedPaths(project) {
  const paths = new Set(protectedPaths(project));
  const dir = project.abs(project.featuresDir);
  if (existsSync(dir)) {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      const f = project.feature(d.name);
      paths.add(f.lock).add(f.report).add(f.reportMd);
    }
  }
  return [...paths].sort();
}

/**
 * fw calls this after it writes (or removes) a guarded file. `by`: which command wrote it, and so who may:
 *   fw     fw verify, fw design build/init: anyone; the hook accepts the change
 *   judge  fw judge: accepted only in a Bash call of an evaluator started the allowed way (agents.js)
 *   human  fw approve, signoff, reopen, design approve/reopen: never accepted in a Bash call of the agent
 * Never throws.
 */
export function recordWrites(project, paths, by = 'fw') {
  try {
    const file = gitPath(LEDGER, project.root);
    const ledger = readJson(file) ?? {};
    const now = blobs(project, paths);
    const written = (ledger[by] ??= {});
    for (const p of paths) written[p] = [...(written[p] ?? []), now[p]].slice(-KEEP);
    writeFileSync(file, `${JSON.stringify(ledger)}\n`);
  } catch {
    // the hook then treats the write as unvouched; it never blocks fw itself
  }
}

/** Before a Bash call: the guarded files as they are. Never throws. */
export function snapshotBash(project, input) {
  try {
    const file = snapshotFile(input);
    mkdirSync(dirname(file), { recursive: true });
    prune(dirname(file));
    const snap = {
      root: project.root,
      at: Math.floor(Date.now() / 1000),
      head: revParse(project, 'HEAD'),
      refs: refs(project),
      byEvaluator: isStartedEvaluator(project, input),
      files: blobs(project, guardedPaths(project), true),
      harness: blobs(project, harnessPaths(project), true),
    };
    writeFileSync(file, JSON.stringify(snap));
  } catch {
    // never block a command because the snapshot failed
  }
}

/** After a Bash call: what it changed that only fw may change, with the working tree put back; null when nothing. */
export function checkBash(input) {
  const file = snapshotFile(input);
  const snap = readJson(file);
  if (!snap) return null;
  rmSync(file, { force: true });
  const project = findProject(snap.root);
  if (!project) return null;
  try {
    return problems(project, snap);
  } catch {
    return null;
  }
}

function problems(project, snap) {
  const head = revParse(project, 'HEAD');
  // A path guarded only after the command (its feature was approved in it) was the agent's to change before;
  // of those, only lock.json and reports are checked, which nothing but fw writes.
  const added = guardedPaths(project).filter((p) => !(p in snap.files) && /(^|\/)(lock|report)\.(json|md)$/.test(p));
  const paths = [...Object.keys(snap.files), ...added].sort();
  const vouch = voucher(project, snap);
  const out = [];

  const committed = new Set(); // paths a commit made by the command changed to content nothing vouches for
  if (head && head !== snap.head) {
    for (const { sha, changes } of newCommits(project, snap, paths)) {
      for (const [p, blob] of changes) {
        if (vouch(p, blob, () => blobSha(project, blob))) continue;
        committed.add(p);
        out.push(`commit ${sha.slice(0, 12)} changed ${p}: undo that commit`);
      }
    }
  }

  const atHead = head ? treeBlobs(project, head, paths) : {};
  const now = blobs(project, paths);
  for (const p of paths) {
    const blob = now[p];
    const headVouches = !committed.has(p) && blob === (atHead[p] ?? null);
    if (headVouches || vouch(p, blob, () => hashFile(project, p))) continue;
    const target = head === snap.head || committed.has(p) ? snap.files[p] ?? null : atHead[p] ?? null;
    restore(project, p, target);
    out.push(`${p} was ${change(target, blob)}; put back as it was`);
  }

  out.push(...harnessProblems(project, snap, head));

  if (!out.length) return null;
  return [
    'BLOCKED by feature-workflow: this command changed files only fw or the human change (an approved spec, its AC',
    'tests, lock.json, reports, config.json once approved, the approved design system, Claude Code settings, the plugin):',
    ...out.map((o) => `  - ${o}`),
    'Change them only through fw; an approved spec or design changes only through a human (fw reopen, fw design reopen).',
  ].join('\n');
}

/** Absolute paths of the harness files: the settings and every file of the plugin. */
function harnessPaths(project) {
  return [...new Set([...settingsFiles(project), ...pluginFiles()])].sort();
}

/** The harness files the command changed, each put back (settings: all but "permissions"). */
function harnessProblems(project, snap, head) {
  if (!snap.harness) return [];
  const settings = new Set(settingsFiles(project));
  const repoSettings = new Map(PROJECT_SETTINGS.map((rel) => [project.abs(rel), rel]));
  const paths = [...new Set([...Object.keys(snap.harness), ...harnessPaths(project)])].sort();
  const now = blobs(project, paths);
  const headSettings = head ? treeBlobs(project, head, PROJECT_SETTINGS) : {};
  const out = [];
  for (const p of paths) {
    const before = snap.harness[p] ?? null;
    const blob = now[p];
    if (blob === before) continue;
    if (settings.has(p)) {
      const rel = repoSettings.get(p);
      // a tracked settings file as another branch or commit had it before the command (git switch)
      if (rel && head !== snap.head && blob && blob === headSettings[rel] && historyBlobs(project, snap, rel).has(blob)) continue;
      const beforeText = blobText(project, before);
      const afterText = readText(p);
      if (onlyPermissions(beforeText, afterText)) continue;
      const fixed = keepPermissionsOnly(beforeText, afterText);
      if (fixed == null) rmSync(p, { force: true });
      else writeFileSync(p, fixed);
      out.push(`${p}: only "permissions" may change; the rest was put back`);
      continue;
    }
    if (PLUGIN_IS_CHECKOUT) {
      out.push(`${p} (the plugin) was ${change(before, blob)}: undo it`);
      continue;
    }
    restore(project, p, before);
    out.push(`${p} (the plugin) was ${change(before, blob)}; put back as it was`);
  }
  return out;
}

/** (path, blob, sha) → true when the content is vouched for. `sha`: a function giving its sha256, for the lock check. */
function voucher(project, snap) {
  const ledger = readJson(gitPath(LEDGER, project.root)) ?? {};
  const locked = lockedHashes(project, snap);
  const history = new Map();
  return (p, blob, sha) => {
    if ((snap.files[p] ?? null) === blob) return true;
    if (ledger.fw?.[p]?.includes(blob)) return true;
    if (snap.byEvaluator && ledger.judge?.[p]?.includes(blob)) return true;
    if (blob && locked.has(p) && sha() === locked.get(p)) return true;
    if (!blob) return false; // an absence is vouched for only by the snapshot, fw or HEAD
    if (!history.has(p)) history.set(p, historyBlobs(project, snap, p));
    return history.get(p).has(blob);
  };
}

/**
 * sha256 of each locked file, from the lock.json files (every feature's, the design system's) as they were before
 * the command: a lock.json the command wrote vouches for nothing.
 */
function lockedHashes(project, snap) {
  const out = new Map();
  for (const [p, blob] of Object.entries(snap.files)) {
    if (!blob || !/(^|\/)lock\.json$/.test(p)) continue;
    try {
      for (const [file, hash] of Object.entries(JSON.parse(blobText(project, blob)).files || {})) out.set(file, hash);
    } catch {
      // a broken lock vouches for nothing
    }
  }
  return out;
}

/** Every version of `p` in the history of the refs that existed before the command. */
function historyBlobs(project, snap, p) {
  const revs = [...new Set([...(snap.refs || []), ...(snap.head ? [snap.head] : [])])];
  const out = new Set();
  if (!revs.length) return out;
  const raw = gitInput(['log', '--format=', '--raw', '--no-abbrev', '--no-renames', '--stdin', '--', p], `${revs.join('\n')}\n`, project.root);
  for (const line of raw.split('\n')) {
    if (!line.startsWith(':')) continue;
    for (const id of line.split(/\s+/).slice(2, 4)) if (blobOrNull(id)) out.add(id);
  }
  return out;
}

/** Commits the command made (not on any ref before it, committed since it started): [{ sha, changes: [[path, blob]] }]. */
function newCommits(project, snap, paths) {
  const revs = ['HEAD', ...(snap.refs || []).map((r) => `^${r}`), ...(snap.head ? [`^${snap.head}`] : [])];
  const out = gitInput(
    ['log', '-m', '--raw', '--no-abbrev', '--no-renames', '--format=%x00%H', `--since=@${snap.at - 5}`, '--stdin', '--', ...paths],
    `${revs.join('\n')}\n`,
    project.root,
  );
  return out.split('\0').filter((c) => c.trim()).map((c) => {
    const [sha, ...lines] = c.split('\n');
    const changes = lines.filter((l) => l.startsWith(':')).map((l) => {
      const [meta, path] = l.split('\t');
      return [path, blobOrNull(meta.split(/\s+/)[3])];
    });
    return { sha: sha.trim(), changes };
  });
}

/** Each path's blob in `rev` (null: absent). */
function treeBlobs(project, rev, paths) {
  const out = {};
  const raw = git(['ls-tree', '-z', rev, '--', ...paths], project.root);
  for (const entry of raw.split('\0').filter(Boolean)) {
    const [meta, path] = entry.split('\t');
    out[path] = meta.split(/\s+/)[2];
  }
  return out;
}

/** Each path's blob in the working tree (null: absent). `write`: also store the content, so it can be restored. */
function blobs(project, paths, write = false) {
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

function restore(project, p, blob) {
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

function change(before, after) {
  if (!before) return 'added';
  return after ? 'changed' : 'removed';
}

function blobText(project, blob) {
  if (!blob) return null;
  const r = spawnSync('git', ['cat-file', 'blob', blob], { cwd: project.root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}

function readText(abs) {
  try {
    return readFileSync(abs, 'utf8');
  } catch {
    return null;
  }
}

/** Repo-relative paths are the guarded files; absolute ones the harness's. */
function absPath(project, p) {
  return p.startsWith('/') ? p : project.abs(p);
}

function blobSha(project, blob) {
  if (!blob) return null;
  const r = spawnSync('git', ['cat-file', 'blob', blob], { cwd: project.root, maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? sha256(r.stdout) : null;
}

function revParse(project, rev) {
  try {
    return git(['rev-parse', '-q', '--verify', rev], project.root) || null;
  } catch {
    return null;
  }
}

function refs(project) {
  const out = git(['for-each-ref', '--format=%(objectname)', 'refs/heads', 'refs/remotes', 'refs/tags'], project.root);
  return [...new Set(out.split('\n').filter(Boolean))];
}

function blobOrNull(id) {
  return !id || /^0+$/.test(id) ? null : id;
}

function isFile(abs) {
  try {
    return statSync(abs).isFile();
  } catch {
    return false;
  }
}

/** One snapshot per tool call, outside the repository, so the check finds it whatever the command's cwd. */
function snapshotFile(input) {
  const safe = (s) => String(s ?? '').replace(/[^\w-]/g, '_');
  return join(tmpdir(), 'fw-bash', `${safe(input.session_id)}-${safe(input.tool_use_id ?? 'last')}.json`);
}

/** Snapshots whose check never came (a denied command): removed after a day. */
function prune(dir) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    try {
      if (Date.now() - statSync(abs).mtimeMs > DAY) rmSync(abs, { force: true });
    } catch {
      // another session removed it
    }
  }
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}
