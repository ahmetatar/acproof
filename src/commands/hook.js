import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { WORKFLOWS_DIR, protectedPaths } from '../lib/approval.js';
import { EXIT, AcproofError, readJson, warn } from '../lib/core.js';
import { humanCommands, withHook } from '../lib/extensions.js';
import { git, gitPath } from '../lib/git.js';
import {
  EVALUATOR, checkBash, isEvaluatorAddress, isStartedEvaluator, recordJudging, recordSpawn, recordStart, snapshotBash, spawnProblem,
} from '../lib/guard.js';
import { harnessEditProblem } from '../lib/harness.js';
import { CALIBRATION, CONFIG_FILE, documentProblems, findProject } from '../lib/project.js';
import { closePhaseRun, isBuilding, phaseRun, phaseStates, returnToBase, savePhaseRun } from '../lib/phase.js';
import { NEXT_ACTION, exitCodeFor, featureState } from '../lib/state.js';
import { runningAcproof, swapPending } from '../lib/testroots.js';

/**
 * acproof hook: Claude Code's hooks call it with their JSON on stdin. It blocks what only the human or acproof may do,
 * guards the files only acproof writes across Bash calls, and, as the Stop hook, keeps the agent on an unfinished
 * feature.
 */

/** @typedef {import('../lib/project.js').Project} Project */

/**
 * Whether the loop runs, and why (recordLoop). feature: the checked-out branch's, null for none, undefined when not read yet.
 * @typedef {{ state: 'working' | 'waiting' | 'stopped', why: string, feature?: string | null }} LoopOutcome
 */

