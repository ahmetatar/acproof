import { writeFileSync } from 'node:fs';
import { FwError } from './errors.js';
import { recordWrites } from './guard.js';

/**
 * report.json is written by `fw verify` (and `fw signoff`), never by the agent.
 * report.md is the same content for people.
 */

export const VERDICTS = ['pass', 'fail', 'needs-human'];

export function readReport(project, id) {
  const rel = project.feature(id).report;
  const text = project.read(rel);
  if (text == null) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new FwError(`${rel} is not valid JSON: ${e.message}`);
  }
}

/** `by`: the command writing it, for the hook: 'fw' (fw verify), 'judge' (fw judge) or 'human' (fw signoff). */
export function writeReport(project, id, report, by = 'fw') {
  const f = project.feature(id);
  writeFileSync(project.abs(f.report), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(project.abs(f.reportMd), renderReport(report));
  recordWrites(project, [f.report, f.reportMd], by);
}

/** The verdict that counts for an AC: a human sign-off turns needs-human into pass. */
export function effectiveVerdict(report, ac) {
  if (ac.verdict === 'needs-human' && report.signoffs?.[ac.id]) return 'pass';
  return ac.verdict;
}

export function renderReport(r) {
  const out = [
    `# Verification report — ${r.feature}`,
    '',
    '<!-- Written by fw verify. Do not edit. -->',
    '',
    `- Commit: \`${r.commit}\``,
    `- Created: ${r.createdAt}`,
    `- Evaluator: ${r.evaluator?.ran ? `ran ${r.evaluator.at ?? ''}`.trim() : r.evaluator?.pending ? 'pending' : `did not run (${r.evaluator?.skipped || 'unknown'})`}`,
    '',
  ];
  if (r.gates.length) {
    out.push('## Gates', '', '| Command | Exit |', '|---|---|');
    for (const g of r.gates) out.push(`| \`${g.command}\` | ${g.code} |`);
    out.push('');
  }
  if (r.tests) {
    out.push('## Test roots (as approved; the AC tests ran with these)', '', '| Root | Object |', '|---|---|');
    for (const [root, entry] of Object.entries(r.tests)) out.push(`| \`${root}\` | ${entry ? `\`${entry.object}\`` : 'absent'} |`);
    out.push('');
  }
  out.push('## Acceptance criteria', '', '| AC | Type | Test exit | Verdict |', '|---|---|---|---|');
  for (const ac of r.acs) {
    out.push(`| ${ac.id} | ${ac.type} | ${ac.code ?? '—'} | ${effectiveVerdict(r, ac)} |`);
  }
  for (const ac of r.acs) {
    out.push('', `### ${ac.id}: ${ac.title}`, '', `**Verdict:** ${ac.verdict} — ${ac.reason}`);
    const s = r.signoffs?.[ac.id];
    if (s) out.push('', `**Signed off** by ${s.by} on ${s.at}: ${s.note}`);
    if (ac.run) out.push('', `\`${ac.run}\` → exit ${ac.code}`);
    if (ac.output) out.push('', '```', ac.output, '```');
  }
  return `${out.join('\n')}\n`;
}
