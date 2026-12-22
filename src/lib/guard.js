import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { hashFile, protectedPaths, sha256 } from './approval.js';
import { readJson, readText } from './core.js';
import { blobOrNull, blobText, blobs, git, gitInput, gitPath, refs, restore, revParse, treeBlobs } from './git.js';
import {
  PROJECT_SETTINGS, isCheckoutFile, keepPermissionsOnly, onlyPermissions, pluginFiles, settingsFiles,
} from './harness.js';
import { findProject } from './project.js';

/**
 * What the hook guards, beyond what it can block up front:
 *   bash       the files only acproof writes, compared before and after each Bash call, and put back
 *   evaluator  the record of evaluators started the allowed way, the only ones that may run acproof judge
 */

/** @typedef {import('./project.js').Project} Project */

// ── bash ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/*
 * Only acproof writes the guarded files (lock.json, reports, approved specs and AC tests, config.json once approved,
 * the files an extension locks). The hook does not read a Bash command to guess what it writes; it compares the files
 * before and after it:
 *   PreToolUse   snapshotBash: the git blob of every guarded file (written to the object store, so it can be restored)
 *   PostToolUse  checkBash: a guarded file that changed to content nothing vouches for is put back; a commit the
 *                command brought onto HEAD, a branch or a tag (whatever its date) that carries such content is reported.
 *                Commits a remote branch has are the remote's: a git pull brings a teammate's approval. So a remote
 *                branch the command writes itself (update-ref) gets past this, as do the snapshots, which the command
 *                can rewrite; acproof check in CI is the check of both.
 * A Bash call in the background is checked when it starts, not when it ends: what it writes later gets past this.
 * Content is vouched for when acproof wrote it (the ledger acproof keeps in .git; acproof judge's writes only for an
 * evaluator, the human's commands' never), when it matches its lock.json hash, when it
 * is in the file's history on a ref that existed before the command (git switch, checkout, rebase), or, for the
 * working tree, when it is what HEAD has.
 * Content the check found unvouched is flagged in the ledger, and nothing vouches for it afterwards, not HEAD or the
 * history: a command that commits it and a later one that checks it out of HEAD are both put back, and while HEAD
 * holds it the feature is lock-broken (flaggedAtHead), so the commit must be reverted.
 * The same snapshot covers the harness (harness.js): Claude Code's settings, where a change to anything but
 * "permissions" is put back, and the plugin's own files, put back (or, in a git checkout of the plugin, reported).
 */

export const LEDGER = 'acproof-written.json';
const KEEP = 20;
const KEEP_FLAGGED = 50;
const DAY = 24 * 60 * 60 * 1000;

/**
 * Every path only acproof may write: the protected paths, and lock.json and the reports of every feature folder.
 * @param {Project} project
 * @returns {string[]} repo-relative, sorted
 */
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
 * acproof calls this after it writes (or removes) a guarded file. Never throws.
 * @param {Project} project
 * @param {string[]} paths repo-relative
 * @param {'acproof' | 'judge' | 'human'} [by] which command wrote it, and so who may:
 *   acproof  acproof verify, acproof ext add, an extension's build steps: anyone; the hook accepts the change
 *   judge    acproof judge: accepted only in a Bash call of an evaluator started the allowed way
 *            (see isStartedEvaluator), or in one that ran while such an evaluator's acproof judge did
 *   human    acproof approve, signoff, reopen and the extensions' human commands: never accepted in a Bash call of
 *            the agent
 */
export function recordWrites(project, paths, by = 'acproof') {
  try {
    const file = gitPath(LEDGER, project.root);
    const ledger = readJson(file) ?? {};
    const now = blobs(project, paths);
    const written = (ledger[by] ??= {});
    for (const p of paths) written[p] = [...(written[p] ?? []), now[p]].slice(-KEEP);
    writeFileSync(file, `${JSON.stringify(ledger)}\n`);
  } catch {
    // the hook then treats the write as unvouched; it never blocks acproof itself
  }
}

