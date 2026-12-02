# feature-workflow

Plan features, define their done criteria as executable acceptance tests **before** any code,
build them with an agent, and let an **independent evaluator** decide when they are done.
The agent that builds a feature never grades it.

Code does what code can check (order, locks, test runs, exit codes): the `fw` CLI.
Judgement goes to the LLM: writing specs, building, and the evaluator's verdict.
The same commands work by hand, in a normal session, or as a `/goal` condition.

## Install

Claude Code plugin (skills, hooks, spec reviewer and evaluator agents):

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
| Design (UI) | agent + human | `fw design init`, `fw design build`, `fw design lint` | `docs/design`: tokens chosen with the human, code generated from them |
| Approve design | **human** | `fw design approve` | tokens, `DESIGN.md` and generated code locked; features can be approved now |
| Plan | agent + human | `fw plan`, `fw next` | `PLAN.md`: features, `Depends on`, build order |
| Spec | agent + human | `fw new <id>`, `fw lint <id>` | on `feature/<id>`: `spec.md` with ACs, and each AC's test written before the code |
| Review | spec-reviewer agent | — | vague, untestable or missing criteria found before approval |
| Approve | **human** | `fw approve <id>` | every AC test must fail first; spec and tests locked in `lock.json` |
| Build | agent, in a loop | `fw start <id>`, `fw gates <id>` | on `feature/<id>`: code until the locked tests pass; the Stop hook keeps it going |
| Verify | `fw`, then the evaluator agent | `fw verify <id>`, `fw judge <id>` | gates and AC tests on this commit; then a separate agent checks each AC, drives the app and records its verdicts |
| Done | — | `fw status <id>` | exit 0 only when every AC passed for exactly this code |
| Merge | **human** | — | reviews the feature's PR and merges it |

One run builds one feature on its own branch, `feature/<id>`, and ends with one PR (spec, tests, `lock.json`,
code and report): the human is there at the start (approve the spec) and at the end (review the PR), not in between.
After approval, `lock.json` makes any change to the done criteria visible: `fw status` and `fw verify` refuse it,
and `fw check` fails it in CI. `fw check` also lists every `lock.json` changed after (or together with) code in the
branch, for the reviewer: a re-approval mid-build is allowed, but it is never hidden.

## Files

```
.feature-workflow/config.json   base branch, features dir, gates, featureBranch, loop, maxIterations
docs/features/
  PLAN.md                       intent and features (## <id>: <title>, - Depends on:, - Scope:)
  REFERENCES.md                 how to build, start, drive and stop the app; the evaluator reads it
  <id>/spec.md                  goal, scope, contracts, edge cases, ## AC-NN sections   (locked)
  <id>/tasks.md                 the agent's build plan; not locked
  <id>/progress.md              the agent's notes between sessions: did, state, next, blocked on; not locked
  <id>/lock.json                sha256 of spec.md, every AC test and its support files  (written by fw approve)
  <id>/report.json, report.md   verdict per AC for one commit                (written by fw verify and fw judge)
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

## Design system

A UI project settles its design system once, with the human, before any feature (design skill), and the agent
cannot change it afterwards.

```
docs/design/
  DESIGN.md       intent, ## Outputs, ## Contrast, ## Forbidden, ## Allowed             (locked)
  tokens.json     W3C design tokens: palette, semantic colors (light/dark), typography,
                  spacing, radius, motion; the only source of these values               (locked)
  specimen.html   every token and contrast check on one page, for the human              (generated, locked)
  lock.json       sha256 of all of the above and the generated code   (written by fw design approve)
```

- **One source, generated code.** `fw design build` writes each target's code from `tokens.json`:
  `swiftui` (`DesignTokens.swift`: `DS.Color`, `DS.Typography`, `DS.Spacing` …) and `css` (`tokens.css`, custom
  properties with a dark-mode block). `fw design lint` fails generated code that no longer matches.
- **Checked, not trusted.** Aliases resolve, types match, no cycles; every `## Contrast` pair meets its WCAG ratio
  in light and dark mode.
- **Locked.** `fw design approve` (human only) locks it; `fw approve <id>` refuses features until then. The hook
  blocks edits to the locked files and to `config.json` (so `"design"` cannot be switched off); a changed file makes
  the feature being built `lock-broken`. `fw design reopen` (human only) unlocks it.
- **Used, not bypassed.** `## Forbidden` lists raw values as `glob` + regex (defaults per target: `Color(red:`,
  `.foregroundStyle(.red)`, `.font(.system(`, `.padding(16)`, `#ff0000`, `margin: 12px`, Tailwind `bg-[#…]`).
  `fw design lint` fails each match outside the design system and `## Allowed`, by file and line. `fw verify` runs it
  as a gate; `fw check` runs it in CI and lists a design re-approval after code, or a changed `"design"` setting.
- **A new token is a human's decision.** The agent stops and asks; the human reopens, the design skill changes the
  tokens on the feature's branch, the human approves again, and the PR shows it.

Limits: the regexes see one line at a time, so a value assembled at runtime gets past them; that a feature used the
right semantic token (`danger`, not `success`) is for the spec's Contracts and the evaluator. `fw lint` fails a spec
that names a token `tokens.json` does not have; `fw design tokens <token>` gives the evaluator its resolved values.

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
| `unevaluated` | tests pass; the evaluator agent has not judged yet | 1 |
| `needs-human` | a manual AC or an evaluator question is open | 2 |
| `done` | every AC passed for this code and this approval | 0 |

