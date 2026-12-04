import { readFileSync, writeFileSync } from 'node:fs';
import { gitPath } from './git.js';

/**
 * The evaluator is the plugin's agent, which Claude Code names `feature-workflow:evaluator` (a project agent cannot
 * take a name with a colon). It runs `fw judge` only when it was started the one way the verify skill starts it:
 *   PreToolUse (Agent)  the call names only the prompt "Evaluate <id>" (no model, effort or other override);
 *                       recordSpawn notes it for this session and prompt
 *   SubagentStart       recordStart pairs the evaluator that starts with that note and keeps its agent id
 *   PreToolUse (Bash)   fw judge runs only inside a kept agent id; SendMessage to one is blocked, so nobody adds
 *                       to its instructions
 * An evaluator started any other way (another prompt, a workflow script) has no note and cannot judge.
 */

export const EVALUATOR = 'feature-workflow:evaluator';
const FILE = 'fw-evaluators.json';
const SPAWN_KEYS = new Set(['description', 'prompt', 'subagent_type', 'run_in_background']);
const HOUR = 60 * 60;
const KEEP = 50;

/** Why this Agent call may not start the evaluator, or null (also null for any other agent). */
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

/** After spawnProblem allowed an Agent call that starts the evaluator. */
export function recordSpawn(project, input) {
  update(project, (state) => {
    state.pending.push({ key: key(input), at: now() });
  });
}

/** SubagentStart: an evaluator that a recorded spawn started is kept; any other is not. */
export function recordStart(project, input) {
  if (input.agent_type !== EVALUATOR || !input.agent_id) return;
  update(project, (state) => {
    const i = state.pending.findIndex((p) => p.key === key(input));
    if (i === -1) return;
    state.pending.splice(i, 1);
    state.agents.push({ id: String(input.agent_id), at: now() });
  });
}

/** True for a tool call made inside an evaluator that was started the verify skill's way. */
export function isStartedEvaluator(project, input) {
  return input.agent_type === EVALUATOR && Boolean(input.agent_id) && read(project).agents.some((a) => a.id === String(input.agent_id));
}

/** True when SendMessage's `to` (an agent id, maybe with " [ref]") names a kept evaluator. */
export function isEvaluatorAddress(project, to) {
  const id = String(to ?? '').trim().split(/\s+/)[0];
  return Boolean(id) && read(project).agents.some((a) => a.id === id);
}

function key(input) {
  return `${input.session_id ?? ''}\0${input.prompt_id ?? ''}`;
}

function now() {
  return Math.floor(Date.now() / 1000);
}

function read(project) {
  try {
    const state = JSON.parse(readFileSync(gitPath(FILE, project.root), 'utf8'));
    return { pending: Array.isArray(state.pending) ? state.pending : [], agents: Array.isArray(state.agents) ? state.agents : [] };
  } catch {
    return { pending: [], agents: [] };
  }
}

function update(project, change) {
  try {
    const state = read(project);
    change(state);
    state.pending = state.pending.filter((p) => now() - p.at < HOUR);
    state.agents = state.agents.slice(-KEEP);
    writeFileSync(gitPath(FILE, project.root), `${JSON.stringify(state)}\n`);
  } catch {
    // without the record the evaluator cannot judge; fw judge's block message says why
  }
}