/** Adds the unvouched content a command wrote to the ledger's `flagged` list. Never throws. */
function recordFlagged(project, entries) {
  if (!entries.length) return;
  try {
    const file = gitPath(LEDGER, project.root);
    const ledger = readJson(file) ?? {};
    const flagged = (ledger.flagged ??= {});
    for (const [p, blob] of entries) {
      if (blob && !(flagged[p] ?? []).includes(blob)) flagged[p] = [...(flagged[p] ?? []), blob].slice(-KEEP_FLAGGED);
    }
    writeFileSync(file, `${JSON.stringify(ledger)}\n`);
  } catch {
    // without the record a later checkout from HEAD is not caught; acproof check in CI still is the wall
  }
}

/**
 * The paths among `paths` whose content at HEAD the Bash check flagged: a command committed it around acproof.
 * @param {Project} project
 * @param {string[]} paths repo-relative
 * @returns {string[]}
 */
export function flaggedAtHead(project, paths) {
  try {
    const flagged = readJson(gitPath(LEDGER, project.root))?.flagged ?? {};
    const candidates = paths.filter((p) => flagged[p]?.length);
    if (!candidates.length) return [];
    const head = revParse(project, 'HEAD');
    if (!head) return [];
    const atHead = treeBlobs(project, head, candidates);
    return candidates.filter((p) => atHead[p] && flagged[p].includes(atHead[p]));
  } catch {
    return [];
  }
}

/**
 * Before a Bash call: records the guarded files as they are. Never throws.
 * @param {Project} project
 * @param {object} input the PreToolUse hook's JSON
 */
export function snapshotBash(project, input) {
  try {
    const file = snapshotFile(input);
    mkdirSync(dirname(file), { recursive: true });
    prune(dirname(file));
    const snap = {
      root: project.root,
      head: revParse(project, 'HEAD'),
      refs: refs(project),
      byEvaluator: isStartedEvaluator(project, input),
      at: Date.now(),
      files: blobs(project, guardedPaths(project), true),
      harness: blobs(project, harnessPaths(project), true),
    };
    writeFileSync(file, JSON.stringify(snap));
  } catch {
    // never block a command because the snapshot failed
  }
}

/**
 * After a Bash call: what it changed that only acproof may change, with the working tree put back.
 * @param {object} input the PostToolUse hook's JSON
 * @returns {string | null} the message for the agent; null when nothing (or no snapshot to compare with). A check that
 *   fails says so: silent, it would leave a changed file in place unseen.
 */
export function checkBash(input) {
  const file = snapshotFile(input);
  const snap = readJson(file);
  if (!snap) return null;
  rmSync(file, { force: true });
  const project = findProject(snap.root);
  if (!project) return null;
  endJudging(project, input);
  try {
    return problems(project, { ...snap, judged: judgedDuring(project, snap.at) });
  } catch (e) {
    return [
      `acproof could not check what this command changed (${e?.message ?? e}), so a file only acproof or the`,
      'human change may have changed and stayed so. Tell the human. acproof check in CI still checks the branch.',
    ].join('\n');
  }
}