Exit 1: the agent can move it on. Exit 2: only a human can.

## The loop

One run is one feature on its branch, `feature/<id>` (`featureBranch` in `config.json`). On that branch the
Stop hook keeps the agent working: while `fw status <id>` exits 1, it sends the agent back with what is left
(and any uncommitted tracked changes) instead of letting it end its turn. It lets the agent stop when the feature
is done or waits on a human (exit 2), when nothing changed since the last block (a stuck agent writes what it
needs under "Blocked on" in `progress.md`), or after `maxIterations` blocks in one session (default 10).
Other branches are not affected. Each session starts from `progress.md` and `git log`, and ends with an entry
there and a commit; lessons for the whole project go into its `CLAUDE.md`. When the loop would let the agent stop
but the session committed work and no commit touched `progress.md`, the Stop hook asks for the entry, once per
commit (the SessionStart hook records where the session began).
Off with `"loop": false` in `config.json`, or `FW_LOOP=0 claude` for one interactive session.

## With /goal

```
/goal `fw status feature-03` exits 0. Stop if it exits 2.
```

The goal's evaluator only reads the transcript, so the condition is an exit code it can see.
Use auto mode for unattended runs.

## CLI

`fw help` lists the commands; `fw <command> --help` explains one.

| Command | Does |
|---|---|
| `init` | create config, PLAN.md and REFERENCES.md |
| `plan` | check PLAN.md (ids, dependencies, cycles); print the build order and states |
| `next` | features whose dependencies are done, and what each needs |
| `new <id>` | switch to `feature/<id>` (created from the base), feature folder from the templates |
| `lint [<id>...]` | structure of PLAN.md and specs: fields, leftover template text, tokens the design system lacks |
| `approve <id>` | human: red check, then lock |
| `reopen <id>` | human: unlock a spec to change it |
| `signoff <id> <AC>` | human: sign off a `needs-human` AC |
| `start <id>` | switch to `feature/<id>` (created from the base) and print its state |
| `gates [<id>]` | the gates; with an id, also the AC tests that passed in its last report |
| `verify <id>` | gates and AC tests on this commit; writes the report for the evaluator |
| `judge <id>` | evaluator agent only: record its verdicts (JSON on stdin) |
| `status [<id>]` | done or not, as an exit code |
| `check [--base <ref>]` | CI: specs and AC tests match their approval; lists approvals changed after code |
| `design <sub>` | design system: `init`, `build`, `lint`, `status`, `tokens` (values resolved per mode); human: `approve`, `reopen` |
| `hook` | Claude Code PreToolUse, SessionStart and Stop hook |

## How the agent is kept honest

- **Tests before code.** AC tests are written with the spec and must fail at approval, so they can fail.
- **Locked criteria.** `lock.json` holds the hashes of the spec, the AC tests and the files they rely on
  (`## Test support`: runner config, helpers, fixtures); `fw status <id>` and `fw verify` refuse a changed file.
  Support files can be shared, so they bind only the feature being built: once it is done, a later feature may change them,
  and `fw check` looks only at specs and AC tests.
- **No self-grading.** A separate agent, `agents/evaluator.md` (fresh context, no edit tools), judges each AC and
  records its verdicts with `fw judge`. It fails tests that mock the behaviour or assert less than the AC.
- **The hook** blocks edits to locked files (the approved design system too), lock and report files, the human-only commands, and `fw judge`
  outside the evaluator agent (it reads `agent_type` from the hook input).
- **The loop** (Stop hook) does not let the agent declare done early: it ends its turn only when `fw status` says done or a human is needed.

Known limits: the hook matches paths in shell commands, so a path built at runtime gets past it; `fw check`
in CI catches a changed locked file, but not a fabricated report. A report is trustworthy because the agent cannot write it, not because CI re-checks it.
The docs do not show the exact `agent_type` a plugin agent gets in hook input; the hook accepts `evaluator` and
`feature-workflow:evaluator`.
A support file the spec does not list is not locked; the spec reviewer looks for them. An agent that rewrites
`lock.json` itself is not stopped, but `fw check` shows the changed approval in the PR.

## Development

`npm test` (Node's test runner; each CLI test builds a throwaway git repo). Tests play the evaluator by piping
`{"verdicts": [...]}` into `fw judge`.

```
bin/fw.js              entry point (npm)
bin/fw                 entry point on the agent's PATH (plugin bin/)
src/cli.js             argument parsing, dispatch, help
src/commands/*.js      one file per command
src/lib/*.js           plan, spec, lock, report, state, evaluator, git, project, run, gates, design, tokens
src/lib/gen/*.js       design system code generators: swiftui, css, specimen
templates/             PLAN.md, REFERENCES.md, feature/*, design/DESIGN.md, design/tokens.json
skills/                setup, design, plan, spec, implement, verify
skills/setup/stacks/   stack contracts: tools, layout, gates and REFERENCES per project type (ios, node-api)
agents/                spec-reviewer.md, evaluator.md
hooks/hooks.json
```
