# Changelog

All notable changes are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Versions before 1.0.0,
released as the feature-workflow plugin (up to 6.4.0), are in the git history.

## [Unreleased]

## [2.4.0] - 2026-12-28

### Added

- `acproof check --rerun <types>` lists the AC types of the branch's features that are neither in `--rerun` nor in `retest`:
  after a fix nothing runs their tests again. It does not fail the check.
- Setup fills `retest`: each stack contract gives it, the CI workflow decides, and `acproof init` writes it.

## [2.3.0] - 2026-12-28

### Changed

- After a run in which an AC failed, `acproof verify` runs only the failed ACs' tests again. The others keep their result,
  with the commit it is of in the report (`testedAt`); the gates run and the evaluator judges every AC as before, and CI
  runs every test (`acproof check --rerun`). A project whose CI does not run every AC type lists the others in the new
  `retest` in `config.json`, such as `"retest": ["e2e"]`: they run every time.

## [2.2.0] - 2026-12-28

### Added

- `acproof verify` records in `.git/acproof-run` which AC test runs and how the ones before it ended, for a dashboard to
  show; acproof itself never reads that.

## [2.1.1] - 2026-12-28

### Fixed

- `acproof check` failed a branch that changed or deleted the `tasks.md` of a feature approved but not built yet, as if it
  built the feature.

## [2.1.0] - 2026-12-28

### Added

- `/acproof:approve <id> --build` (or `--phase <n> --build`) approves and then starts the build, in one command. No build
  starts when the spec, or any draft of the phase, is not approved.

## [2.0.0] - 2026-12-28

### Removed

- BREAKING: `tasks.md`. No check or verdict used it, and the agent filled it in after the work. `acproof new` no longer
  creates it, `acproof card tasks` is gone, and `acproof lint` does not read one. An existing file can stay or be deleted:
  a change to it still leaves the report valid.
- The Stop hook no longer asks for earlier `progress.md` entries a session changed to be put back: git keeps them.
- The hook no longer looks for hard links to locked files: `acproof status` and CI still find a changed spec or test
  (docs/guarantees.md, Known limits).

### Fixed

- A `git commit`, `gh pr` or `gh issue` command whose message, title or body names a human's command, such as
  `acproof approve`, was blocked as a call of it.

## [1.10.0] - 2026-12-25

### Added

- `/acproof:build <id>` (or `--phase <n>`) opens the build itself and has the agent build, so the Stop hook's loop does not
  depend on the agent running `acproof start --build`.

### Changed

- `acproof approve` says that nothing is pushed yet and which command starts the build.

### Fixed

- The Stop hook sent the agent on to build an approved feature as soon as its branch was checked out, also when the human
  had only asked for the branch. Now `acproof start <id> --build` (or `--phase`) opens the build for the session, and
  the hook keeps the agent on a feature only then; plain `acproof start <id>` only opens the branch.

## [1.9.0] - 2026-12-25

### Added

- Property ACs: an AC can state a rule over many inputs, with **Inputs** (what its test generates) and **Examples**.
  Each stack contract names a property test library and a helper with a fixed seed.
- `acproof check --regression <types> --fuzz <runs>` runs the done features' property ACs with new inputs and prints the
  seed (`--seed` runs it again) and the smallest failing input. The CI job `acproof init` writes does it every night.
- `spec.md` has an Assumptions section: the choices the human did not state. Specs without it stay valid.

### Changed

- The spec reviewer also looks for contradictions between ACs and specs, unstated assumptions and rules that prove too
  little, and says what each test checks. The spec skill tries every test on a right and a wrong stand-in, and shows the
  human the assumptions and what the tests check before the approval.
- The evaluator breaks a copy of the product to see whether each locked test notices, tries repeated, concurrent and
  reordered events, and adds a `Spec doubt:` for the human when the spec itself looks wrong.

## [1.8.0] - 2026-12-24

### Added

- The hooks record whether the loop is working, waiting or stopped, and why, in `.git/acproof-loop`, for a dashboard to
  show. acproof itself never reads it.

## [1.7.1] - 2026-12-23

### Fixed

- The skills told the builder to fix every `fail`, so a wrong one made it change right code. When the evaluator's `fail`
  contradicts the spec, it now stops and gives the human the evidence and the `/acproof:overrule` command.
- The implement skill did not say what to do with other work the builder notices: it leaves it alone and lists it in the
  PR.

## [1.7.0] - 2026-12-23

### Changed

- Specs are written and approved on the local base branch, side by side, so the human reads a phase's specs without
  switching branches. `acproof new` creates no branch; `acproof start` creates `feature/<id>` from the base once the spec
  is approved there, and exits 2 before that. The approvals reach the remote with the pull requests; the base is never
  pushed. A draft already on its own branch is approved there, as before.
- `acproof approve` commits the feature's `tasks.md` and `progress.md` too.
- `acproof check` lists a feature the branch only brings the approval of, instead of failing it as not done.
- The local base is merged with origin's when it has commits of its own and nothing conflicts.

### Added

- `acproof check` fails a `feature/<id>` branch whose feature is not approved and done, also when its approval is on the
  base already. `--head <branch>` names the branch where CI checks out a commit (GitHub Actions needs nothing).

### Fixed

- A spec or its tests could be committed on another feature's branch: `acproof new` and `acproof start` took uncommitted
  ones along, and `acproof approve` ran on any branch. They refuse now, and so does `acproof reopen`.

## [1.6.0] - 2026-12-23

### Added

- `acproof new`, `acproof start` (when they create a branch) and `acproof next` fetch the base and fast-forward the local
  one, so nobody pulls it after a merge. Offline, or when the base has commits of its own, they say so and go on with it
  as it is.