/** The guarded files (and harness files) the command changed, each put back or its commit reported; null when none. */
function problems(project, snap) {
  const head = revParse(project, 'HEAD');
  // A path guarded only after the command (its feature was approved in it) was the agent's to change before;
  // of those, only lock.json and reports are checked, which nothing but acproof writes.
  const added = guardedPaths(project).filter((p) => !(p in snap.files) && /(^|\/)(lock|report)\.(json|md)$/.test(p));
  const paths = [...Object.keys(snap.files), ...added].sort();
  const { vouch, isFlagged } = voucher(project, snap);
  const out = [];
  const flag = [];

  const committed = new Set(); // paths a commit made by the command on HEAD changed to content nothing vouches for
  // Every ref that moved, not only HEAD: a branch written without checking it out (commit-tree, update-ref) would
  // otherwise put its content into the history the next command's check trusts.
  const before = new Set(snap.refs || []);
  if (head && (head !== snap.head || refs(project).some((r) => !before.has(r)))) {
    for (const { sha, onHead, changes } of newCommits(project, snap, paths)) {
      for (const [p, blob] of changes) {
        if (vouch(p, blob, () => blobSha(project, blob))) continue;
        flag.push([p, blob]);
        if (onHead) {
          committed.add(p);
          out.push(`commit ${sha.slice(0, 12)} changed ${p}: drop that commit, or commit the file as it is put back below (until then the feature is lock-broken)`);
        } else {
          out.push(`commit ${sha.slice(0, 12)} on a branch or tag changed ${p}: delete that branch or tag; nothing vouches for that content now`);
        }
      }
    }
  }

  const atHead = head ? treeBlobs(project, head, paths) : {};
  const now = blobs(project, paths);
  for (const p of paths) {
    const blob = now[p];
    const headBlob = atHead[p] ?? null;
    const headVouches = !committed.has(p) && blob === headBlob && !isFlagged(p, blob);
    if (headVouches || vouch(p, blob, () => hashFile(project, p))) continue;
    flag.push([p, blob]);
    const before = snap.files[p] ?? null;
    const target = head === snap.head || committed.has(p) || isFlagged(p, headBlob) ? before : headBlob;
    restore(project, p, target);
    out.push(`${p} was ${change(target, blob)}; put back as it was`);
  }
  recordFlagged(project, flag);

  out.push(...harnessProblems(project, snap, head));

  if (!out.length) return null;
  return [
    'BLOCKED by acproof: this command changed files only acproof or the human change (an approved spec, its AC',
    'tests, lock.json, reports, config.json once approved, files an extension locks, Claude Code settings, the plugin):',
    ...out.map((o) => `  - ${o}`),
    'Change them only through acproof; what a human approved changes only through a human (acproof reopen, or the extension\'s reopen).',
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
    if (isCheckoutFile(p)) {
      out.push(`${p} (the plugin) was ${change(before, blob)}: undo it`);
      continue;
    }
    restore(project, p, before);
    out.push(`${p} (the plugin) was ${change(before, blob)}; put back as it was`);
  }
  return out;
}

/**
 * vouch: (path, blob, sha) → true when the content is vouched for. `sha`: a function giving its sha256, for the lock
 * check. isFlagged: (path, blob) → true for content an earlier check found unvouched; nothing vouches for it.
 */
function voucher(project, snap) {
  const ledger = readJson(gitPath(LEDGER, project.root)) ?? {};
  // read the lock.json files only when a changed file needs them: most commands change no guarded file
  let lockedMap;
  const locked = () => (lockedMap ??= lockedHashes(project, snap));
  const history = new Map();
  const isFlagged = (p, blob) => Boolean(blob) && Boolean(ledger.flagged?.[p]?.includes(blob));
  const vouch = (p, blob, sha) => {
    if ((snap.files[p] ?? null) === blob) return true;
    if (isFlagged(p, blob)) return false;
    if (ledger.acproof?.[p]?.includes(blob)) return true;
    if ((snap.byEvaluator || snap.judged) && ledger.judge?.[p]?.includes(blob)) return true;
    if (blob && locked().has(p) && sha() === locked().get(p)) return true;
    if (!blob) return false; // an absence is vouched for only by the snapshot, acproof or HEAD
    if (!history.has(p)) history.set(p, historyBlobs(project, snap, p));
    return history.get(p).has(blob);
  };
  return { vouch, isFlagged };
}

/**
 * sha256 of each locked file, from the lock.json files (every feature's, an extension's) as they were before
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

/**
 * Commits the command brought onto HEAD, a branch or a tag: [{ sha, onHead, changes: [[path, blob]] }].
 * Not on any ref before the command, whatever their date (a committer date is the command's to set). Commits a remote
 * branch has (a git pull or fetch in the command) are the remote's, as before: acproof check in CI is their check.
 */
