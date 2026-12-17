<div align="center">

# feature-workflow

**Build features with an AI agent that never grades its own work.**

[![CI](https://github.com/ahmetatar/feature-workflow/actions/workflows/ci.yml/badge.svg)](https://github.com/ahmetatar/feature-workflow/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D20-blue)](https://nodejs.org)
[![dependencies](https://img.shields.io/badge/dependencies-0-blue)](package.json)

</div>

A [Claude Code](https://claude.com/claude-code) plugin and a CLI, `fw`, for building a product one feature at a time.
You agree on what "done" means before any code is written; the agent then builds until a separate evaluator agent
says it is done; you review the result.

## Why

A coding agent left alone decides for itself when it has finished. It writes the code and the tests, and it can
change either until they agree: a test weakened, a criterion read loosely, a failure called flaky. Asking it to be
careful does not change who grades the work.

feature-workflow takes the grading away from the agent that builds:

- **The criteria and their tests come first.** Each acceptance criterion (AC) of a feature gets a test before any
  code. The tests must fail, and a human approves them; from then on they are locked.
- **Code checks what code can.** `fw` keeps the order, the locks, the test runs and the exit codes. Claude Code's
  hooks keep the agent from changing what is locked, and `fw check` in CI fails a branch that did anyway.
- **Another agent judges.** An evaluator agent with a fresh context and no edit tools checks each AC against the
  running code and records its verdict. A feature is done only when every AC passed for exactly that code.

You are there at the start and at the end, not in between.

## How it works

1. You and the agent plan the features in `PLAN.md`, with their dependencies.
2. For one feature, the agent writes `spec.md`: its ACs (Given, When, Then) and a failing test for each.
3. **You approve** the spec: `/feature-workflow:approve <id>`. `fw` checks that every test fails, then locks the spec
   and the tests in `lock.json`.
4. The agent builds the feature on its own branch, `feature/<id>`. Claude Code's Stop hook keeps it working until
   the locked tests pass and the evaluator has passed every AC, or until only a human can move it on.
5. **You review** the pull request (spec, tests, `lock.json`, code and the evaluator's report) and merge it.

The steps that are yours are slash commands the agent cannot run. A whole phase of the plan (features that do not
depend on each other) can be built in one session, with you there once before and once after.

## Requirements

- [Claude Code](https://claude.com/claude-code)
- Node.js 20 or later, and git
- A test runner for your stack, and a CI that can run `fw check` (the setup writes a GitHub Actions job)

## Install

In Claude Code:

```
/plugin marketplace add ahmetatar/feature-workflow
/plugin install feature-workflow@feature-workflow
```

Then, in your project, ask Claude to "set up the feature workflow". The setup skill runs `fw init`, fills the
gates (build, lint, unit tests) and `REFERENCES.md` (how to build and exercise the product), and writes the CI job
`.github/workflows/ci.fw.yml`. Make that job a required check.

Inside Claude Code the plugin puts `fw` on the agent's PATH. To run it in your own terminal:
`npm install -g github:ahmetatar/feature-workflow`.

## Quick start

```
"plan the features"                    → PLAN.md: features, dependencies, build order
"write the spec for feature-03"        → spec.md with ACs and their failing tests, on feature/feature-03
/feature-workflow:approve feature-03   → you lock the spec and tests
"build feature-03"                     → the agent builds, verifies and calls the evaluator until done
```

Then review the pull request. `fw status feature-03` exits 0 only when the feature is done for the code on the
branch.

To see a whole run without Claude Code, [test/example/RUN.md](test/example/RUN.md) builds a small Node API feature by
feature and shows every `fw` output.

## Extensions

The core fits any product, a library included. What only some projects need comes as an extension, each in its own
repository: [`fw-ui`](https://github.com/ahmetatar/fw-ui) (the evaluator drives the app's screens),
[`fw-design`](https://github.com/ahmetatar/fw-design) (a design system the agent cannot change) and
[`fw-pr`](https://github.com/ahmetatar/fw-pr) (the agent fixes its pull request until CI passes). See
[Extensions](docs/reference.md#extensions).

## Documentation

- [Reference](docs/reference.md): the files, the document format, fixes, extensions, the loop, phases, CI, every
  state, the human commands and the CLI.
- [Guarantees](docs/guarantees.md): what each check guards against, and what it cannot stop.
- [Architecture](docs/architecture.md): the components and how one feature moves through them.
- [Stack contracts](skills/setup/stacks/CONTRACT.md): how the setup settles tools, layout and gates for a stack
  (Node, .NET, Python, Rust APIs).

`fw help` lists the commands; `fw <command> --help` explains one.

## Contributing

Bug reports and pull requests are welcome; read [CONTRIBUTING.md](CONTRIBUTING.md) first. Report security issues
privately, as [SECURITY.md](SECURITY.md) says. Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).
Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE). The vendored [typed-markdown](https://github.com/ahmetatar/typed-markdown) and its bundled Markdown
parser keep their licenses, in [vendor/typed-markdown/](vendor/typed-markdown/).
