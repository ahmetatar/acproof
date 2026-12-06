import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/**
 * What every other module uses:
 *   errors     exit codes and the errors fw ends with
 *   output     console output: stdout for results, stderr for problems
 *   shell      running a command and trimming its output
 *   templates  the plugin's templates/ folder
 *   files      reading a file that may be missing or broken
 */

// ── errors ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Exit codes shared by every command. */
export const EXIT = Object.freeze({
  OK: 0,
  /** The work is not finished, or a check failed. The agent can fix it. */
  NOT_DONE: 1,
  /** Only a human can move this on (approve a spec, sign off a manual check). */
  NEEDS_HUMAN: 2,
  USAGE: 64,
});

/** An error with a message meant for the user, and the exit code to end with. */
export class FwError extends Error {
  /**
   * @param {string} message what went wrong, written for the user
   * @param {number} [code] the exit code (EXIT); NOT_DONE by default
   */
  constructor(message, code = EXIT.NOT_DONE) {
    super(message);
    this.name = 'FwError';
    this.code = code;
  }
}

/** A command called the wrong way: ends with EXIT.USAGE. */
export class UsageError extends FwError {
  /** @param {string} message what is wrong with the call */
  constructor(message) {
    super(message, EXIT.USAGE);
    this.name = 'UsageError';
  }
}

// ── output ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Writes each line to stdout.
 * @param {...string} lines
 */
export const print = (...lines) => {
  for (const l of lines) process.stdout.write(`${l}\n`);
};

/**
 * Writes each line to stderr.
 * @param {...string} lines
 */
export const warn = (...lines) => {
  for (const l of lines) process.stderr.write(`${l}\n`);
};

/**
 * Writes `value` to stdout as indented JSON.
 * @param {unknown} value
 */
export function printJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

/**
 * Left-aligned columns.
 * @param {Array<Array<unknown>>} rows the first row is usually the header
 * @returns {string[]} one line per row
 */
export function table(rows) {
  if (rows.length === 0) return [];
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length)));
  return rows.map((r) => r.map((c, i) => (i === r.length - 1 ? String(c) : String(c).padEnd(widths[i]))).join('  '));
}

/**
 * A `- item` line for each item.
 * @param {string[]} items
 * @param {string} [indent]
 * @returns {string[]}
 */
export function bullets(items, indent = '  ') {
  return items.map((i) => `${indent}- ${i}`);
}

// ── shell ────────────────────────────────────────────────────────────────────────────────────────────────────────────

const MAX_BUFFER = 64 * 1024 * 1024;

/**
 * Runs a shell command; returns its exit code and combined output.
 * @param {string} command run with `sh -c`, stderr merged into stdout
 * @param {{ cwd?: string, timeoutMs?: number, env?: Record<string, string> }} [options]
 * @returns {{ command: string, code: number, output: string, durationMs: number }} code 124 when it timed out
 */
export function runShell(command, { cwd, timeoutMs, env } = {}) {
  const started = Date.now();
  const r = spawnSync('sh', ['-c', `(${command}) 2>&1`], {
    cwd,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
    timeout: timeoutMs,
  });
  const timedOut = r.error?.code === 'ETIMEDOUT';
  return {
    command,
    code: r.status ?? (timedOut ? 124 : 1),
    output: (r.stdout || '') + (r.error && !timedOut ? `\n${r.error.message}` : '') + (timedOut ? '\n[timed out]' : ''),
    durationMs: Date.now() - started,
  };
}

/**
 * The last `n` lines of a text.
 * @param {string} text
 * @param {number} [n]
 * @returns {string} with a leading `…` line when lines were dropped
 */
export function tail(text, n = 40) {
  const lines = text.replace(/\s+$/, '').split('\n');
  return lines.length <= n ? lines.join('\n') : ['…', ...lines.slice(-n)].join('\n');
}

// ── templates ────────────────────────────────────────────────────────────────────────────────────────────────────────

const TEMPLATES = new URL('../../templates/', import.meta.url);

/**
 * A template from the plugin's templates/ folder, with every {{name}} replaced.
 * @param {string} name path inside templates/, e.g. `feature/spec.md`
 * @param {Record<string, unknown>} [vars] a {{name}} without a value is left as it is
 * @returns {string}
 */
export function renderTemplate(name, vars = {}) {
  const text = readFileSync(new URL(name, TEMPLATES), 'utf8');
  return text.replace(/\{\{(\w+)\}\}/g, (m, key) => (key in vars ? String(vars[key]) : m));
}

// ── files ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A JSON file's content.
 * @param {string} file absolute path
 * @returns {any} null when the file is missing or not valid JSON
 */
export function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * A text file's content.
 * @param {string} abs absolute path
 * @returns {string | null} null when it cannot be read
 */
export function readText(abs) {
  try {
    return readFileSync(abs, 'utf8');
  } catch {
    return null;
  }
}
