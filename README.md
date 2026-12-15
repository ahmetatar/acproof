# feature-workflow

Build features with an AI agent that never grades its own work.

1. You and the agent write a spec. Each acceptance criterion (AC) gets a test, written **before** any code.
2. **You approve** the spec. Its tests are locked in `lock.json`.
3. The agent builds the feature until the locked tests pass.
4. A **separate evaluator agent** checks each AC and records its verdict.
5. **You review** the PR and merge it.

You are there at the start and at the end, not in between. The `fw` CLI does what code can check (order, locks,
test runs, exit codes). The LLM does the judgement: writing specs, building, and the evaluator's verdict.

## Install

In Claude Code:

```
/plugin marketplace add <path or git URL of this folder>
/plugin install feature-workflow@feature-workflow
```

Then, in your project, ask Claude to "set up the feature workflow" (or run `fw init`). This writes the config,
`PLAN.md`, `REFERENCES.md` and a CI job, `.github/workflows/ci.fw.yml`. Make that job a required check.

Inside Claude Code the agent runs `fw` with no install. To use `fw` in CI or your own terminal (Node 20+):
`npm install -g github:ahmetatar/feature-workflow`.

## Use

```
"plan the features"                    → PLAN.md: features, dependencies, build order
"write the spec for feature-03"        → spec.md with ACs and their failing tests, on feature/feature-03
/feature-workflow:approve feature-03   → you lock the spec and tests
"build feature-03"                     → the agent builds, verifies and calls the evaluator until done
```

Then review the PR. One feature is one branch, `feature/<id>`, and one PR (spec, tests, `lock.json`, code, report).

Or a whole phase at once (the features of one dependency level, `fw plan` shows them), with you there once before and
once after:

```
"write the specs for phase 0"
/feature-workflow:approve --phase 0
"build phase 0"                        → the loop takes each feature in turn, one PR each
```

Details in [docs/reference.md](docs/reference.md#phases).

## Flow

| Step | Who | Command | Result |
|---|---|---|---|
| Plan | agent + human | `fw plan`, `fw next` | `PLAN.md`: features, `Depends`, build order |
| Spec | agent + human | `fw new <id>`, `fw lint <id>` | `spec.md` with ACs, and each AC's test |
| Review | spec-reviewer agent | — | vague, untestable or missing criteria found before approval |
| Approve | **human** | `/feature-workflow:approve <id>` | every AC test must fail first, every gate pass; spec and tests locked |
| Build | agent, in a loop | `fw start <id>`, `fw gates <id>` | code until the locked tests pass; the Stop hook keeps it going |
| Verify | `fw`, then the evaluator | `fw verify <id>`, `fw judge <id>` | gates and AC tests on this commit, then the evaluator's verdict per AC |
| Done | — | `fw status <id>` | exit 0 only when every AC passed for exactly this code |
| Merge | **human** | — | reviews the PR and merges it |

After approval, any change to the spec or its tests is visible: `fw status` and `fw verify` refuse it, and
`fw check` fails it in CI.

## An acceptance criterion

```markdown
### `AC-01` Guest finds an order by its id

- **Type:** `e2e`
- **Tests:** `tests/e2e/order-search.spec.ts`
- **Run:** `npx playwright test tests/e2e/order-search.spec.ts`

**Given** an order 1001 exists and I am on /orders

**When** I type 1001 into [data-testid=order-search] and press Enter

**Then** the row for order 1001 is shown with status "Shipped"
```

Type is `e2e`, `integration`, `unit` or `manual`. A `manual` AC (real device, real payment) is never passed by the
evaluator: a human checks it and runs `/feature-workflow:signoff <id> <AC> --note "..."`.

## Feature states

`fw status <id>` computes the state from the files; nothing stores it.

| State | Meaning | Exit |
|---|---|---|
| `no-spec` | in the plan, no spec | 2 |
| `draft` | spec, not approved | 2 |
| `approved` | locked, not verified | 1 |
| `lock-broken` | a locked file changed | 1 |
| `stale` | the report is for other code or an older approval | 1 |
| `failing` | a gate, test or evaluator verdict failed | 1 |
| `unevaluated` | tests pass; the evaluator has not judged yet | 1 |
| `needs-human` | a manual AC or an evaluator question is open | 2 |
| `done` | every AC passed for this code and this approval | 0 |

Exit 1: the agent can move it on. Exit 2: only a human can.

## Human commands

Typed in the Claude Code session. The agent cannot run them.

| Slash command | Does |
|---|---|
| `/feature-workflow:approve <id>` | check the tests fail, then lock the spec and tests |
| `/feature-workflow:reopen <id>` | unlock a spec to change it |
| `/feature-workflow:signoff <id> <AC> --note "..."` | sign off a manual AC |
| `/feature-workflow:overrule <id> <AC> --verdict <pass\|fail> --note "..."` | record an evaluator verdict you found wrong; every later evaluator learns from it |

The same `fw` commands work in a terminal.

## Extensions

The core fits any product, a library included. What only some projects need is an extension: install its plugin,
then mount it in the project.

```
/plugin install fw-ui@feature-workflow
fw ext add ui
```

| Extension | Adds |
|---|---|
| [`ui`](https://github.com/ahmetatar/fw-ui) | the evaluator starts the app and drives its screens (simulator, browser) |
| [`design`](https://github.com/ahmetatar/fw-design) | a design system you lock; code generated from its tokens, raw values refused (needs `ui`) |
| [`pr`](https://github.com/ahmetatar/fw-pr) | after the push, the agent waits for CI on its PR and fixes what fails; never merges |

## CLI

`fw help` lists the commands; `fw <command> --help` explains one.

| Command | Does |
|---|---|
| `init` | create the config, PLAN.md, REFERENCES.md and the CI job |
| `plan` | check PLAN.md; print the build order and states |
| `next` | features whose dependencies are done |
| `new <id>` | create `feature/<id>` and the feature folder |
| `card <kind>` | the format of PLAN.md, spec.md, tasks.md or progress.md, with an example |
| `lint [<id>...]` | check the documents' structure, by line and column |
| `approve`, `reopen`, `signoff`, `overrule` | human only (see above) |
| `start <id>` | switch to `feature/<id>` and print its state |
| `gates [<id>]` | run the gates (and, with an id, the AC tests that passed last time) |
| `verify <id>` | run the gates and AC tests on this commit; write the report |
| `judge <id>` | evaluator only: record its verdicts |
| `status [<id>]` | done or not, as an exit code |
| `check` | CI: locks intact, every feature the branch builds done for its code, tests pass here |
| `ext`, `notes` | manage extensions; what they add to the skills and agents |
| `hook` | the Claude Code hooks |

## More

- [docs/guarantees.md](docs/guarantees.md): how the agent is kept honest, and the known limits
- [docs/reference.md](docs/reference.md): files, document format, extensions, the loop, parallel CI, every state and CLI option, development
- [docs/architecture.md](docs/architecture.md): components and how they fit together
