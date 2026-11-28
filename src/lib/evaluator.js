import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { FwError } from './errors.js';
import { VERDICTS } from './report.js';

/**
 * The evaluator is a separate Claude session with a fresh context, started by the CLI.
 * The agent that built the feature never sees or writes its verdict.
 */

const SYSTEM_PROMPT = new URL('../../prompts/evaluator.md', import.meta.url);

export const VERDICT_SCHEMA = {
  type: 'object',
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ac: { type: 'string' },
          verdict: { type: 'string', enum: VERDICTS },
          reason: { type: 'string' },
        },
        required: ['ac', 'verdict', 'reason'],
      },
    },
  },
  required: ['verdicts'],
};

/** What the evaluator is told about the feature. */
export function buildPrompt({ id, specText, referencesText, results }) {
  const runs = results
    .map((r) => [`### ${r.id} (${r.type})`, `Test files: ${r.tests.join(', ') || '—'}`,
      r.run ? `Command: ${r.run}\nExit code: ${r.code}\nOutput (tail):\n${r.output}` : 'Manual AC: no automated test.'].join('\n'))
    .join('\n\n');
  return [
    `Evaluate feature ${id}.`,
    '',
    '## spec.md (approved and locked)',
    specText,
    '',
    '## REFERENCES.md (how to build, start, drive and stop the app)',
    referencesText ?? '(none: the project has no REFERENCES.md)',
    '',
    '## AC test runs (made by fw verify just now, on this commit)',
    runs,
  ].join('\n');
}

/** Runs the evaluator and returns { verdicts: Map<acId, {verdict, reason}>, durationMs }. */
export function runEvaluator(project, prompt) {
  const cfg = project.config.evaluator;
  const started = Date.now();
  const override = process.env.FW_EVALUATOR_CMD;
  const env = { ...process.env, FW_EVALUATOR: '1' };
  const timeout = cfg.timeoutMinutes * 60 * 1000;

  const r = override
    ? spawnSync('sh', ['-c', override], { cwd: project.root, input: prompt, encoding: 'utf8', env, timeout, maxBuffer: 64 << 20 })
    : spawnSync(cfg.command, claudeArgs(cfg), { cwd: project.root, input: prompt, encoding: 'utf8', env, timeout, maxBuffer: 64 << 20 });

  if (r.error) throw new FwError(`the evaluator did not run: ${r.error.message}`);
  if (r.status !== 0) throw new FwError(`the evaluator exited ${r.status}: ${(r.stderr || r.stdout).trim().slice(-2000)}`);

  return { verdicts: parseVerdicts(r.stdout), durationMs: Date.now() - started };
}

function claudeArgs(cfg) {
  const args = [
    '-p',
    '--output-format', 'json',
    '--json-schema', JSON.stringify(VERDICT_SCHEMA),
    '--append-system-prompt', readFileSync(SYSTEM_PROMPT, 'utf8'),
    '--permission-mode', 'dontAsk',
    '--allowedTools', ...cfg.allowedTools,
    '--disallowedTools', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit',
  ];
  if (cfg.model) args.push('--model', cfg.model);
  return args;
}

/** Accepts the claude -p JSON envelope (structured_output or result) or a bare { verdicts } object. */
export function parseVerdicts(stdout) {
  let data;
  try {
    data = JSON.parse(stdout);
  } catch {
    throw new FwError(`the evaluator's output is not JSON: ${stdout.slice(0, 500)}`);
  }
  if (data.is_error) throw new FwError(`the evaluator failed: ${data.result ?? 'unknown error'}`);
  let payload = data.structured_output ?? data;
  if (!payload.verdicts && typeof data.result === 'string') payload = extractJson(data.result);
  if (!Array.isArray(payload?.verdicts)) throw new FwError('the evaluator returned no verdicts');

  const verdicts = new Map();
  for (const v of payload.verdicts) {
    if (!VERDICTS.includes(v.verdict)) throw new FwError(`the evaluator returned an unknown verdict "${v.verdict}" for ${v.ac}`);
    verdicts.set(v.ac, { verdict: v.verdict, reason: String(v.reason || '').trim() });
  }
  return verdicts;
}

function extractJson(text) {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  try {
    return JSON.parse(fenced ? fenced[1] : text);
  } catch {
    return null;
  }
}