function newCommits(project, snap, paths) {
  const known = [...(snap.refs || []), ...(snap.head ? [snap.head] : []), ...refs(project, ['refs/remotes'])].map((r) => `^${r}`);
  const log = (tips) => gitInput(
    ['log', '-m', '--raw', '--no-abbrev', '--no-renames', '--format=%x00%H', '--stdin', '--', ...paths],
    `${[...tips, ...known].join('\n')}\n`,
    project.root,
  );
  const onHead = new Set(gitInput(['rev-list', '--stdin'], `${['HEAD', ...known].join('\n')}\n`, project.root).split('\n').filter(Boolean));
  return log(['HEAD', ...refs(project, ['refs/heads', 'refs/tags'])]).split('\0').filter((c) => c.trim()).map((c) => {
    const [sha, ...lines] = c.split('\n');
    const changes = lines.filter((l) => l.startsWith(':')).map((l) => {
      const [meta, path] = l.split('\t');
      return [path, blobOrNull(meta.split(/\s+/)[3])];
    });
    return { sha: sha.trim(), onHead: onHead.has(sha.trim()), changes };
  });
}

/** How a file changed, for the message: added, changed or removed. */
function change(before, after) {
  if (!before) return 'added';
  return after ? 'changed' : 'removed';
}

/** The sha256 of a blob's bytes, to compare with a lock.json hash; null for no blob. */
function blobSha(project, blob) {
  if (!blob) return null;
  const r = spawnSync('git', ['cat-file', 'blob', blob], { cwd: project.root, maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? sha256(r.stdout) : null;
}

/** One snapshot per tool call, outside the repository, so the check finds it whatever the command's cwd. */
function snapshotFile(input) {
  const safe = (s) => String(s ?? '').replace(/[^\w-]/g, '_');
  return join(tmpdir(), 'acproof-bash', `${safe(input.session_id)}-${safe(input.tool_use_id ?? 'last')}.json`);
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

// ── evaluator ────────────────────────────────────────────────────────────────────────────────────────────────────────

/*
 * The evaluator is the plugin's agent, which Claude Code names `acproof:evaluator` (a project agent cannot
 * take a name with a colon). It runs `acproof judge` only when it was started the one way the verify skill starts it:
 *   PreToolUse (Agent)  the call names only the prompt "Evaluate <id>" (no model, effort or other override);
 *                       recordSpawn notes it for this session and prompt
 *   SubagentStart       recordStart pairs the evaluator that starts with that note and keeps its agent id
 *   PreToolUse (Bash)   acproof judge runs only inside a kept agent id; SendMessage to one is blocked, so nobody adds
 *                       to its instructions
 * An evaluator started any other way (another prompt, a workflow script) has no note and cannot judge.
 */

/** The evaluator agent's name, as Claude Code gives it in `subagent_type` and `agent_type`. */
export const EVALUATOR = 'acproof:evaluator';
const EVALUATORS_FILE = 'acproof-evaluators.json';
const SPAWN_KEYS = new Set(['description', 'prompt', 'subagent_type', 'run_in_background']);
const HOUR = 60 * 60;
const KEEP_EVALUATORS = 50;
/** How long an acproof judge call whose end no hook reported counts as running (ms). */
const JUDGING_MAX = 60 * 1000;

/**
 * Why this Agent call may not start the evaluator.
 * @param {Project} project
 * @param {Record<string, unknown>} args the Agent tool's input
 * @returns {string | null} null when it may, and for any other agent
 */
export function spawnProblem(project, args) {
  if (args.subagent_type !== EVALUATOR) return null;
  const extra = Object.keys(args).filter((k) => !SPAWN_KEYS.has(k));
  if (extra.length) return `start ${EVALUATOR} as its definition sets it up: no ${extra.join(', ')}.`;
  const m = /^Evaluate ([a-z0-9][a-z0-9-]*)$/.exec(String(args.prompt ?? '').trim());
  if (!m || !project.featureIds().includes(m[1])) {
    return `the evaluator's prompt is "Evaluate <id>" for a feature with a spec, and nothing else: it reads the rest itself.`;
  }
  return null;
}

/**
 * After spawnProblem allowed an Agent call that starts the evaluator: notes it for this session and prompt.
 * @param {Project} project
 * @param {object} input the PreToolUse hook's JSON
 */
export function recordSpawn(project, input) {
  updateEvaluators(project, (state) => {
    state.pending.push({ key: spawnKey(input), at: nowSeconds() });
  });
}

/**
 * SubagentStart: an evaluator that a recorded spawn started is kept; any other is not.
 * @param {Project} project
 * @param {object} input the SubagentStart hook's JSON
 */
export function recordStart(project, input) {
  if (input.agent_type !== EVALUATOR || !input.agent_id) return;
  updateEvaluators(project, (state) => {
    const i = state.pending.findIndex((p) => p.key === spawnKey(input));
    if (i === -1) return;
    state.pending.splice(i, 1);
    state.agents.push({ id: String(input.agent_id), at: nowSeconds() });
  });
}

/**
 * PreToolUse: a started evaluator's Bash call that runs acproof judge begins. Until endJudging, its writes may also show
 * up in the check of another Bash call that runs meanwhile (the builder's git status), which accepts them.
 * @param {Project} project
 * @param {object} input the PreToolUse hook's JSON
 */
export function recordJudging(project, input) {
  updateEvaluators(project, (state) => {
    state.judging.push({ call: snapshotFile(input), from: Date.now(), to: null });
  });
}

/** PostToolUse: the Bash call recordJudging recorded, if it is this one, is over. */
function endJudging(project, input) {
  const call = snapshotFile(input);
  if (!readEvaluators(project).judging.some((j) => j.call === call)) return;
  updateEvaluators(project, (state) => {
    for (const j of state.judging) if (j.call === call) j.to = Date.now();
  });
}

/** Whether a started evaluator's acproof judge ran at some time since `at` (ms). */
function judgedDuring(project, at) {
  return Number.isFinite(at) && readEvaluators(project).judging.some((j) => (j.to ?? j.from + JUDGING_MAX) >= at);
}

/**
 * True for a tool call made inside an evaluator that was started the verify skill's way.
 * @param {Project} project
 * @param {{ agent_type?: string, agent_id?: string }} input the hook's JSON
 * @returns {boolean}
 */
export function isStartedEvaluator(project, input) {
  return input.agent_type === EVALUATOR && Boolean(input.agent_id) && readEvaluators(project).agents.some((a) => a.id === String(input.agent_id));
}

/**
 * True when SendMessage's `to` names a kept evaluator.
 * @param {Project} project
 * @param {unknown} to an agent id, maybe with " [ref]"
 * @returns {boolean}
 */
export function isEvaluatorAddress(project, to) {
  const id = String(to ?? '').trim().split(/\s+/)[0];
  return Boolean(id) && readEvaluators(project).agents.some((a) => a.id === id);
}

/** Pairs a spawn with the SubagentStart it causes: the same session and prompt. */
function spawnKey(input) {
  return `${input.session_id ?? ''}\0${input.prompt_id ?? ''}`;
}

/** The time in seconds, as the record stores it. */
function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

/** The record: spawns waiting for their SubagentStart, the evaluators kept, and their acproof judge calls. */
function readEvaluators(project) {
  try {
    const state = JSON.parse(readFileSync(gitPath(EVALUATORS_FILE, project.root), 'utf8'));
    return { pending: Array.isArray(state.pending) ? state.pending : [], agents: Array.isArray(state.agents) ? state.agents : [], judging: Array.isArray(state.judging) ? state.judging : [] };
  } catch {
    return { pending: [], agents: [], judging: [] };
  }
}

/** Applies `change` to the record and writes it, dropping spawns older than an hour. Never throws. */
function updateEvaluators(project, change) {
  try {
    const state = readEvaluators(project);
    change(state);
    state.pending = state.pending.filter((p) => nowSeconds() - p.at < HOUR);
    state.agents = state.agents.slice(-KEEP_EVALUATORS);
    state.judging = state.judging.slice(-KEEP_EVALUATORS);
    writeFileSync(gitPath(EVALUATORS_FILE, project.root), `${JSON.stringify(state)}\n`);
  } catch {
    // without the record the evaluator cannot judge; acproof judge's block message says why
  }
}
