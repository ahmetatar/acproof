<div align="center">

# acproof

**Build features with an AI agent that never grades its own work.**

[![CI](https://github.com/ahmetatar/acproof/actions/workflows/ci.yml/badge.svg)](https://github.com/ahmetatar/acproof/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D20-blue)](https://nodejs.org)
[![dependencies](https://img.shields.io/badge/dependencies-0-blue)](package.json)

</div>

A [Claude Code](https://claude.com/claude-code) plugin and a CLI, `acproof`, for building a product one feature at a
time. You agree on what "done" means before any code is written; the agent then builds until a separate evaluator agent
says it is done; you review the result.

## Try the Orders API demo without Claude Code

Prerequisites: Node.js 20+ and Git. Use a disposable clone: the script regenerates the example and its transcript.

```bash
git clone --depth 1 --branch v1.2.0 https://github.com/ahmetatar/acproof.git acproof-demo
cd acproof-demo
node test/example/build.mjs
```

Open [`test/example/RUN.md`](test/example/RUN.md) in your clone. For the `orders` feature:

- `acproof verify orders` exits `1` and reports `unevaluated`, even though the gate and acceptance tests pass.
- After the script submits the evaluator verdicts, `acproof status orders` exits `0` and reports `DONE`.

This is a real CLI run with scripted agent, evaluator, and human inputs. It does not install or call Claude Code.

## Why

A coding agent left alone decides for itself when it has finished. It writes the code and the tests, and it can
change either until they agree: a test weakened, a criterion read loosely, a failure called flaky. Asking it to be
careful does not change who grades the work.

acproof takes the grading away from the agent that builds:

- **The criteria and their tests come first.** Each acceptance criterion (AC) of a feature gets a test before any
  code. The tests must fail, and a human approves them; from then on they are locked.
- **Code checks what code can.** `acproof` keeps the order, the locks, the test runs and the exit codes. Claude Code's
  hooks keep the agent from changing what is locked, and `acproof check` in CI fails a branch that did anyway.
- **Another agent judges.** An evaluator agent with a fresh context and no edit tools checks each AC against the
  running code and records its verdict. A feature is done only when every AC passed for exactly that code.

You are there at the start and at the end, not in between.

## How it works

1. You and the agent plan the features in `PLAN.md`, with their dependencies.
2. For one feature, the agent writes `spec.md`: its ACs (Given, When, Then) and a failing test for each.
3. **You approve** the spec: `/acproof:approve <id>`. `acproof` checks that every test fails, then locks the spec
   and the tests in `lock.json`. Specs are written and approved on your local main, where you see them side by side;
   nothing is pushed there, they reach the remote with the pull requests.
4. The agent builds the feature on its own branch, `feature/<id>`. Claude Code's Stop hook keeps it working until
   the locked tests pass and the evaluator has passed every AC, or until only a human can move it on.
5. **You review** the pull request (spec, tests, `lock.json`, code and the evaluator's report) and merge it with a
   merge commit. A squash or rebase merge drops the commits that hold the approved tests, and CI's regression run
   then fails on every later pull request. `git log --first-parent` shows one line per pull request.

The steps that are yours are slash commands the agent cannot run.

## The loop and phases

**The loop.** After you approve a spec, `/acproof:build feature-03` (or "build feature-03") is all it takes; until you say so, nothing is
built, also when the agent opens the feature's branch. Each time the agent tries to end its turn,
the Stop hook runs `acproof status feature-03`: while the feature is not done, it sends the agent back with what is
left. It lets the agent stop when the feature is done, when only a human can move it on, when nothing changed since the
last time it sent the agent back, or after `maxIterations` times (default 10). Once the feature is done, the hook asks
for a push and the run ends at the pull request. With the [`acproof-pr`](https://github.com/ahmetatar/acproof-pr)
extension it goes on from there: the agent waits for the pull request's CI with `acproof pr wait`, fixes what fails and
pushes again, at most `fixes` times (default 3), then hands the pull request to you. It never merges. Each session
leaves an entry in `progress.md`, so the next one starts where this one stopped. Turn it off with `"loop": false` in
`config.json`.

**Phases.** A feature's phase is 0 when it depends on nothing, else one more than the highest phase it depends on
(`acproof plan` prints it). The features of one phase do not depend on each other, so one session can build them
all, each on its own branch and pull request:

```
"write the specs for phase 0"   → a spec and failing tests for every feature of phase 0
/acproof:approve --phase 0      → you approve them all at once
/acproof:build --phase 0        → the loop builds them one after the other, each to its pull request
```

`/acproof:approve --phase 0 --build` does the last two in one command (`/acproof:approve <id> --build` for one feature).

The phase run ends when every feature of the phase is done or waits on a human, when nothing changed since the last
move, or after `maxIterations` moves. A feature the loop leaves unfinished goes to you and the run moves on; "build
phase 0" again picks up from there. With `acproof-pr`, the run does not move on while the agent waits on a pull
request's CI; it goes on once that CI passes or the pull request is handed to you. After you merge the pull requests,
phase 1 can start: acproof brings the local base up to date itself, and does not start a feature while one it depends on
is not done there.

Details: [The loop](docs/reference.md#the-loop) and [Phases](docs/reference.md#phases).

## Requirements

- [Claude Code](https://claude.com/claude-code)
- Node.js 20 or later, and git
- A test runner for your stack, and a CI that can run `acproof check` (the setup writes a GitHub Actions job)

## Install

In Claude Code:

```
/plugin marketplace add ahmetatar/acproof
/plugin install acproof@acproof
```

Then, in your project, ask Claude to "set up acproof". The setup skill runs `acproof init`, fills the
gates (build, lint, unit tests) and `REFERENCES.md` (how to build and exercise the product), and writes the CI job
`.github/workflows/ci.acproof.yml`. Make that job a required check.

Inside Claude Code the plugin puts `acproof` on the agent's PATH. To run it in your own terminal:
`npm install -g acproof`.

## Quick start

```
"plan the features"                    → PLAN.md: features, dependencies, build order
"write the spec for feature-03"        → spec.md with ACs and their failing tests, on main
/acproof:approve feature-03   → you lock the spec and tests
/acproof:build feature-03     → the agent builds, verifies and calls the evaluator until done
```

Then review the pull request. `acproof status feature-03` exits 0 only when the feature is done for the code on the
branch.

To see a whole run without Claude Code, [test/example/RUN.md](test/example/RUN.md) builds a small Node API feature by
feature and shows every `acproof` output.

## Extensions

The core fits any product, a library included. What only some projects need comes as an extension, each in its own
repository: [`acproof-ui`](https://github.com/ahmetatar/acproof-ui) (the evaluator drives the app's screens),
[`acproof-design`](https://github.com/ahmetatar/acproof-design) (a design system the agent cannot change) and
[`acproof-pr`](https://github.com/ahmetatar/acproof-pr) (the agent fixes its pull request until CI passes). See
[Extensions](docs/reference.md#extensions).

To watch a run in the browser, there is [`acproof-dashboard`](https://github.com/ahmetatar/acproof-dashboard): a local,
read-only page with the loop, the features and what waits on you.

## Documentation

- [Reference](docs/reference.md): the files, the document format, fixes, extensions, the loop, phases, CI, every
  state, the human commands and the CLI.
- [Guarantees](docs/guarantees.md): what each check guards against, and what it cannot stop.
- [Architecture](docs/architecture.md): the components and how one feature moves through them.
- [Stack contracts](skills/setup/stacks/CONTRACT.md): how the setup settles tools, layout and gates for a stack
  (Node, .NET, Python, Rust APIs).

`acproof help` lists the commands; `acproof <command> --help` explains one.

## Contributing

Bug reports and pull requests are welcome; read [CONTRIBUTING.md](CONTRIBUTING.md) first. Report security issues
privately, as [SECURITY.md](SECURITY.md) says. Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).
Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE). The vendored [typed-markdown](https://github.com/ahmetatar/typed-markdown) and its bundled Markdown
parser keep their licenses, in [vendor/typed-markdown/](vendor/typed-markdown/).
