# feature-workflow

Plan features, define their done criteria as executable acceptance tests **before** any code,
build them with an agent, and let an **independent evaluator** decide when they are done.
The agent that builds a feature never grades it.

Code does what code can check (order, locks, test runs, exit codes): the `fw` CLI.
Judgement goes to the LLM: writing specs, building, and the evaluator's verdict.
The same commands work by hand, in a normal session, or as a `/goal` condition.

## Install

Claude Code plugin (skills, hook, spec reviewer):

```
/plugin marketplace add <path or git URL of this folder>
/plugin install feature-workflow@feature-workflow
```

CLI (Node 20+, no dependencies): inside Claude Code the plugin's `bin/` is on the Bash tool's PATH, so the agent runs `fw` with no install.
Your own terminal and CI need it too (`fw approve` is yours to run): `npm install -g github:ahmetatar/feature-workflow`.
Then in a project: `fw init`, or ask Claude to "set up the feature workflow".

## Flow

| Step | Who | Command | Result |
|---|---|---|---|
| Plan | agent + human | `fw plan`, `fw next` | `PLAN.md`: features, `Depends on`, build order |
| Spec | agent + human | `fw new <id>`, `fw lint <id>` | `spec.md` with ACs, and each AC's test written before the code |
| Review | spec-reviewer agent | — | vague, untestable or missing criteria found before approval |
| Approve | **human** | `fw approve <id>` | every AC test must fail first; spec and tests locked in `lock.json` |
| Build | agent | — | code until the locked tests pass |
| Verify | `fw` + evaluator | `fw verify <id>` | gates, AC tests, then a fresh Claude session checks each AC and drives the app |
| Done | — | `fw status <id>` | exit 0 only when every AC passed for exactly this code |

Done criteria change in their own PR (spec, tests, `lock.json`), never next to the code they judge:
`fw check --against <base>` enforces that in CI.

## Files

```
.feature-workflow/config.json   base branch, features dir, gates, evaluator settings
docs/features/
  PLAN.md                       intent and features (## <id>: <title>, - Depends on:, - Scope:)
  REFERENCES.md                 how to build, start, drive and stop the app; the evaluator reads it
  <id>/spec.md                  goal, scope, contracts, edge cases, ## AC-NN sections   (locked)
  <id>/tasks.md                 the agent's build plan; not locked
  <id>/lock.json                sha256 of spec.md and every AC test                     (written by fw approve)
  <id>/report.json, report.md   verdict per AC for one commit                           (written by fw verify)
```

An AC:

```markdown
## AC-01: Guest finds an order by its id
- Type: e2e                     # e2e | integration | unit | manual
- Test: `tests/e2e/order-search.spec.ts`
- Run: `npx playwright test tests/e2e/order-search.spec.ts`

Given an order 1001 exists and I am on /orders
When I type 1001 into [data-testid=order-search] and press Enter
Then the row for order 1001 is shown with status "Shipped"
```

`manual` ACs (real device, real payment) are never passed by the evaluator: a human checks them and
runs `fw signoff <id> <AC> --note "..."`.

## State

Nothing stores a feature's state; `fw` computes it from the files.

| State | Meaning | Exit of `fw status <id>` |
|---|---|---|
| `no-spec` | in the plan, no spec | 2 |
| `draft` | spec, not approved | 2 |
| `approved` | locked, not verified | 1 |
| `lock-broken` | a locked file changed | 1 |
| `stale` | report is for other code, or an older approval | 1 |
| `failing` | a gate, test or evaluator verdict failed | 1 |
| `needs-human` | a manual AC or an evaluator question is open | 2 |
| `done` | every AC passed for this code and this approval | 0 |

Exit 1: the agent can move it on. Exit 2: only a human can.

## With /goal

```
/goal `fw status feature-03` exits 0. Stop if it exits 2.
```

The goal's evaluator only reads the transcript, so the condition is an exit code it can see.
`fw verify` may run longer than a tool call's limit; the skills run it in the background, and the goal
waits for background work. Use auto mode for unattended runs.

## CLI

`fw help` lists the commands; `fw <command> --help` explains one.

| Command | Does |
|---|---|
| `init` | create config, PLAN.md and REFERENCES.md |
| `plan` | check PLAN.md (ids, dependencies, cycles); print the build order and states |
| `next` | features whose dependencies are done, and what each needs |
| `new <id>` | feature folder from the templates |
| `lint [<id>...]` | structure of PLAN.md and specs |
| `approve <id>` | human: red check, then lock |
| `reopen <id>` | human: unlock a spec to change it |
| `signoff <id> <AC>` | human: sign off a `needs-human` AC |
| `verify <id>` | gates, AC tests, evaluator; writes the report |
| `status [<id>]` | done or not, as an exit code |
| `check [--against <ref>]` | CI: locks intact; approvals change only in spec-only branches |
| `hook` | Claude Code PreToolUse hook |

## How the agent is kept honest

- **Tests before code.** AC tests are written with the spec and must fail at approval, so they can fail.
- **Locked criteria.** `lock.json` holds the hashes; `fw status`, `fw verify` and `fw check` refuse a changed file.
- **No self-grading.** `fw verify` starts the evaluator itself (`claude -p`, fresh context, no edit tools) and writes
  the report. The prompt is `prompts/evaluator.md`; it fails tests that mock the behaviour or assert less than the AC.
- **The hook** blocks edits to locked files, lock and report files, and the human-only commands.

Known limits: the hook matches paths in shell commands, so a path built at runtime gets past it; `fw check`
in CI catches a changed locked file, but not a fabricated report. A report is trustworthy because the agent cannot write it, not because CI re-checks it.

## Development

`npm test` (Node's test runner; each CLI test builds a throwaway git repo). `FW_EVALUATOR_CMD` replaces
the evaluator with a shell command that reads the prompt on stdin and prints `{"verdicts": [...]}`.

```
bin/fw.js              entry point (npm)
bin/fw                 entry point on the agent's PATH (plugin bin/)
src/cli.js             argument parsing, dispatch, help
src/commands/*.js      one file per command
src/lib/*.js           plan, spec, lock, report, state, evaluator, git, project, run
prompts/evaluator.md   evaluator instructions
templates/             PLAN.md, REFERENCES.md, feature/spec.md, feature/tasks.md
skills/                setup, plan, spec, implement, verify
agents/spec-reviewer.md
hooks/hooks.json
```