/** Exit code that makes Claude Code block the tool call and show stderr to the agent. */
const BLOCK = 2;

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
/** The tools that write a Markdown file: after them, the workflow's documents are checked. */
const DOC_TOOLS = new Set(['Edit', 'Write', 'MultiEdit']);
/** The core's commands only a human runs; the extensions add theirs (humanCommands in extension.js). */
const CORE_HUMAN = ['approve', 'reopen', 'signoff', 'overrule'];
/** /acproof:approve with --build: the human asked for the build too, so its turn goes on. */
const APPROVE_AND_BUILD = /^\s*\/(?:acproof:)?approve\s(?:.*\s)?--build(?:\s|$)/;
const RUNS_CHECKS = /\bacproof(?:\.js)?\s+(?:verify|gates)\b/;
const RUNS_VERIFY = /\b(?:acproof|acproof|acproof\.js)\s+verify\b/;
/** A heredoc's start, `<<'EOF'`; and one whose text only goes into a Markdown file (quoted, so nothing in it runs). */
const HEREDOC = /<<-?\s*(['"]?)([A-Za-z_]\w*)\1/;
const TO_MARKDOWN = /(?:^|[;&]|\s)cat\s*>>?\s*(['"]?)[^\s'"|;&<>()$`]+\.md\1\s*<<-?\s*(['"])\w+\2\s*(?:&&[^|]*)?$/;
/** A simple command up to the quote that opens the text of a commit, a pull request or an issue. */
const TAKES_TEXT = /^\s*(?:git\s+commit|gh\s+(?:pr|issue)\s+(?:create|edit|comment))\s(?:.*\s)?(?:-[a-z]*m|--message|-b|--body|-t|--title)[ =]$/s;
/** Shell text whose quotes can be told apart by reading it: nothing expands in it, and it has no comment. */
const PLAIN = /^(?:[^"'`$\\#]|"[^"`$\\]*"|'[^']*')*$/;
/** A line that opens a text argument with a quoted heredoc: `gh pr create --body "$(cat <<'EOF'`. */
const TEXT_HEREDOC = /^(.*)"\$\(\s*cat\s*<<-?\s*(['"])\w+\2\s*$/;
const RUNS_JUDGE = /\b(?:acproof|acproof|acproof\.js)\s+judge\b/;
const AGENT_TOOLS = new Set(['Agent', 'Task']);
/** The hook events that are not a PreToolUse: every other input is a tool call to allow or block. */
const OTHER_EVENTS = new Set(['PostToolUse', 'PostToolUseFailure', 'SessionStart', 'SubagentStart', 'UserPromptSubmit', 'Stop']);

let human = null;

/**
 * The human's commands, the core's and every extension's, as the hook finds them:
 *   only    `acproof approve`, or an extension's such as `acproof <name> approve`, in a Bash command
 *   slash   the plugins' slash commands for them, e.g. in a `claude -p "/acproof:approve <id>"` the agent starts
 *   prompt  a prompt that is one of them: the turn reports its result, it does not build
 * @returns {{ commands: ReturnType<typeof humanCommands>, only: RegExp, slash: RegExp, prompt: RegExp }}
 */
function humanPatterns() {
  if (human) return human;
  const commands = humanCommands(CORE_HUMAN);
  const words = commands.map((c) => c.words.split(' ').map(escapeRe).join('\\s+')).join('|');
  const slashes = commands.map((c) => escapeRe(c.slash)).join('|');
  const prefix = `(?:(?:${[...new Set(commands.map((c) => escapeRe(c.plugin)))].join('|')}):)?`;
  human = {
    commands,
    only: new RegExp(`\\b(?:acproof|acproof|acproof\\.js)\\s+(${words})\\b`),
    slash: new RegExp(`(?:^|[\\s"'\`(=])\\/${prefix}(${slashes})\\b`),
    prompt: new RegExp(`^\\s*\\/${prefix}(?:${slashes})(?:\\s|$)`),
  };
  return human;
}

/** The text with every regular expression character escaped. */
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** acproof hook: reads one hook event on stdin and answers it with an exit code (2 blocks) and stderr. */
export const hook = {
  name: 'hook',
  summary: 'PreToolUse, PostToolUse, SessionStart, UserPromptSubmit, SubagentStart and Stop hook for Claude Code (reads the hook JSON on stdin)',
  usage: 'acproof hook',
  description: [
    'Blocks (exit 2) an agent that edits a locked file, lock.json or a report, or that runs',
    'acproof approve, acproof reopen, acproof signoff, acproof overrule or an extension\'s human command (acproof ext list); acproof judge outside',
    'the evaluator agent; acproof verify inside it. Also the files an extension locks; once a feature is',
    'approved (or an extension locks it), config.json. Where the workflow cannot load (config.json',
    'broken, an extension it names missing), it blocks every tool call until a human fixes that.',
    'A Bash command is not read for what it writes: PreToolUse records those files, and PostToolUse',
    '(and PostToolUseFailure) puts back any the command changed to content acproof did not write, and',
    'reports a commit it made with such content. The same goes for Claude Code\'s settings (all but',
    '"permissions", which Claude Code writes when the human allows a command) and the plugin\'s files.',
    'Text a heredoc only writes into a Markdown file (cat > spec.md <<\'EOF\'), and the message, title or body of a',
    'git commit, gh pr or gh issue command, is not read as a command.',
    'Only an evaluator started with exactly "Evaluate <id>" runs acproof judge: PreToolUse (Agent) checks',
    'the call and SubagentStart records the agent; nobody may SendMessage to it.',
    'Does nothing outside a project that uses the workflow.',
    'A brake, not a wall: acproof check in CI catches what gets past it.',
    '',
    'After an Edit, Write or MultiEdit of one of the workflow\'s documents (PLAN.md, spec.md,',
    'progress.md, an extension\'s), shows the agent what acproof lint finds wrong in it, with line and column.',
    'As the Stop hook (the loop): lets the agent stop while a subagent (the evaluator) or acproof verify or',
    'gates it started still runs in the background, since that wakes it when it ends. Else, on a feature branch (feature/<id>), blocks the agent from ending',
    'its turn while acproof status <id> exits 1, and tells it what is left, in the session that builds it',
    '(acproof start <id> --build, or --phase); a branch opened without it is left alone. It lets the agent stop when',
    'nothing changed since the last block, or after maxIterations blocks for one feature in one session.',
    'In a phase run (acproof start --phase), it then sends the agent on to the next feature of the phase it',
    'can move on, until none is left, nothing changed since the last move, or after maxIterations moves.',
    'While an extension waits on something that wakes the agent (acproof pr wait on CI), it does not move on.',
    'When it would let the agent stop, but the agent committed work this session and no commit',
    'touched the feature\'s progress.md, it asks once (per commit) for a progress entry. Once the',
    'feature is done, and the repository has a remote, it asks once (per commit) for HEAD to be pushed.',
    'Then the extensions the project uses may ask for more before it stops (their stop hook).',
    'When a phase run ends with every feature of the phase done and nothing uncommitted, it checks the base out.',
    'As the SessionStart hook: records where the session started (HEAD and time) for that check.',
    'As the UserPromptSubmit hook: records whether the prompt is one of the human\'s slash commands',
    '(/acproof:approve ... without --build); the Stop hook lets that turn end. Both also record whether the loop runs',
    '(.git/acproof-loop), for a dashboard to show; acproof itself never reads that.',
    'Off with "loop": false in config.json, or ACPROOF_LOOP=0 for one session.',
  ],
  options: {},
  run({ cwd }) {
    let input;
    try {
      input = JSON.parse(readFileSync(0, 'utf8') || '{}');
    } catch {
      return EXIT.OK;
    }
    if (input.hook_event_name === 'PostToolUse' && DOC_TOOLS.has(input.tool_name)) {
      const problems = editedDocumentProblems(input, cwd);
      if (!problems) return EXIT.OK;
      warn(problems);
      return BLOCK;
    }
    if (input.hook_event_name === 'PostToolUse' || input.hook_event_name === 'PostToolUseFailure') {
      if (input.tool_name !== 'Bash') return EXIT.OK;
      const changed = checkBash(input);
      if (!changed) return EXIT.OK;
      warn(changed);
      return BLOCK;
    }

    let project;
    try {
      project = findProject(input.cwd || cwd);
      if (project) enabled(project);
    } catch (e) {
      if (!(e instanceof AcproofError)) throw e;
      if (OTHER_EVENTS.has(input.hook_event_name)) return EXIT.OK; // never trap a session, a prompt or a stop
      warn(`BLOCKED by acproof: the workflow cannot load here, so nothing it guards can be checked: ${e.message}`, 'Stop and ask the human to fix it.');
      return BLOCK;
    }
    if (!project) return EXIT.OK;

    if (input.hook_event_name === 'SessionStart') {
      recordSession(project, input);
      return EXIT.OK;
    }
    if (input.hook_event_name === 'SubagentStart') {
      recordStart(project, input);
      return EXIT.OK;
    }
    if (input.hook_event_name === 'UserPromptSubmit') {
      recordPrompt(project, input);
      recordLoop(project, input, { state: 'working', why: 'prompt' });
      return EXIT.OK;
    }
    if (input.hook_event_name === 'Stop') {
      const outcome = { state: 'stopped', why: 'ended' };
      const left = stopReason(project, input, outcome);
      recordLoop(project, input, left ? { ...outcome, state: 'working', why: 'sent-back' } : outcome);
      if (!left) return EXIT.OK;
      warn(left);
      return BLOCK;
    }

    let reason;
    try {
      reason = blockReason(project, input, input.cwd || cwd);
    } catch (e) {
      // an extension's settings or code that fails here must not let the call through (exit 1 would)
      reason = `the workflow cannot check this call: ${e.message}. Stop and ask the human to fix it.`;
    }
    if (reason) {
      warn(`BLOCKED by acproof: ${reason}`);
      return BLOCK;
    }
    if (input.tool_name === 'Bash') snapshotBash(project, input);
    if (AGENT_TOOLS.has(input.tool_name) && input.tool_input?.subagent_type === EVALUATOR) recordSpawn(project, input);
    return EXIT.OK;
  },
};

/** Loads the project's extensions, so one that is missing or broken throws here (extensions.js). */
function enabled(project) {
  return project.extensions;
}

/**
 * What acproof lint finds wrong in the document an Edit, Write or MultiEdit just wrote (PostToolUse). Never throws: a
 * broken document or repository must not trap the agent.
 * @param {{ cwd?: string, tool_input?: { file_path?: string } }} input the hook's JSON
 * @param {string} cwd
 * @returns {string | null} the message for the agent, or null when the file is clean or not one of the documents
 */
function editedDocumentProblems(input, cwd) {
  try {
    const target = input.tool_input?.file_path;
    const project = target && findProject(input.cwd || cwd);
    if (!project) return null;
    const rel = project.toRel(target, input.cwd || cwd);
    const found = rel && documentProblems(project, rel);
    if (!found?.problems.length) return null;
    return [
      `${rel} does not read the way acproof reads it (the format: acproof card ${found.kind}). Fix it:`,
      ...found.problems.map((p) => `  - ${/^\d+:\d+ /.test(p) ? `${rel}:${p}` : p}`),
    ].join('\n');
  } catch {
    return null;
  }
}

/**
 * Why the agent may not make this tool call (PreToolUse).
 * @param {Project} project
 * @param {{ tool_name?: string, tool_input?: Record<string, any>, agent_type?: string }} input the hook's JSON
 * @param {string} cwd where relative paths in the call start
 * @returns {string | null} null when it may
 */
export function blockReason(project, input, cwd) {
  const tool = input.tool_name;
  const args = input.tool_input || {};
  const locked = protectedPaths(project);

  if (EDIT_TOOLS.has(tool)) {
    const target = args.file_path || args.notebook_path;
    if (!target) return null;
    const rel = project.toRel(target, cwd);
    if (rel && locked.has(rel)) return lockedMessage(project, rel);
    return harnessEditProblem(project, resolve(cwd, target), tool, args);
  }

  if (AGENT_TOOLS.has(tool)) return spawnProblem(project, args);

  if (tool === 'SendMessage' && isEvaluatorAddress(project, args.to)) {
    return 'the evaluator works from its prompt alone: do not message it. Start a new one with "Evaluate <id>" after acproof verify.';
  }

  if (tool === 'Bash') {
    const command = withoutWrittenText(String(args.command || ''));
    const { commands, only, slash } = humanPatterns();
    const byWords = only.exec(command);
    const bySlash = !byWords && slash.exec(command);
    if (byWords || bySlash) {
      const c = byWords
        ? commands.find((x) => x.words === byWords[1].split(/\s+/).join(' '))
        : commands.find((x) => x.slash === bySlash[1]);
      return `acproof ${c.words} is for the human. Stop and ask them to type /${c.plugin}:${c.slash} in this session.`;
    }
    if (input.agent_type === EVALUATOR && RUNS_VERIFY.test(command)) return 'the evaluator does not run acproof verify.';
    if (RUNS_JUDGE.test(command) && !isStartedEvaluator(project, input)) {
      return input.agent_type === EVALUATOR
        ? 'this evaluator was not started with only "Evaluate <id>": it cannot judge. Start a new one that way.'
        : `acproof judge is for the ${EVALUATOR} agent. Start it with "Evaluate <id>"; do not judge your own work.`;
    }
    if (RUNS_JUDGE.test(command)) recordJudging(project, input);
  }
  return null;
}

/**
 * A Bash command without the text it only writes: what a heredoc puts into a Markdown file, and the message, title or
 * body of a commit, a pull request or an issue. A spec or a commit that names a human's command is not a call of it.
 * All other text is kept (it may run), and so is any text where reading alone cannot tell the quotes apart.
 * @param {string} command
 * @returns {string}
 */
export function withoutWrittenText(command) {
  const lines = command.split('\n');
  const out = [];
  let kept = false; // a heredoc whose text stays: its quotes are not the command's
  for (let i = 0; i < lines.length; i += 1) {
    out.push(lines[i]);
    const start = HEREDOC.exec(lines[i]);
    if (!start) continue;
    const end = lines.findIndex((l, j) => j > i && l.replace(/^\t+/, '') === start[2]);
    const text = TEXT_HEREDOC.exec(lines[i]);
    const close = text && end !== -1 && /^\s*\)"(.*)$/.exec(lines[end + 1] ?? '');
    if (close && !kept && opensText([...out.slice(0, -1), text[1]].join('\n'))) {
      out[out.length - 1] = `${text[1]}""${close[1]}`;
      i = end + 1;
      continue;
    }
    if (end === -1) {
      kept = true;
      continue;
    }
    if (!TO_MARKDOWN.test(lines[i])) {
      kept = true;
      out.push(...lines.slice(i + 1, end));
    }
    out.push(lines[end]);
    i = end;
  }
  const rest = out.join('\n');
  return kept ? rest : withoutTextArguments(rest);
}

/** Whether a quote right after this shell text opens the text of a commit, a pull request or an issue. */
function opensText(before) {
  const joined = before.replaceAll('\\\n', ' ');
  return PLAIN.test(joined) && TAKES_TEXT.test(simpleCommands(joined).at(-1).join(''));
}

/** The command with each quoted text of a commit, a pull request or an issue emptied; unchanged when it is not PLAIN. */
function withoutTextArguments(command) {
  const joined = command.replaceAll('\\\n', ' ');
  if (!PLAIN.test(joined)) return command;
  return simpleCommands(joined).map((parts) => {
    let before = '';
    for (const part of parts) before += /^["']/.test(part) && TAKES_TEXT.test(before) ? '""' : part;
    return before;
  }).join('');
}

/** PLAIN text as simple commands, each a list of quoted and unquoted parts; the separators start the next one. */
function simpleCommands(text) {
  const commands = [[]];
  for (const [part] of text.matchAll(/"[^"]*"|'[^']*'|[;&|()<>\n]+|[^"';&|()<>\n]+/g)) {
    if (/^[;&|()<>\n]/.test(part)) commands.push([part], []);
    else commands.at(-1).push(part);
  }
  return commands;
}

/** Why a locked file may not be edited, and who can change it. */
function lockedMessage(project, rel) {
  for (const ext of withHook(project, 'lockedMessage')) {
    const message = ext.lockedMessage(project, rel);
    if (message) return message;
  }
  if (rel.startsWith(`${WORKFLOWS_DIR}/`)) return `${rel} runs acproof check in CI: once a feature is approved, only the human changes the CI workflows. Stop and ask them.`;
  if (rel === CONFIG_FILE) return `${CONFIG_FILE} is locked once a feature is approved, or an extension locks it (gates, the loop and the extensions live there): ask the human to change it.`;
  if (rel === CALIBRATION) return `${rel} holds the verdicts a human overruled, which the evaluator learns from: only the human adds to it (/acproof:overrule).`;
  return `${rel} is locked: an approved spec, its AC tests, lock.json and reports change only through a human (acproof reopen).`;
}

/**
 * The feature a branch builds: `<featureBranch><id>`, e.g. feature/search.
 * @param {Project} project
 * @param {string | null} branch
 * @returns {string | null} null for any other branch, or a feature with no spec
 */
export function branchFeature(project, branch) {
  const prefix = project.config.featureBranch;
  if (!branch || !branch.startsWith(prefix)) return null;
  const id = branch.slice(prefix.length);
  return project.featureIds().includes(id) ? id : null;
}

/**
 * The loop (one feature per run, on its branch): what is left before the agent may end its turn
 * (the feature, a progress entry, the push, then what the extensions ask). Never throws: a broken repository must not trap the agent.
 * @param {Project} project
 * @param {{ session_id?: string, background_tasks?: any[] }} input the Stop hook's JSON
 * @param {LoopOutcome} [outcome] filled in for recordLoop: why it may stop. It decides nothing.
 * @returns {string | null} null when it may stop
 */
export function stopReason(project, input, outcome = { state: 'stopped', why: 'ended' }) {
  if (process.env.ACPROOF_LOOP === '0' || project.config.loop === false) {
    outcome.why = 'loop-off';
    return null;
  }
  try {
    const id = branchFeature(project, git(['branch', '--show-current'], project.root));
    outcome.feature = id; // read here: phaseReason may check the base out
    const prompt = readJson(gitPath('acproof-prompt', project.root));
    if (prompt?.session === (input.session_id ?? '') && prompt.human) {
      outcome.why = 'human-command';
      return null;
    }
    if (wakesLater(project, input)) {
      Object.assign(outcome, { state: 'waiting', why: 'background' });
      return null;
    }
    const own = id && (loopReason(project, input, id, outcome) ?? progressReason(project, input, id) ?? pushReason(project, input, id)
      ?? extensionStopReason(project, input, id));
    if (own) return own;
    if (withHook(project, 'waiting').some((e) => e.waiting(project))) { // it wakes the agent when it ends: the run goes on then
      Object.assign(outcome, { state: 'waiting', why: 'extension' });
      return null;
    }
    return phaseReason(project, input, id) ?? pendingReason(project, input);
  } catch {
    Object.assign(outcome, { state: 'stopped', why: 'ended' });
    return null;
  }
}

/**
 * True while something the agent started still runs and wakes it when it ends: a subagent (the evaluator), or acproof
 * verify or gates in a background shell. The loop then asks nothing: this hook runs again after the wake. Another
 * background shell does not count: a dev server never ends.
 * @param {Project} project
 * @param {{ background_tasks?: Array<{ type?: string, status?: string, command?: string }> }} input
 * @returns {boolean}
 */
function wakesLater(project, input) {
  const running = (Array.isArray(input.background_tasks) ? input.background_tasks : []).filter((t) => t?.status === 'running');
  if (running.some((t) => t.type === 'subagent')) return true;
  return running.some((t) => t.type === 'shell' && RUNS_CHECKS.test(String(t.command ?? ''))) && Boolean(runningAcproof(project));
}

/**
 * A phase run (acproof start --phase): once the branch's feature lets the agent stop, the next feature of the phase it
 * can move on. While an extension waits on something (its waiting hook, such as CI on a pull request), it lets the
 * agent stop and keeps the run as it is: the wait wakes the agent, and the run goes on from there. Before it moves on,
 * the extensions say what a done feature of the phase still owes on its own branch (its pull request's CI). Ends the run, and
 * lets the agent stop, when no other feature of the phase is left to move on, when nothing changed since the last move
 * (no branch got a commit, the working tree is the same), or after maxIterations moves. The end is told to the
 * extensions (phaseEnd), and when every feature of the phase is done the base is checked out again.
 * @param {Project} project
 * @param {{ session_id?: string }} input
 * @param {string | null} id the checked-out branch's feature
 * @returns {string | null}
 */
function phaseReason(project, input, id) {
  const run = phaseRun(project, input.session_id ?? '');
  if (!run) return null;
  const rows = phaseStates(project, run.phase);
  for (const r of rows) {
    if (r.id === id || r.state !== 'done' || r.ref === project.config.base) continue;
    for (const ext of withHook(project, 'phaseStop')) {
      const reason = ext.phaseStop(project, { id: r.id, branch: r.ref, session: input.session_id ?? '' });
      if (reason) return reason;
    }
  }
  const left = rows.filter((r) => r.id !== id && exitCodeFor(r.state) === EXIT.NOT_DONE);
  const heads = git(['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads'], project.root);
  const fingerprint = createHash('sha256').update([heads, git(['status', '--porcelain'], project.root)].join('\0')).digest('hex');
  const moves = run.moves ?? 0;
  if (!left.length || run.fingerprint === fingerprint || moves >= project.config.maxIterations) {
    const features = rows.filter((r) => r.state === 'done' && r.ref !== project.config.base).map((r) => ({ id: r.id, branch: r.ref }));
    for (const ext of withHook(project, 'phaseEnd')) ext.phaseEnd(project, { features });
    if (rows.every((r) => r.state === 'done')) returnToBase(project);
    closePhaseRun(project); // last: a hook killed before it ends the run again at the next stop
    return null;
  }
  savePhaseRun(project, { ...run, fingerprint, moves: moves + 1 });
  const next = left[0];
  return [
    `PHASE ${run.phase} NOT FINISHED: ${left.map((r) => `${r.id} (${r.state})`).join(', ')} can still be moved on.`,
    `Next: commit what is left here, then acproof start ${next.id} --build and build it (implement skill).`,
    'If only a human can move them on, write it under "Blocked on" in their progress.md, commit, and stop again.',
    `(move ${moves + 1} of ${project.config.maxIterations})`,
  ].join('\n');
}

/** What an extension still asks for whatever branch is checked out and whichever session this is (its pending hook), or null. */
function pendingReason(project, input) {
  for (const ext of withHook(project, 'pending')) {
    const reason = ext.pending(project, { session: input.session_id ?? '' });
    if (reason) return reason;
  }
  return null;
}

/** What an extension this project uses still asks for before the agent stops (its stop hook), or null. */
function extensionStopReason(project, input, id) {
  const exts = withHook(project, 'stop');
  if (!exts.length) return null;
  const done = exitCodeFor(featureState(project, id, { strict: true }).state) === EXIT.OK;
  for (const ext of exts) {
    const reason = ext.stop(project, { id, session: input.session_id ?? '', done });
    if (reason) return reason;
  }
  return null;
}

/** What is left of the feature, or null when the loop lets the agent stop (outcome.why says when that is not the feature's state). */
function loopReason(project, input, id, outcome) {
  const { state, reasons } = featureState(project, id, { strict: true });
  if (exitCodeFor(state) !== EXIT.NOT_DONE) return null;
  if (!isBuilding(project, input.session_id ?? '', id)) return null; // an open branch is not a request to build

  const uncommitted = git(['diff', '--name-only', 'HEAD', '--'], project.root);
  const lines = [
    `NOT FINISHED: ${id} is ${state}. Keep going; end your turn only when acproof status ${id} exits 0 or 2.`,
    `Next: ${NEXT_ACTION[state].replaceAll('<id>', id)}`,
    ...reasons.map((r) => `  - ${r}`),
  ];
  const running = runningAcproof(project);
  if (running) lines.push(`${running.what} is still running (pid ${running.pid}): wait for it to finish; do not change the test roots or start another acproof run meanwhile.`);
  else if (swapPending(project)) lines.push('An interrupted acproof run left the approved test roots in place of yours: run acproof gates first, it puts yours back.');
  else if (uncommitted) lines.push('Uncommitted changes; commit them:', ...uncommitted.split('\n').map((p) => `  - ${p}`));
  lines.push(
    `If only a human can decide what comes next, write it under "Blocked on" in ${project.feature(id).progress},`,
    'commit, and stop again. If the human told you to stop, or did not ask for this build, stop now.',
  );
  const message = lines.join('\n');

  const file = gitPath('acproof-stop', project.root);
  const session = input.session_id ?? '';
  const fingerprint = createHash('sha256')
    .update([git(['rev-parse', 'HEAD'], project.root), uncommitted, message].join('\0'))
    .digest('hex');
  const last = readJson(file) ?? {};
  const mine = last.session === session;
  const counts = mine ? last.counts ?? {} : {}; // the cap is per feature: a session may build a phase
  const count = counts[id] ?? 0;
  if (mine && last.id === id && last.fingerprint === fingerprint) { // nothing changed: let it stop
    outcome.why = 'no-change';
    return null;
  }
  if (count >= project.config.maxIterations) { // the run's cap
    outcome.why = 'cap';
    return null;
  }
  writeFileSync(file, `${JSON.stringify({ session, id, fingerprint, counts: { ...counts, [id]: count + 1 } })}\n`);
  return `${message}\n(iteration ${count + 1} of ${project.config.maxIterations})`;
}

/**
 * Records whether this session's current prompt is a human command, so the Stop hook lets that turn end (not that of
 * an approval with --build, which goes on to build).
 * @param {Project} project
 * @param {{ session_id?: string, prompt?: string }} input the UserPromptSubmit hook's JSON
 */
export function recordPrompt(project, input) {
  try {
    const prompt = String(input.prompt ?? '');
    const human = humanPatterns().prompt.test(prompt) && !APPROVE_AND_BUILD.test(prompt);
    writeFileSync(gitPath('acproof-prompt', project.root), `${JSON.stringify({ session: input.session_id ?? '', human })}\n`);
  } catch {
    // never block a prompt
  }
}

/**
 * Records whether the loop runs, for a display outside acproof (the dashboard): a Stop hook that lets the agent stop
 * leaves no other trace. One current record, { session, state, why, feature, at } (milliseconds). acproof never reads it.
 * @param {Project} project
 * @param {{ session_id?: string }} input the hook's JSON
 * @param {LoopOutcome} outcome
 */
function recordLoop(project, input, { state, why, feature }) {
  try {
    const id = feature === undefined ? branchFeature(project, git(['branch', '--show-current'], project.root)) : feature;
    const record = { session: input.session_id ?? '', state, why, feature: id, at: Date.now() };
    writeFileSync(gitPath('acproof-loop', project.root), `${JSON.stringify(record)}\n`);
  } catch {
    // display only: never block a prompt or a stop
  }
}

/**
 * Records where a session started: { session, head, startedAt } (seconds). A resumed or compacted session keeps its start.
 * @param {Project} project
 * @param {{ session_id?: string }} input the SessionStart hook's JSON
 */
export function recordSession(project, input) {
  try {
    const file = gitPath('acproof-session', project.root);
    const session = input.session_id ?? '';
    if (readJson(file)?.session === session) return;
    let headSha = null;
    try {
      headSha = git(['rev-parse', '-q', '--verify', 'HEAD'], project.root);
    } catch {
      // no commits yet
    }
    writeFileSync(file, `${JSON.stringify({ session, head: headSha, startedAt: Math.floor(Date.now() / 1000) })}\n`);
  } catch {
    // never block a session start
  }
}

/**
 * Asks for a progress.md entry when this session committed work but no commit touched progress.md.
 * Once per HEAD, so an agent that cannot do it is not trapped. Null without a recorded session start.
 */
function progressReason(project, input, id) {
  const file = gitPath('acproof-session', project.root);
  const start = readJson(file);
  if (!start || start.session !== (input.session_id ?? '')) return null;
  const range = ['--format=%H', `--since=@${start.startedAt}`, start.head ? `${start.head}..HEAD` : 'HEAD'];
  if (!git(['log', ...range], project.root)) return null;
  const progress = project.feature(id).progress;
  if (git(['log', ...range, '--', progress], project.root)) return null;
  const headSha = git(['rev-parse', 'HEAD'], project.root);
  if (start.askedAt === headSha) return null;
  writeFileSync(file, `${JSON.stringify({ ...start, askedAt: headSha })}\n`);
  return [
    `Before you stop: this session committed work on ${id}, but no commit touched ${progress}.`,
    'Add an entry (Did, State, Next, Blocked on, Shortcuts; the format: acproof card progress) and commit it.',
  ].join('\n');
}

/**
 * Asks for the push when the feature is done for HEAD but HEAD is not on the remote, so the PR and CI see the work.
 * Git only, no network: compares HEAD with the branch's upstream as last fetched or pushed. Null without a remote (a
 * local project), for a feature not done, and once per HEAD and session, so an agent that cannot push is not trapped.
 */
function pushReason(project, input, id) {
  if (exitCodeFor(featureState(project, id, { strict: true }).state) !== EXIT.OK) return null;
  if (!git(['remote'], project.root)) return null;
  let ahead;
  try {
    ahead = Number(git(['rev-list', '--count', '@{upstream}..HEAD'], project.root));
  } catch {
    ahead = null; // no upstream: never pushed
  }
  if (ahead === 0) return null;
  const file = gitPath('acproof-push', project.root);
  const session = input.session_id ?? '';
  const headSha = git(['rev-parse', 'HEAD'], project.root);
  const last = readJson(file);
  if (last?.session === session && last.head === headSha) return null;
  writeFileSync(file, `${JSON.stringify({ session, head: headSha })}\n`);
  return [
    `DONE HERE, NOT PUSHED: ${id} is done for HEAD, but ${ahead === null ? 'the branch has never been pushed' : `HEAD is ${ahead} commit${ahead === 1 ? '' : 's'} ahead of its upstream`}.`,
    'Push it (git push -u origin HEAD) and open its PR if there is none (implement skill, step 7).',
    `If you cannot push, write why under "Blocked on" in ${project.feature(id).progress}, commit, and stop again.`,
  ].join('\n');
}
