import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { EXIT } from '../lib/errors.js';
import { git, gitPath } from '../lib/git.js';
import { protectedPaths } from '../lib/lock.js';
import { warn } from '../lib/output.js';
import { CONFIG_FILE, findProject } from '../lib/project.js';
import { designProtectedPaths } from '../lib/design.js';
import { NEXT_ACTION, exitCodeFor, featureState } from '../lib/state.js';

/** Exit code that makes Claude Code block the tool call and show stderr to the agent. */
const BLOCK = 2;

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const HUMAN_ONLY = /\b(?:fw|feature-workflow|fw\.js)\s+(approve|reopen|signoff|design\s+approve|design\s+reopen)\b/;
const RUNS_VERIFY = /\b(?:fw|feature-workflow|fw\.js)\s+verify\b/;
const RUNS_JUDGE = /\b(?:fw|feature-workflow|fw\.js)\s+judge\b/;
/** The evaluator agent, as Claude Code names it in hook input: `evaluator` or `feature-workflow:evaluator`. */
const EVALUATOR = /^(?:feature-workflow:)?evaluator$/;
/** Shell constructs that can write a file named in the same command. */
const WRITES = /(^|[^<>&|0-9])>{1,2}(?!&)|\btee\b|\bsed\s+-i|\bperl\s+-[a-z]*i|\b(?:mv|cp|rm|truncate|dd|install|ln)\s|\bgit\s+(?:rm|mv)\b|writeFile|open\([^)]*['"]w/;

export default {
  name: 'hook',
  summary: 'PreToolUse and Stop hook for Claude Code (reads the hook JSON on stdin)',
  usage: 'fw hook',
  description: [
    'Blocks (exit 2) an agent that edits a locked file, lock.json or a report, or that runs',
    'fw approve, fw reopen, fw signoff, fw design approve or fw design reopen; fw judge outside the',
    'evaluator agent; fw verify inside it. Once the design system is approved, also its locked files',
    'and config.json.',
    'Does nothing outside a project that uses the workflow.',
    'A brake, not a wall: fw check in CI catches what gets past it.',
    '',
    'As the Stop hook (the loop): on a feature branch (feature/<id>), blocks the agent from ending',
    'its turn while fw status <id> exits 1, and tells it what is left. It lets the agent stop when',
    'nothing changed since the last block, or after maxIterations blocks in one session.',
    'Off with "loop": false in config.json, or FW_LOOP=0 for one session.',
  ],
  options: {},
  run({ cwd }) {
    let input;
    try {
      input = JSON.parse(readFileSync(0, 'utf8') || '{}');
    } catch {
      return EXIT.OK;
    }
    const project = findProject(input.cwd || cwd);
    if (!project) return EXIT.OK;

    if (input.hook_event_name === 'Stop') {
      const left = stopReason(project, input);
      if (!left) return EXIT.OK;
      warn(left);
      return BLOCK;
    }

    const reason = blockReason(project, input, input.cwd || cwd);
    if (!reason) return EXIT.OK;
    warn(`BLOCKED by feature-workflow: ${reason}`);
    return BLOCK;
  },
};

export function blockReason(project, input, cwd) {
  const tool = input.tool_name;
  const args = input.tool_input || {};
  const open = new Set(project.featureIds().filter((id) => {
    try {
      return featureState(project, id).state !== 'done';
    } catch {
      return true;
    }
  }));
  const locked = protectedPaths(project, open);

  if (EDIT_TOOLS.has(tool)) {
    const target = args.file_path || args.notebook_path;
    const rel = target && project.toRel(target, cwd);
    if (rel && locked.has(rel)) return lockedMessage(project, rel);
    return null;
  }

  if (tool === 'Bash') {
    const command = String(args.command || '');
    const human = HUMAN_ONLY.exec(command);
    if (human) return `fw ${human[1]} is for the human. Stop and ask them to run it.`;
    const isEvaluator = EVALUATOR.test(input.agent_type || '');
    if (isEvaluator && RUNS_VERIFY.test(command)) return 'the evaluator does not run fw verify.';
    if (RUNS_JUDGE.test(command)) {
      return isEvaluator ? null : 'fw judge is for the feature-workflow:evaluator agent. Start it; do not judge your own work.';
    }
    if (WRITES.test(command)) {
      const hit = [...locked].find((p) => command.includes(p) || (isReportOrLock(p) && command.includes(p.split('/').pop())));
      if (hit) return `this command could write ${hit}, which is locked.`;
    }
  }
  return null;
}

function lockedMessage(project, rel) {
  if (project.designDir && (rel.startsWith(`${project.designDir}/`) || designProtectedPaths(project).includes(rel))) {
    return `${rel} is part of the approved design system: tokens and generated code change only through a human (fw design reopen). Need a token that does not exist? Stop and ask for it.`;
  }
  if (rel === CONFIG_FILE) return `${CONFIG_FILE} is locked while the design system is approved: ask the human to change it.`;
  return `${rel} is locked: an approved spec, its AC tests, lock.json and reports change only through a human (fw reopen).`;
}

function isReportOrLock(p) {
  return /\/(lock|report)\.(json|md)$/.test(p);
}

/** The feature a branch builds: `<featureBranch><id>`, e.g. feature/search. */
export function branchFeature(project, branch) {
  const prefix = project.config.featureBranch;
  if (!branch || !branch.startsWith(prefix)) return null;
  const id = branch.slice(prefix.length);
  return project.featureIds().includes(id) ? id : null;
}

/**
 * The loop (one feature per run, on its branch): what is left before the agent may end its turn,
 * or null when it may. Never throws: a broken repository must not trap the agent.
 */
export function stopReason(project, input) {
  if (process.env.FW_LOOP === '0' || project.config.loop === false) return null;
  try {
    const id = branchFeature(project, git(['branch', '--show-current'], project.root));
    if (!id) return null;
    const { state, reasons } = featureState(project, id, { strict: true });
    if (exitCodeFor(state) !== EXIT.NOT_DONE) return null;

    const uncommitted = git(['diff', '--name-only', 'HEAD', '--'], project.root);
    const lines = [
      `NOT FINISHED: ${id} is ${state}. Keep going; end your turn only when fw status ${id} exits 0 or 2.`,
      `Next: ${NEXT_ACTION[state].replaceAll('<id>', id)}`,
      ...reasons.map((r) => `  - ${r}`),
    ];
    if (uncommitted) lines.push('Uncommitted changes; commit them:', ...uncommitted.split('\n').map((p) => `  - ${p}`));
    lines.push(
      `If only a human can decide what comes next, write it under "Blocked on" in ${project.feature(id).progress},`,
      'commit, and stop again.',
    );
    const message = lines.join('\n');

    const file = gitPath('fw-stop', project.root);
    const session = input.session_id ?? '';
    const fingerprint = createHash('sha256')
      .update([git(['rev-parse', 'HEAD'], project.root), uncommitted, message].join('\0'))
      .digest('hex');
    let last = {};
    try {
      last = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      // first stop in this worktree
    }
    const count = last.session === session ? last.count ?? 0 : 0;
    if (last.session === session && last.fingerprint === fingerprint) return null; // nothing changed: let it stop
    if (count >= project.config.maxIterations) return null; // the run's cap
    writeFileSync(file, `${JSON.stringify({ session, fingerprint, count: count + 1 })}\n`);
    return `${message}\n(iteration ${count + 1} of ${project.config.maxIterations})`;
  } catch {
    return null;
  }
}
