import { spawnSync } from 'node:child_process';

const MAX_BUFFER = 64 * 1024 * 1024;

/** Runs a shell command; returns its exit code and combined output. */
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

/** The last `n` lines of a text. */
export function tail(text, n = 40) {
  const lines = text.replace(/\s+$/, '').split('\n');
  return lines.length <= n ? lines.join('\n') : ['…', ...lines.slice(-n)].join('\n');
}
