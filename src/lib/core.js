import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/**
 * What every other module uses:
 *   errors     exit codes and the errors acproof ends with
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
export class AcproofError extends Error {
  /**
   * @param {string} message what went wrong, written for the user
   * @param {number} [code] the exit code (EXIT); NOT_DONE by default
   */
  constructor(message, code = EXIT.NOT_DONE) {
    super(message);
    this.name = 'AcproofError';
    this.code = code;
  }
}

/** A command called the wrong way: ends with EXIT.USAGE. */
export class UsageError extends AcproofError {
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
 * What tells a property AC test to look further than its fixed seed and run count (acproof check --fuzz). Only acproof
 * sets them: a value inherited from the caller's shell could turn a verification into one run.
 */
export const FUZZ_ENV = Object.freeze({ runs: 'ACPROOF_FUZZ_RUNS', seed: 'ACPROOF_FUZZ_SEED' });

/*
 * A test that starts a server in the background and exits leaves the server holding the output pipe, and spawnSync
 * waits for the pipe: acproof would hang until the server stops, which may be never. So the command runs in its own
 * process group under a small runner that ends when `sh` exits, and ends the rest of the group then.
 */
const GROUP_RUNNER = `
const { spawn } = require('node:child_process');
const [command, timeoutMs] = process.argv.slice(1);
const child = spawn('sh', ['-c', command], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
const out = [];
child.stdout.on('data', (d) => out.push(d));
child.stderr.on('data', (d) => out.push(d));
const killGroup = (signal) => { try { process.kill(-child.pid, signal); } catch {} };
let code = 1;
let timedOut = false;
let ended = false;
const end = () => {
  if (ended) return;
  ended = true;
  if (timedOut) out.push(Buffer.from('\\n[timed out]'));
  process.stdout.write(Buffer.concat(out), () => process.exit(timedOut ? 124 : code));
};
if (Number(timeoutMs) > 0) {
  setTimeout(() => { timedOut = true; killGroup('SIGTERM'); setTimeout(() => killGroup('SIGKILL'), 2000).unref(); }, Number(timeoutMs)).unref();
}
child.on('exit', (c) => {
  code = c ?? 1;
  killGroup('SIGTERM'); // what the command left running: a server, a watcher
  setTimeout(() => killGroup('SIGKILL'), 2000).unref();
  setTimeout(end, 3000); // a process that left the group still holds the pipe
});
child.on('close', end);
`;

/**
 * Runs a shell command; returns its exit code and combined output. Processes it leaves running are ended when it exits.
 * @param {string} command run with `sh -c`, stderr merged into stdout; FUZZ_ENV reaches it only through `env`
 * @param {{ cwd?: string, timeoutMs?: number, env?: Record<string, string> }} [options]
 * @returns {{ command: string, code: number, timedOut: boolean, output: string, durationMs: number }} code 124 and timedOut
 *   when timeoutMs passed first
 */
export function runShell(command, { cwd, timeoutMs, env } = {}) {
  const started = Date.now();
  const inherited = { ...process.env };
  for (const name of Object.values(FUZZ_ENV)) delete inherited[name];
  const r = spawnSync(process.execPath, ['-e', GROUP_RUNNER, `(${command}) 2>&1`, String(timeoutMs ?? '')], {
    cwd,
    env: { ...inherited, ...env },
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
  });
  const code = r.status ?? 1;
  const output = (r.stdout || '') + (r.error ? `\n${r.error.message}` : '');
  return {
    command,
    code,
    timedOut: Number(timeoutMs) > 0 && code === 124 && output.endsWith('\n[timed out]'),
    output,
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
 * A template from the plugin's templates/ folder (or an extension's), with every {{name}} replaced.
 * @param {string} name path inside templates/, e.g. `feature/spec.md`
 * @param {Record<string, unknown>} [vars] a {{name}} without a value is left as it is
 * @param {URL} [from] the templates folder, ending in `/`; default the core's
 * @returns {string}
 */
export function renderTemplate(name, vars = {}, from = TEMPLATES) {
  const text = readFileSync(new URL(name, from), 'utf8');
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
