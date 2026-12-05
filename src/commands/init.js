import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { FwError, EXIT } from '../lib/errors.js';
import { currentBranch, git, refExists, repoRoot } from '../lib/git.js';
import { print } from '../lib/output.js';
import { CONFIG_FILE, DEFAULT_CONFIG, findProject } from '../lib/project.js';
import { renderTemplate } from '../lib/templates.js';

export default {
  name: 'init',
  summary: 'Set the workflow up in this repository',
  usage: 'fw init [--base <branch>] [--features-dir <dir>]',
  description: [
    `Creates ${CONFIG_FILE}, <features-dir>/PLAN.md, <features-dir>/REFERENCES.md and .github/workflows/ci.fw.yml (a GitHub Actions job running fw check).`,
    'Existing files are left alone, so it is safe to run again.',
    'Without --base the base is the checked-out branch (unless it is a feature branch), else main.',
    'In a repository with no commits yet it commits the files it created, so feature branches have a base to start from.',
  ],
  options: {
    base: { type: 'string', description: `base branch (default: the checked-out branch, else ${DEFAULT_CONFIG.base})` },
    'features-dir': { type: 'string', description: `where plans and specs live (default: ${DEFAULT_CONFIG.featuresDir})` },
  },
  run({ values, cwd }) {
    const root = repoRoot(cwd);
    if (!root) throw new FwError('not inside a git repository.');

    const configAbs = join(root, CONFIG_FILE);
    let featuresDir = values['features-dir'] || DEFAULT_CONFIG.featuresDir;
    const created = [];
    if (!existsSync(configAbs)) {
      const config = {
        base: values.base || defaultBase(root),
        featuresDir,
        gates: [],
        testRoots: [],
        featureBranch: DEFAULT_CONFIG.featureBranch,
        loop: DEFAULT_CONFIG.loop,
        maxIterations: DEFAULT_CONFIG.maxIterations,
      };
      write(configAbs, `${JSON.stringify(config, null, 2)}\n`);
      created.push(CONFIG_FILE);
    } else {
      featuresDir = findProject(root).featuresDir;
      if (values['features-dir'] || values.base) print(`${CONFIG_FILE} exists; edit it to change base or featuresDir.`);
    }

    for (const name of ['PLAN.md', 'REFERENCES.md']) {
      const rel = `${featuresDir}/${name}`;
      if (existsSync(join(root, rel))) continue;
      write(join(root, rel), renderTemplate(name));
      created.push(rel);
    }

    const ci = '.github/workflows/ci.fw.yml';
    if (!existsSync(join(root, ci))) {
      write(join(root, ci), renderTemplate('ci.fw.yml'));
      created.push(ci);
    }

    print(created.length ? ['Created:', ...created.map((c) => `  ${c}`)].join('\n') : 'Already set up; nothing to create.');
    if (!refExists('HEAD', root) && created.length) firstCommit(root, created);
    print(
      '',
      'Next:',
      `  1. Put your build, lint and unit test commands in "gates" in ${CONFIG_FILE}, and the folders holding the tests in "testRoots".`,
      `  2. Fill ${featuresDir}/REFERENCES.md (how to build, start, drive and stop the app).`,
      `  3. Fill the TODOs in ${ci} (what the gates and AC tests need; the command that runs every AC test),`,
      '     set --rerun to the AC types CI can run, and make it a required check. With CI of your own, move its steps',
      '     there instead: fw check --rerun <types>, with the full git history (fetch-depth: 0), and every AC test;',
      '     install: npm install -g github:ahmetatar/feature-workflow.',
    );
    return EXIT.OK;
  },
};

/** The checked-out branch, unless it is a feature branch or HEAD is detached. */
function defaultBase(root) {
  const branch = currentBranch(root);
  return branch && !branch.startsWith(DEFAULT_CONFIG.featureBranch) ? branch : DEFAULT_CONFIG.base;
}

/** A repository with no commits has no base to branch from: commit the workflow's own files as the first commit. */
function firstCommit(root, files) {
  try {
    git(['add', '--', ...files], root);
    git(['commit', '-q', '-m', 'Set up the feature workflow', '--', ...files], root);
    print(`Committed them as the first commit on ${currentBranch(root)}.`);
  } catch (e) {
    print(`No commits yet and the first commit failed (${e.message}). Commit these files yourself before starting a feature.`);
  }
}

function write(abs, content) {
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}
