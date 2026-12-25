# Contributing

Thanks for your interest. Read the [README](README.md), [docs/guarantees.md](docs/guarantees.md) and
[docs/architecture.md](docs/architecture.md) before a larger change: every check in acproof exists to close a way an
agent could pass its own work, and the known limits are listed there.

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- **Bugs:** open an issue with the smallest project or command sequence that shows it, what you expected, and what
  `acproof` printed (with its exit code).
- **A way past a check** (the agent changes a locked file, forges a verdict, or gets a feature called done that is
  not): this is a security issue. Don't open a public issue; see [SECURITY.md](SECURITY.md).
- **Changes to the workflow** (a new command, state, check or document field, or a change to what a human or the
  agent may do): open a "Workflow change" issue first and wait for agreement before writing code. Say which
  guarantee it strengthens or weakens, and how it keeps every limit in docs/guarantees.md from growing.
- **A stack contract** for a new kind of project: follow [skills/setup/stacks/CONTRACT.md](skills/setup/stacks/CONTRACT.md),
  including its proof.

## Setup

Node 20 or later and git. acproof has no dependencies, so there is nothing to install.

```sh
npm test                 # Node's test runner; each CLI test builds a throwaway git repository
```

Tests play the evaluator by piping `{"verdicts": [...]}` into `acproof judge`. The signed-approval tests need
`ssh-keygen`, and are skipped without it.

- `node test/example/build.mjs` runs the whole workflow on a small Node API and writes every acproof output it printed
  to [test/example/RUN.md](test/example/RUN.md), and the finished project to `test/example/orders-api/`. Run it again
  when a change alters what acproof prints or writes there.
- `node test/bench/hook-latency.mjs [features] [extraFiles] [runs]` times `acproof hook` for each Claude Code event on
  that project grown to `features` features. Every hook runs on every tool call, so none should grow with the plan:
  run it when a change touches the hooks.
- `node test/bench/evaluator.mjs [--model <model>] [--set combined|single] [--case <name>,...]` starts the real evaluator
  through Claude Code on small projects whose defects are known and whose tests pass, and says which it caught. It costs
  tokens: the default set, `combined`, has several defects in one project (6 cases); use `--set single` (11 cases) for a
  new model or a large change of the instructions. It keeps to 3 USD (`--max-usd`) and stops after a
  run that was not judged. Its file says how it works.
- `vendor/typed-markdown/` is a bundled copy of typed-markdown. Don't edit it by hand; its README says how to update
  it.
- The extensions ([acproof-ui](https://github.com/ahmetatar/acproof-ui),
  [acproof-design](https://github.com/ahmetatar/acproof-design), [acproof-pr](https://github.com/ahmetatar/acproof-pr))
  use acproof only through `src/sdk.js` and the extension API in `src/lib/extensions.js`. Their tests run against a
  checkout of acproof next to them (`ACPROOF_ROOT`): run them when you change either file.

## Layout

```
bin/acproof.js                 entry point (npm)
bin/acproof                    entry point on the agent's PATH (plugin bin/)
src/cli.js                argument parsing, dispatch, help
src/commands/setup.js     acproof init, new, start
src/commands/info.js      acproof status, next, plan, card, lint
src/commands/approval.js  acproof approve, reopen, signoff, overrule (human only)
src/commands/verify.js    acproof gates, verify, judge, check
src/commands/ext.js       acproof ext, notes
src/commands/hook.js      acproof hook (Claude Code's hooks)
src/lib/core.js           exit codes and errors, console output, shell commands, templates
src/lib/project.js        config.json, the project and its feature paths, loading the plan and specs
src/lib/schemas.js        the documents' typed-markdown schemas, the AC rules
src/lib/docs.js           spec.md and PLAN.md: read, lint, build order
src/lib/approval.js       lock.json, signed human commits, the report, the evaluator's verdicts
src/lib/calibration.js    calibration.json: the overrules, what the evaluator is shown, acproof check's append-only rule
src/lib/state.js          a feature's state, and the gates
src/lib/guard.js          the Bash guard, and the record of evaluators started the allowed way
src/lib/git.js            git, feature branches, blobs
src/lib/harness.js        Claude Code's settings and the plugin's files
src/lib/testroots.js      the approved test roots
src/lib/extensions.js     the extension API: finding, loading and checking the installed extensions
src/sdk.js                what acproof gives an extension
templates/                PLAN.md, REFERENCES.md, feature/*, ci.acproof.yml
skills/                   setup, plan, spec, implement, verify
skills/setup/stacks/      stack contracts: tools, layout, gates and REFERENCES per project type (CONTRACT.md: what each
                          settles; node-api, dotnet-api, python-api, rust-api)
test/fixtures/extensions/  test extensions (the real ones are their own repositories)
agents/                   spec-reviewer.md, evaluator.md
hooks/hooks.json
vendor/typed-markdown/    typed-markdown, bundled (its README says how to update it)
```

## Rules

- **The core names no extension.** What only some projects need belongs in an extension, not behind a check for its
  name.
- **Fail closed.** When acproof cannot tell whether something holds (a file it cannot read, an extension that does not
  load, a base it cannot find), it refuses; it never passes by default.
- **The local guard stays small.** The hooks stop a mistake, not a determined agent; CI is the wall. A new way past the
  Bash guard goes into docs/guarantees.md, not into another record in `src/lib/guard.js`, unless a real run showed it.
- **Instructions are measured.** A change to `agents/evaluator.md`, or a new model, is checked with
  `node test/bench/evaluator.mjs`: what it misses, and what it fails wrongly.
- **A check comes with its test.** A new check has a test that shows the way past it failing; a known way past it
  that stays open goes into docs/guarantees.md, "Known limits".
- **Docs say each thing once.** The README is the overview; details go in docs/reference.md, the reasons in
  docs/guarantees.md, and the instructions for the agent in the skills and agents.
- ESM JavaScript with JSDoc, no runtime dependencies. Comments say why, not what.

## Pull requests

- Keep a pull request to one change. Update `CHANGELOG.md` under "Unreleased" for anything a user of acproof notices.
- Update the docs, skills and agents that describe what you changed, in the same pull request.
- `npm test` must pass, and CI runs it.
- Write commit messages in the imperative ("Fail an AC run with a skipped test"), with the reason in the body when it
  is not obvious.

## Releases

Commits do not bump the version: each change a user notices goes under "Unreleased" in `CHANGELOG.md`, and its
heading sets the release's level. "### Removed", or the word BREAKING, for what breaks an existing project (major);
"### Added", "### Changed" or "### Deprecated" for what changes `acproof init`'s output, `config.json` or what a gate
or AC run decides (minor); "### Fixed" for a wrong result (patch). Docs-only changes get no entry.

Release a fix at once, the rest when it adds up. `gh workflow run bump.yml` (or `-f bump=<level>` to override) does
everything: `.github/scripts/bump.mjs` sets the version in `package.json` and `.claude-plugin/plugin.json` and dates
the Unreleased entries, the tests run, the release commit and its tag `v<version>` are pushed, and `release.yml`
publishes to npm (trusted publishing) and creates the GitHub release from the changelog. The extensions work the same
way in their own repositories. The marketplace names no versions: Claude Code reads each plugin's own `plugin.json`.

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).
