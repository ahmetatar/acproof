# What a stack contract is

acproof knows what it needs from a project; a stack contract says how one stack gives it. It settles, for one kind of
product on one platform (an HTTP API on .NET, a CLI in Rust), every choice setup would otherwise ask, and the
commands acproof runs. The contracts here cover what the core runs: gates, AC tests, and the evaluator's shell. An
extension's contracts (the ui extension's, for screens) follow the same rules and add their own.

One file per contract, `<platform>-<kind>.md`, with these sections in this order. Each must answer its question
with the stack's real commands; "use the usual tool" is not an answer.

## Ask

The choices still open, and only those (project name, data store). Everything else in the contract is settled, and
setup asks nothing about it.

## Tools

A table, one row per job: runtime, language, type check, framework, validation, tests, property tests, lint, package manager,
data, and what the evaluator drives the app with. Then **Never add**: what an agent would reach for that this
stack does not use.

- The toolchain is pinned in a file the repo commits (`global.json`, `rust-toolchain.toml`, `.python-version`,
  `engines`), and the dependencies by a committed lock file, so CI builds what was built here.

## Layout

Where app code, the builder's tests, the AC tests and their helpers go, and how a new module is added. Setup copies
this into the project's `CLAUDE.md`.

## Gates and AC tests

The heart of the contract. It gives the gates, the Run of one AC, `runTarget`, `testRoots`, `watchPaths`,
`regression` and `retest`, and each must hold:

1. **No gate builds, type-checks or runs an AC test.** The gates are build, lint (and type check) and the
   builder's own tests. An approved feature's AC tests fail, and may not even compile, until it is built, and the
   gates run on every feature: one AC test in a gate fails them all (`acproof approve` refuses such a gate). So the AC
   tests sit where no gate reaches them: a folder, project or crate the gate commands leave out by name. Never a
   name pattern the AC files must keep to stay out. A formatter or linter that only reads the files may cover
   them.
2. **A Run runs one AC's test files, and only those.** The contract gives its form, with `<feature>` and `<file>`
   in it, and the AC test's path.
3. **`runTarget` says how the Run names a test file**, in the runner's own words: `{path}` (the default) for a
   runner that takes a path, `--test {stem}` for cargo. `acproof lint` holds every Run to it.
4. **A Run's exit code is honest.** 0 only when the AC's tests ran and passed. Non-zero for a failing assertion, a
   test that does not build, a test file that is missing, a run that found no test, and a skipped test (a skipped
   test proves nothing, and most runners pass it). The runner and its
   settings are chosen for this; where the runner cannot, a short runner script in a test root wraps it and the
   Run calls that. Where neither can fail an empty run, the contract says so: the
   spec-reviewer and the evaluator, who read every AC test, are then what catches a test file that holds no test.
5. **`testRoots` holds every file an AC test runs with, and no app code.** The AC tests, their helpers and
   fixtures, and the runner's config. A file both the app and the tests read (a manifest, a build props file) is
   app code. The AC tests' runner settings live inside a root, in a file the runner reads before any app-side one,
   and the Run calls the runner so that no app-side alias or setting stands in for it. An app-side file that can
   still steer an AC run is named in REFERENCES.md, so the evaluator reads a change to it as code, and is at the
   repository root or in `watchPaths`, so `acproof check` lists a change to it for the PR reviewer.
6. **The tests are hermetic.** They pass from a clean checkout after the install steps alone: the app in-process
   or on port 0, the data store started by the tests or by a command in REFERENCES.md, no third-party service
   (an AC that needs one is `manual`).
7. **`regression`** names the AC types that are fast in this stack (`acproof verify` runs those of the done features a
   feature depends on).
8. **`retest`** names the AC types this stack's CI cannot run, `[]` when it runs them all: `acproof verify` runs those
   after every fix, where it otherwise leaves the tests that passed to CI. Where it hangs on the project's CI (a macOS
   runner), the contract says what to ask and both values.
9. **A property AC test repeats itself.** The contract names a property test library that shrinks a failing input, and
   gives a helper in a test root that every property AC test takes its settings from: seed 1 and 100 runs, or
   `ACPROOF_FUZZ_SEED` and `ACPROOF_FUZZ_RUNS` when set. Only `acproof check --fuzz` sets them (acproof removes them from
   every other run). The library saves no failing inputs between runs. It is installed at setup: a missing library
   would make the first property AC's test fail for the wrong reason.

## REFERENCES.md

What setup writes there: Build; Exercise (how to start the app, how to tell it is ready, how to drive it the way
its users do, how to stop it, leaving nothing running); seed data and test accounts; Limits, with the app-side
files that can steer an AC run (rule 5). The evaluator uses only these commands and the tools the contract names,
with no edit tools.

## CI

The install steps `ci.acproof.yml` needs for the gates and the AC tests (the toolchain from its pin file, then the
lock file), and whether the e2e tests are split into parallel parts.

## Proof

A contract is added only once a scratch project has proven it, with these runs:

- Setup from an empty folder: `acproof gates` passes, and every REFERENCES.md command works from a clean checkout.
- The Run's exit codes: a passing test 0; a failing assertion, a test that does not build, a missing file and a
  file that builds and holds no test each non-zero (or, for the last, the limit the contract states).
- An AC test that uses code not written yet leaves every gate green.
- A property test whose rule holds: 0, the same inputs on every run, others with `ACPROOF_FUZZ_SEED` and as many as
  `ACPROOF_FUZZ_RUNS` says. One whose rule is broken: non-zero, with the shrunk input in the output.
- App-side settings that would turn a failing or empty AC run into a pass (the runner's config, build settings,
  aliases) leave it failing.
- A feature to done: `acproof approve` (each AC test fails first, the gates pass with them in place), the code,
  `acproof verify`, the evaluator's verdicts, `acproof check --rerun all --regression all`.

The contract's last line names the versions it was proven with.
