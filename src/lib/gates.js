import { designLint } from './design.js';
import { print } from './output.js';
import { runShell, tail } from './run.js';

/**
 * Runs the gates from config.json, and fw design lint when there is a design system; prints one line each.
 * Returns [{ command, code, output }], output only for a failure.
 */
export function runGates(project) {
  const results = project.config.gates.map((command) => {
    const r = runShell(command, { cwd: project.root });
    print(`  gate  ${r.code === 0 ? 'ok  ' : 'FAIL'}  ${command}`);
    return { command, code: r.code, output: r.code === 0 ? '' : tail(r.output) };
  });
  if (project.designDir) {
    const { problems } = designLint(project);
    print(`  gate  ${problems.length ? 'FAIL' : 'ok  '}  fw design lint`);
    results.push({ command: 'fw design lint', code: problems.length ? 1 : 0, output: tail(problems.join('\n')) });
  }
  return results;
}
