# Changelog

All notable changes are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Versions before 6.0.0 are in the git
history.

## [Unreleased]

### Added

- Stack contracts for .NET, Python and Rust HTTP APIs, and `skills/setup/stacks/CONTRACT.md`: what every contract
  settles, and how it is proven.
- `runTarget` in `config.json`: how an AC's Run names each of its test files (`{path}`, `{name}`, `{stem}`). `fw lint`
  holds every Run to it.
- `watchPaths` in `config.json`: folders below the root that steer a gate or a Run. `fw check` lists their changes.
- docs/reference.md, "Fixes": a fix is a plain branch unless it changes what an approved AC says or tests.
- MIT license, contributing guide, code of conduct, security policy, issue and pull request templates, and a CI
  workflow for this repository.

### Changed

- The node-api contract keeps `tsc` off the AC tests and runs them through `test/run-ac.ts`, since `node --test` exits
  0 for a file with no test.
- The API contracts count a skipped test as not passed.
- The README is an overview; the details it repeated live only in docs/reference.md. The development notes moved to
  CONTRIBUTING.md.

## [6.4.0] - 2026-12-15

### Changed

- `fw new`, `fw start <id>` and `fw start --phase` refuse (exit 2) to create a feature's branch while a feature it
  depends on is not done on the local base, and say when `origin` is ahead of it. `--ignore-deps` is the human's call.

## [6.3.0] - 2026-12-15

### Added

- Phases: `fw plan` prints each feature's phase; `fw status --phase <n>`, `fw approve --phase <n>` and
  `fw start --phase <n>` build a whole phase in one session, one branch and pull request per feature.
- Extension API: an optional `waiting(project)` hook, so a phase run does not move on while an extension waits.

### Changed

- `maxIterations` is counted per feature in a session.

## [6.2.0] - 2026-12-14

### Added

- `fw overrule` (`/feature-workflow:overrule`): a human records an evaluator verdict they found wrong in
  `.feature-workflow/calibration.json`, and every later evaluator gets it as an example. `--retire` takes it back.

## [6.1.0] - 2026-12-14

### Added

- Extension API: a `stop` hook, so an extension can ask for more before the agent stops.
- The `fw-pr` extension in the marketplace.

## [6.0.0] - 2026-12-14

### Changed

- The design system and UI verification moved out of the core into the extensions `fw-design` and `fw-ui`, each its
  own repository, plugin and npm package. `fw ext add <name>` mounts an installed extension in a project; a project
  that names one not installed, in another version, or one that does not load, fails closed.
- `lock.json` records the extensions; one turned off after approval breaks the lock.
- `REFERENCES.md` holds Build, Exercise and Limits; the `ui` extension adds Start, Drive and Stop.

### Added

- `fw check --regression <types>` runs every done feature's AC tests in CI, and `--shard k/n` splits them over
  parallel jobs. `"regression"` in `config.json` runs the done dependencies' AC tests locally.
- `commandTimeout`: every gate and AC test is stopped after it and counts as failed.
- One fw run at a time: `fw verify`, `fw gates`, `fw approve` and `fw check --rerun`/`--regression` hold a run lock.
- `fw new` and `fw start` note unfinished dependencies. The Stop hook asks for a push once the feature is done.

### Fixed

- Ways past the checks closed: backdated commits and refs moved without a checkout, hard links to locked files,
  verdicts no evaluator run gave, a `report.md` that differs from `report.json`, features hidden from `fw check` by
  deleting their spec or lock, and feature ids in other spellings.
- `fw approve` refuses an AC test that does not run (exit 126, 127, 128+ or a timeout), and a gate that runs AC
  tests.
- fw no longer waits for processes an AC test leaves running.
- Files in the approved test roots that were ignored later are kept.
