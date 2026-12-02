import { spawnSync } from 'node:child_process';
import { FwError } from './errors.js';

const MAX_BUFFER = 64 * 1024 * 1024;
/** Signals that mean the person (or the tool running fw) wants it to stop, with their numbers. */
const STOP_SIGNALS = new Map([['SIGINT', 2], ['SIGTERM', 15], ['SIGHUP', 1]]);

/** Runs a shell command; returns its exit code and combined output. Throws when Ctrl-C or SIGTERM stopped it. */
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
  if (!timedOut && STOP_SIGNALS.has(r.signal)) throw new FwError(`interrupted: ${command} got ${r.signal}`, 128 + STOP_SIGNALS.get(r.signal));
  return {
    command,
    code: r.status ?? (timedOut ? 124 : 1),
    output: (r.stdout || '') + (r.error && !timedOut ? `\n${r.error.message}` : '') + (timedOut ? '\n[timed out]' : ''),
    durationMs: Date.now() - started,
  };
}

/** The last `n` lines of a text. */
export function tail(text, n = 40) {
  const lines = text.replace(/\s+$/, '').split('\n');
  return lines.length <= n ? lines.join('\n') : ['…', ...lines.slice(-n)].join('\n');
}
