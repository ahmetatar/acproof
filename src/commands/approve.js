import { EXIT, FwError } from '../lib/errors.js';
import { userName } from '../lib/git.js';
import { loadSpec, requireCleanSpec, requireFeatureId } from '../lib/load.js';
import { designState } from '../lib/design.js';
import { filesToLock, hashFile, readLock, supportToLock, writeLock } from '../lib/lock.js';
import { print, warn } from '../lib/output.js';
import { loadProject } from '../lib/project.js';
import { runShell, tail } from '../lib/run.js';
import { automatedAcs } from '../lib/spec.js';

export default {
  name: 'approve',
  summary: 'Human only: approve a spec and lock its done criteria',
  usage: 'fw approve <id> [--allow-green <AC-01,AC-02|all>]',
  description: [
    'Lints the spec, then runs every automated AC test. Each must FAIL: a test that passes',
    'before the feature exists does not prove the feature. Read the failure output: it should',
    'fail because the behaviour is missing, not because of a typo.',
    'With a design system (fw design), it must be approved first.',
    'Then writes lock.json with the sha256 of spec.md, every AC test file and every file',
    'listed under ## Test support (runner config, helpers, fixtures the tests rely on).',
    'Commit lock.json together with the spec and the tests.',
    'The agent cannot run this command (the hook blocks it).',
  ],
  options: {
    'allow-green': { type: 'string', description: 'ACs whose test may already pass (an existing behaviour that is re-specified)' },
  },
  run({ positionals, values, cwd }) {
    const project = loadProject(cwd);
    const id = requireFeatureId(positionals, this.usage);
    const { spec } = loadSpec(project, id);
    requireCleanSpec(project, id, spec);
    const design = designState(project);
    if (design && design.state !== 'approved') {
      throw new FwError(`the design system is ${design.state}: approve it first (fw design status), so the feature builds on settled tokens.`, EXIT.NEEDS_HUMAN);
    }

    const allowGreen = parseAllowGreen(values['allow-green'], spec);
    const files = filesToLock(project, id, spec);
    const support = supportToLock(spec, files);
    const missing = [...files, ...support].filter((f) => !project.exists(f));
    if (missing.length) throw new FwError(`files to lock do not exist yet: ${missing.join(', ')}`);

    const red = {};
    const unexpectedGreen = [];
    for (const ac of automatedAcs(spec)) {
      print(`Running ${ac.id}: ${ac.run}`);
      const r = runShell(ac.run, { cwd: project.root });
      red[ac.id] = r.code;
      print(indent(tail(r.output, 15)), `→ exit ${r.code}`, '');
      if (r.code === 0 && !allowGreen.has(ac.id)) unexpectedGreen.push(ac.id);
    }
    if (unexpectedGreen.length) {
      warn(
        `Not approved: ${unexpectedGreen.join(', ')} already pass${unexpectedGreen.length === 1 ? 'es' : ''}.`,
        'A test that passes before the feature exists does not prove the feature.',
        'Fix the test, or pass --allow-green if the behaviour already exists on purpose.',
      );
      return EXIT.NOT_DONE;
    }

    const previous = readLock(project, id);
    writeLock(project, id, {
      feature: id,
      approvedBy: userName(project.root),
      approvedAt: new Date().toISOString(),
      files: Object.fromEntries(files.map((f) => [f, hashFile(project, f)])),
      support: Object.fromEntries(support.map((f) => [f, hashFile(project, f)])),
      redExitCodes: red,
    });
    print(
      `${previous ? 'Re-approved' : 'Approved'} ${id}: ${files.length + support.length} files locked in ${project.feature(id).lock}.`,
      'Commit the spec, the AC tests and lock.json together.',
    );
    return EXIT.OK;
  },
};

function parseAllowGreen(value, spec) {
  if (!value) return new Set();
  if (value === 'all') return new Set(spec.acs.map((a) => a.id));
  const ids = value.split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = ids.filter((i) => !spec.acs.some((a) => a.id === i));
  if (unknown.length) throw new FwError(`--allow-green: no such AC: ${unknown.join(', ')}`);
  return new Set(ids);
}

function indent(text) {
  return text.split('\n').map((l) => `    ${l}`).join('\n');
}
