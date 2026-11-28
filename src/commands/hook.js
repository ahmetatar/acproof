import { readFileSync } from 'node:fs';
import { EXIT } from '../lib/errors.js';
import { protectedPaths } from '../lib/lock.js';
import { warn } from '../lib/output.js';
import { findProject } from '../lib/project.js';

/** Exit code that makes Claude Code block the tool call and show stderr to the agent. */
const BLOCK = 2;

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const HUMAN_ONLY = /\b(?:fw|feature-workflow|fw\.js)\s+(approve|reopen|signoff)\b/;
const RUNS_VERIFY = /\b(?:fw|feature-workflow|fw\.js)\s+verify\b/;
/** Shell constructs that can write a file named in the same command. */
const WRITES = /(^|[^<>&|0-9])>{1,2}(?!&)|\btee\b|\bsed\s+-i|\bperl\s+-[a-z]*i|\b(?:mv|cp|rm|truncate|dd|install|ln)\s|\bgit\s+(?:rm|mv)\b|writeFile|open\([^)]*['"]w/;

export default {
  name: 'hook',
  summary: 'PreToolUse hook for Claude Code (reads the hook JSON on stdin)',
  usage: 'fw hook',
  description: [
    'Blocks (exit 2) an agent that edits a locked file, lock.json or a report, or that runs',
    'fw approve, fw reopen or fw signoff. Does nothing outside a project that uses the workflow.',
    'A brake, not a wall: fw check in CI catches what gets past it.',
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

    const reason = blockReason(project, input, input.cwd || cwd);
    if (!reason) return EXIT.OK;
    warn(`BLOCKED by feature-workflow: ${reason}`);
    return BLOCK;
  },
};

export function blockReason(project, input, cwd) {
  const tool = input.tool_name;
  const args = input.tool_input || {};
  const locked = protectedPaths(project);

  if (EDIT_TOOLS.has(tool)) {
    const target = args.file_path || args.notebook_path;
    const rel = target && project.toRel(target, cwd);
    if (rel && locked.has(rel)) return `${rel} is locked: an approved spec, its AC tests, lock.json and reports change only through a human (fw reopen).`;
    return null;
  }

  if (tool === 'Bash') {
    const command = String(args.command || '');
    const human = HUMAN_ONLY.exec(command);
    if (human) return `fw ${human[1]} is for the human. Stop and ask them to run it.`;
    if (process.env.FW_EVALUATOR && RUNS_VERIFY.test(command)) return 'the evaluator does not run fw verify.';
    if (WRITES.test(command)) {
      const hit = [...locked].find((p) => command.includes(p) || (isReportOrLock(p) && command.includes(p.split('/').pop())));
      if (hit) return `this command could write ${hit}, which is locked.`;
    }
  }
  return null;
}

function isReportOrLock(p) {
  return /\/(lock|report)\.(json|md)$/.test(p);
}
