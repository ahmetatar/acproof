import { FwError } from './errors.js';
import { VERDICTS } from './report.js';

/**
 * The evaluator is a separate agent (agents/evaluator.md) with a fresh context and no edit tools.
 * It hands its verdicts to `fw judge` as JSON; the agent that built the feature never writes them.
 */

/** Map<acId, {verdict, reason}> from `{ "verdicts": [{ "ac", "verdict", "reason" }] }`. */
export function parseVerdicts(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new FwError(`the verdicts are not JSON: ${String(text).slice(0, 500)}`);
  }
  if (!Array.isArray(data?.verdicts)) throw new FwError('expected { "verdicts": [{ "ac": "AC-01", "verdict": "pass", "reason": "..." }] }');

  const verdicts = new Map();
  for (const v of data.verdicts) {
    if (!VERDICTS.includes(v.verdict)) throw new FwError(`unknown verdict "${v.verdict}" for ${v.ac}; use ${VERDICTS.join(', ')}`);
    const reason = String(v.reason || '').trim();
    if (!reason) throw new FwError(`${v.ac}: a verdict needs a reason (what you checked and saw)`);
    verdicts.set(v.ac, { verdict: v.verdict, reason });
  }
  return verdicts;
}

/** The final verdict for one AC with a passing test: a manual AC always needs a human; otherwise the evaluator decides. */
export function judgeAc(ac, verdicts) {
  const v = verdicts.get(ac.id);
  if (ac.type === 'manual') return { verdict: v?.verdict === 'fail' ? 'fail' : 'needs-human', reason: v?.reason || 'manual check' };
  if (!v) return { verdict: 'fail', reason: 'the evaluator gave no verdict for this AC' };
  return v;
}