- When a phase run ends with every feature of the phase done and nothing uncommitted, the Stop hook checks the base out.
- For extensions: the `phaseEnd` and `pending` hooks, and `updateBase` and `returnToBase` in the sdk.

### Changed

- The setup skill asks for pull requests to be up to date with the base before they merge.

## [1.5.0] - 2026-12-23

### Changed

- The evaluator and the spec reviewer run on Opus whatever model the session runs on, so a feature built on Sonnet is
  judged by another model. `CLAUDE_CODE_SUBAGENT_MODEL` alone no longer changes their model: set
  `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` with it (Claude Code 2.1.257 or later).

## [1.4.0] - 2026-12-22

### Added

- An extension's `phaseStop` hook: in a phase run, what a done feature still owes on its own branch.
- `test/bench/evaluator.mjs` measures the evaluator on projects with known defects.

### Changed

- A weak locked test is no longer the builder's failure. The evaluator judges the product: when it does the AC and only
  the test falls short, the verdict is `needs-human` (sign off, or reopen to fix the test). It no longer runs the AC
  tests again.
- The spec reviewer says which findings block approval and which are the human's to decide.
- `acproof plan` and `acproof next` read each feature on its own branch, so they say the same on every branch. A
  dependency counts in `acproof next` once it is merged into the local base.

### Fixed

- The Stop hook no longer sends the agent back, or on to the next feature of a phase, while the evaluator or a
  background `acproof verify` is still running.
- The evaluator's verdicts are no longer put back when another command runs while it records them.
- A command that writes a Markdown file with a heredoc is no longer blocked because the text names `acproof approve`.
- `acproof status --phase` no longer calls a merged feature stale once another pull request is merged.

## [1.3.0] - 2026-12-22

### Changed

- A test that can never pass is found before approval without writing the feature first: the spec reviewer traces
  every assertion to the value it compares, and the spec skill tries what reading cannot settle by passing a
  hand-made correct result through the test's own helper and assertion, in a scratch folder. This replaces the
  throwaway app code.
- The Node API stack contract says to copy `node:sqlite` rows before a deep comparison.

## [1.2.0] - 2026-12-21

### Changed

- Pull requests merge with a merge commit, as the README, the reference and guarantees.md now say: a squash or rebase
  merge loses the approved test roots two features of a phase share, and `acproof check --regression` then fails on
  the base and every later branch. The setup skill turns the squash and rebase merge methods off on GitHub (asking the
  human first), and the "not in this repository" error names a squash or rebase merge as a cause.

## [1.1.0] - 2026-12-21

### Changed

- The plan skill says a feature whose scope relies on another feature's behaviour or data lists it in Depends, and
  the spec reviewer reports such a hidden dependency before approval (a plan change for the human).
- The Node API stack contract pins `engines.node` as a caret range on the installed version (`^26.13.0`), so CI's
  `setup-node` stays on that major instead of taking a new one unasked.
- `acproof reopen` and `acproof approve`'s "already passes" refusal say how to approve a feature that is already
  built: `--allow-green` with the ACs that pass, the refusal as a command to copy.
- The spec skill proves each AC test can pass before approval (the least app code that passes them, then removed),
  so a test that can never pass is fixed while it is free; the spec reviewer reports a Given that states a result.

### Fixed

- A refusal from a human slash command (`/acproof:approve`, `reopen`, `signoff`, `overrule`) reaches the human: the
  command passes acproof's output and exit code to the agent, which says why and what to do, where Claude Code used to
  abort it with a bare "Shell command failed". A sign-off that leaves the feature not done no longer aborts either.

## [1.0.2] - 2026-12-17

### Changed

- The README says how the `acproof-pr` extension keeps the loop on the pull request: it waits for CI, fixes
  what fails at most `fixes` times, then hands the pull request to the human; a phase run waits with it.

## [1.0.1] - 2026-12-17

### Changed

- The README explains the loop and phases: when the Stop hook keeps the agent going and when it lets it stop,
  and how one session builds a whole phase.

## [1.0.0] - 2026-12-17

The first release on npm. The project was named feature-workflow until its 6.4.0 plugin version.

### Added

- Stack contracts for .NET, Python and Rust HTTP APIs, and `skills/setup/stacks/CONTRACT.md`: what every contract
  settles, and how it is proven.
- `runTarget` in `config.json`: how an AC's Run names each of its test files (`{path}`, `{name}`, `{stem}`).
  `acproof lint` holds every Run to it.
- `watchPaths` in `config.json`: folders below the root that steer a gate or a Run. `acproof check` lists their changes.
- docs/reference.md, "Fixes": a fix is a plain branch unless it changes what an approved AC says or tests.
- MIT license, contributing guide, code of conduct, security policy, issue and pull request templates, and a CI
  workflow for this repository.

### Changed

- Renamed to acproof: the npm package, the `acproof` command, the plugin and marketplace (`/acproof:approve` …),
  `.acproof/config.json`, `ci.acproof.yml`, the `ACPROOF_` environment variables and the extensions
  (`acproof-ui`, `acproof-design`, `acproof-pr`).
- CI installs acproof and the extensions from npm: `npm install -g acproof`, and `acproof ext packages` names
  `@acproof/<name>@<version>`. Only the scope's owner publishes in `@acproof`, so a branch can pick an extension's
  version but never other code.
- The node-api contract keeps `tsc` off the AC tests and runs them through `test/run-ac.ts`, since `node --test` exits
  0 for a file with no test.
- The API contracts count a skipped test as not passed.
- The README is an overview; the details it repeated live only in docs/reference.md. The development notes moved to
  CONTRIBUTING.md.
