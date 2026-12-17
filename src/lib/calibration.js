import { writeFileSync } from 'node:fs';
import { AcproofError } from './core.js';
import { git } from './git.js';
import { flaggedAtHead, recordWrites } from './guard.js';
import { CALIBRATION } from './project.js';

/**
 * The evaluator's calibration: the verdicts a human found wrong (acproof overrule), shown to every later evaluator as
 * examples of how to judge in this project (acproof notes evaluator). Only acproof overrule writes the file; the hook
 * guards it like a lock, and acproof check fails a branch that changes or drops a record the base has.
 *
 * .acproof/calibration.json: { "records": [...] }, only appended to:
 *   overrule  { kind, feature, ac, title, type, commit, evaluator: { verdict, reason, at }, human: { verdict, note }, by, at }
 *   retire    { kind, feature, ac, note, by, at }: the overrules of that AC before it are no longer shown
 */

/** @typedef {import('./project.js').Project} Project */

const KINDS = ['overrule', 'retire'];
const HUMAN_VERDICTS = ['pass', 'fail'];

/**
 * The records in the file's text. Throws on any other shape.
 * @param {string | null} text
 * @param {string} where where the text came from, for the error
 * @returns {any[]}
 */
export function parseCalibration(text, where = CALIBRATION) {
  if (text == null) return [];
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new AcproofError(`${where} is not valid JSON: ${e.message}`);
  }
  if (!Array.isArray(data?.records)) throw new AcproofError(`${where} has no "records" list: it is not one acproof overrule wrote`);
  data.records.forEach((r, i) => {
    const problem = recordProblem(r);
    if (problem) throw new AcproofError(`${where}: record ${i + 1} ${problem}: it is not one acproof overrule wrote`);
  });
  return data.records;
}

/** What is wrong with a record's shape, or null. */
function recordProblem(r) {
  if (!r || typeof r !== 'object') return 'is not an object';
  if (!KINDS.includes(r.kind)) return `has kind "${r.kind}"`;
  for (const key of ['feature', 'ac', 'by', 'at']) if (typeof r[key] !== 'string' || !r[key]) return `has no "${key}"`;
  if (r.kind === 'retire') return typeof r.note === 'string' && r.note ? null : 'has no "note"';
  if (typeof r.commit !== 'string' || !r.commit) return 'has no "commit"';
  if (typeof r.evaluator?.verdict !== 'string') return 'has no evaluator verdict';
  if (!HUMAN_VERDICTS.includes(r.human?.verdict) || typeof r.human?.note !== 'string' || !r.human.note) return 'has no human verdict and note';
  return null;
}

/**
 * The project's records. Throws when the file is broken, or when HEAD holds content a command committed around acproof.
 * @param {Project} project
 * @returns {any[]}
 */
export function readCalibration(project) {
  if (flaggedAtHead(project, [CALIBRATION]).length) {
    throw new AcproofError(`${CALIBRATION} at HEAD was committed around acproof (the hook flagged it): drop that commit, or check the file out as acproof overrule wrote it.`);
  }
  return parseCalibration(project.read(CALIBRATION));
}

/**
 * Appends a record and writes the file as the human's (the hook refuses that content in the agent's Bash calls).
 * @param {Project} project
 * @param {object} record
 */
export function appendRecord(project, record) {
  const records = [...readCalibration(project), record];
  writeFileSync(project.abs(CALIBRATION), `${JSON.stringify({ records }, null, 2)}\n`);
  recordWrites(project, [CALIBRATION], 'human');
}

/**
 * The overrules no later retire record took back, oldest first.
 * @param {any[]} records
 * @returns {any[]}
 */
export function activeOverrules(records) {
  const active = [];
  for (const r of records) {
    if (r.kind === 'overrule') active.push(r);
    else {
      for (let i = active.length - 1; i >= 0; i--) if (active[i].feature === r.feature && active[i].ac === r.ac) active.splice(i, 1);
    }
  }
  return active;
}

/**
 * The evaluator's part of acproof notes: the active overrules as examples, or null when there are none.
 * @param {Project} project
 * @returns {string | null}
 */
export function correctionsNote(project) {
  const active = activeOverrules(readCalibration(project));
  if (!active.length) return null;
  const spec = (r) => project.feature(r.feature).spec;
  return [
    '## Corrections a human recorded (acproof overrule)',
    '',
    'A human found these verdicts of this project\'s evaluator wrong. They come from the human, not the builder: take',
    'them as examples of how to judge here, like the examples in your instructions. Each AC\'s full text is in its spec at',
    'the verified commit (`git show <commit>:<spec>`).',
    '',
    ...active.map((r) => `- \`${r.feature}\` ${r.ac} "${r.title}" (${r.type}; \`git show ${r.commit.slice(0, 12)}:${spec(r)}\`): `
      + `the evaluator said ${r.evaluator.verdict} ("${r.evaluator.reason}"). The human: ${r.human.verdict}. ${r.human.note}`),
  ].join('\n');
}

/**
 * acproof check: the records the base had, at the commit the branch forked from, must be the first records here,
 * unchanged.
 * @param {Project} project
 * @param {string} base
 * @returns {{ problems: string[], added: string[] }} added: one line per record the branch adds, for the reviewer
 */
export function calibrationChanges(project, base) {
  const fork = git(['merge-base', base, 'HEAD'], project.root);
  let before;
  let after;
  try {
    before = parseCalibration(fileAt(project, fork), `${CALIBRATION} at ${fork.slice(0, 12)}`);
    after = parseCalibration(project.read(CALIBRATION));
  } catch (e) {
    return { problems: [e.message], added: [] };
  }
  const kept = before.every((r, i) => JSON.stringify(r) === JSON.stringify(after[i]));
  if (!kept) {
    return { problems: [`${CALIBRATION} changes or drops records the base has: acproof overrule only appends (a retire record takes one back)`], added: [] };
  }
  const added = after.slice(before.length).map((r) => (r.kind === 'overrule'
    ? `${r.feature} ${r.ac}: ${r.evaluator.verdict} overruled to ${r.human.verdict} by ${r.by} (${r.human.note})`
    : `${r.feature} ${r.ac}: overrules retired by ${r.by} (${r.note})`));
  return { problems: [], added };
}

/** The file's text at a commit, or null when it has none. */
function fileAt(project, rev) {
  try {
    return git(['show', `${rev}:${CALIBRATION}`], project.root);
  } catch {
    return null;
  }
}
