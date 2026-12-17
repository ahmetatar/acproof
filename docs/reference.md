# Reference

Details behind the [README](../README.md): the files, the document format, the extensions, the loop and CI.
Why each check exists and what it cannot stop: [guarantees.md](guarantees.md).

## Files

```
.feature-workflow/config.json   base branch, features dir, gates, testRoots, runTarget, watchPaths, regression,
                                featureBranch, loop, maxIterations, commandTimeout, extensions
.feature-workflow/allowed_signers  optional: the keys that may sign approvals and sign-offs (git's SSH format)
.feature-workflow/calibration.json  the evaluator verdicts a human overruled; every later evaluator reads them
                                (written by fw overrule; records are only added)
docs/features/
  PLAN.md                       intent and features (### `<id>` <title>, - **Depends:**, the scope)
  REFERENCES.md                 how to build and exercise the product; the evaluator reads it
  <id>/spec.md                  goal, scope, contracts, edge cases, ### `AC-NN` criteria   (locked)
  <id>/tasks.md                 the agent's build plan (`T-NN` checkboxes, each Covers its ACs); not locked
  <id>/progress.md              the agent's notes between sessions, one ## <date> <time> entry each: Did, State,
                                Next, Blocked on, Shortcuts; not locked; entries are only added
  <id>/lock.json                sha256 of spec.md and every AC test; one git object per test root;
                                the gates and the extensions                           (written by fw approve)
  <id>/report.json, report.md   verdict per AC for one commit                (written by fw verify and fw judge;
                                committed after every run, so git keeps each one)
```

Every one of these documents is typed Markdown ([typed-markdown](https://github.com/ahmetatar/typed-markdown),
vendored in `vendor/`): `fw card <plan|spec|tasks|progress>` prints its format (an extension adds its own kinds), and `fw lint` reports each
problem with its line and column. The hook does the same right after the agent writes one. An AC:

```markdown
### `AC-01` Guest finds an order by its id

- **Type:** `e2e`
- **Tests:** `tests/e2e/order-search.spec.ts`
- **Run:** `npx playwright test tests/e2e/order-search.spec.ts`

**Given** an order 1001 exists and I am on /orders

**When** I type 1001 into [data-testid=order-search] and press Enter

**Then** the row for order 1001 is shown with status "Shipped"
```

Type is `e2e`, `integration`, `unit` or `manual`; every AC but a manual one names its tests, and its Run names each of
them as `runTarget` in `config.json` says: `{path}` (the default: the path itself), `{name}` (the file name) or `{stem}`
(the file name without its last extension), in the runner's own words. A runner that picks a test by its path keeps the
default; cargo picks it by target, so a Rust project sets `"--test {stem}"`, and the Run of
`acceptance/tests/orders_find.rs` must hold `--test orders_find`. The stack contract (setup) says which.

`fw check` lists every file a branch changes that a gate or a Run reads besides the test roots: the files at the
repository root, and the folders and files `watchPaths` in `config.json` lists, here or on the base (a Rust project
watches `.cargo` and `.config`). The stack contract says which.

`manual` ACs (real device, real payment) are never passed by the evaluator: a human checks them and
types `/feature-workflow:signoff <id> <AC> --note "..."`.

## Correcting the evaluator

When a human finds an evaluator verdict wrong (it passed behaviour that does not work, say, found in the PR review),
they record it: `/feature-workflow:overrule <id> <AC> --verdict fail --note "..."`. The note says what they saw and
what the evaluator should have checked. `fw overrule` appends the evaluator's verdict and reason, the human's and the
note to `.feature-workflow/calibration.json` and commits it; `fw notes evaluator` gives every later evaluator the
overrules as examples of how to judge in this project. `--retire` stops showing an AC's overrules (a lesson that moved
into the plugin's `agents/evaluator.md`, or one that no longer holds); the records stay. Every overrule is shown, none
dropped by count: only the human decides what the evaluator stops learning from.

An overrule changes no verdict and no state. The code is fixed the usual way: changes asked for in the PR, then
`fw verify` and the evaluator again; or, when the AC test passes while the behaviour is wrong, `fw reopen`.

## Fixes

A fix needs no spec. What decides its path is one question: does it change what an approved AC says or tests?

| The fix | Example | Path |
|---|---|---|
| changes no AC | a button 2px off, a typo, a crash no AC covers | a branch outside `feature/` (`fix/...`) and a PR, as in any project |
| keeps an AC test green while the behaviour is wrong | the evaluator passed it, the PR review or production found it broken | `fw overrule`, then `fw reopen <id>`: fix the test and the code on `feature/<id>`, approve again |
| changes what an AC asks for | its **Then** no longer holds | not a fix but a new requirement: `fw reopen <id>`, change the spec, approve again |
| adds behaviour no AC asked for | an empty search shows nothing, and no AC said what it should show | a new feature in `PLAN.md` |

On a branch outside `feature/` there is no loop: no spec, no approval, no evaluator. What holds there still holds:
the hook keeps the agent from changing locked files, and `fw check --regression` in CI runs the AC tests of every done
feature, so a fix that breaks one does not merge. A test the fix adds is the project's own, not locked.

## Extensions

An extension adds what only some projects need, on top of the core and without changing it: its own `fw` commands,
gates, locked files, checks and document kinds, and notes for the skills and agents. A library uses none.

| Extension | Adds | Plugin |
|---|---|---|
| `ui` | the product has screens: the evaluator starts the app and drives them (simulator, browser) as `REFERENCES.md`'s Start, Drive and Stop say; the ui skill and the UI stack contracts (iOS) | [`fw-ui`](https://github.com/ahmetatar/fw-ui) |
| `design` | a design system the human locks, code generated from its tokens, raw values refused (needs `ui`) | [`fw-design`](https://github.com/ahmetatar/fw-design) |
| `pr` | after the push, the agent waits for CI on its PR (`fw pr wait`), fixes what fails and pushes again, at most `fixes` times, then hands the PR to the human; never merges, and CI runs no agent | [`fw-pr`](https://github.com/ahmetatar/fw-pr) |

- **Installed apart from fw, mounted per project.** Each extension is a repository `fw-<name>` that is both a Claude
  Code plugin and an npm package. `/plugin install fw-<name>@feature-workflow` installs it: its code, skills and
  human slash commands (`/fw-design:design-approve`). `fw ext add <name>` then mounts it in the project: it writes
  it into `"extensions"` in `config.json` with the version installed (`{ "design": { "version": "1.0.0" } }`).
- **Only where it is installed.** fw loads an extension's code from Claude Code's installed plugins
  (`installed_plugins.json`), or from its npm package next to fw's own; never from the project, since the hook runs
  it and the agent writes the project. The hook keeps the agent from changing those folders and
  `installed_plugins.json`, and blocks every installed extension's human commands, on or not.
- **The same version everywhere.** Every checkout must load the version `config.json` names. CI installs exactly
  that: `fw ext packages` prints `github:ahmetatar/fw-<name>#v<version>` for each, and the CI workflow `fw init`
  writes installs them next to fw. A branch can pick a version, never other code. `fw ext add` on a newer install
  moves the project to it.
- **Fail closed.** A project that names an extension not installed here, in another version, one that does not load,
  or one without what it requires, is an error for every command, and the hook blocks every tool call until a human
  fixes it.
- **Held by the approval.** `fw approve` records the extensions in `lock.json`; one turned off afterwards makes the
  feature `lock-broken` (one added does not). `fw ext remove` is refused once `config.json` is locked.
- **Notes, not edits.** `fw notes <skill or agent>` prints what the project's extensions add to its instructions
  (`fw notes evaluator`: drive the screens, check the tokens); the skills and agents run it.

An extension's `extension.js` exports `api` and a function that takes fw's sdk (`src/sdk.js`: the only part of fw it
uses) and returns the extension (the API: `src/lib/extensions.js`). Its tests run against a checkout of fw next to
it (`FW_ROOT`).

## The loop

One run is one feature on its branch, `feature/<id>` (`featureBranch` in `config.json`). Other branches are not
affected. After `/feature-workflow:approve feature-03`, "build feature-03" is all it takes; use auto mode for
unattended runs.

- **Keeps going.** While `fw status <id>` exits 1, the Stop hook sends the agent back with what is left (and any
  uncommitted tracked changes) instead of letting it end its turn.
- **Lets it stop** when the feature is done or waits on a human (exit 2), when nothing changed since the last block
  (a stuck agent writes what it needs under "Blocked on" in `progress.md`), or after `maxIterations` blocks on one
  feature in one session (default 10).
- **Sessions.** Each session starts from `progress.md` and `git log`, and ends with an entry there and a commit;
  lessons for the whole project go into its `CLAUDE.md`. When the loop would let the agent stop but the session
  committed work and no commit touched `progress.md`, the Stop hook asks for the entry, once per commit (the
  SessionStart hook records where the session began). It also asks, once per commit, for earlier entries the session
  changed or deleted to be put back: `progress.md` is a summary that only grows, and git is the record.
- **End of the run.** Once the feature is done, it asks once per commit for HEAD to be pushed (git only; a
  repository without a remote is left alone). There the run ends: the agent opens the PR, and what happens to it is
  the team's process, unless an extension the project uses asks for more before the agent stops (its `stop` hook:
  the `pr` extension keeps it on the PR until CI passes).
- **Every run stays in history.** `fw verify` refuses while the last report is uncommitted, so every run's gates,
  test runs and verdicts stay in the history, failing ones included, and `fw check` lists every evaluator run in the
  branch for the reviewer. A history rewritten after `fw verify` drops the report's commit from the branch, and
  `fw check` then fails it until a new `fw verify` and evaluator run.
- **Off** with `"loop": false` in `config.json`, or `FW_LOOP=0 claude` for one interactive session.

## Phases

A feature's phase is 0 when it depends on nothing, else one more than the highest phase it depends on (`fw plan`
prints it). The features of one phase never depend on each other, so one session can build them one after the other,
each on its own branch, with the human there once before and once after:

1. "write the specs for phase 0": the spec skill for each feature, each spec and its tests committed on its branch.
2. `/feature-workflow:approve --phase 0`: the human reads them and approves every draft of the phase. It switches to
   each branch for it and back, so the working tree must be clean; one not approved does not stop the others.
3. "build phase 0": the agent runs `fw start --phase 0`, which opens a phase run and switches to the first feature
   of the phase it can move on. The Stop hook keeps it on that feature as for one feature (done, pushed, its PR),
   then sends it on to the next one it can move on (`fw status --phase 0` reads each feature on its own branch).
   While an extension waits on something that wakes the agent, such as `fw pr wait` on the PR's CI, the run does not
   move on: the agent ends its turn, and once the wait ends (green, fixed, or handed to the human) the run goes on.
4. The human reviews and merges the PRs and pulls the base; then phase 1. A feature's branch has only what the base
   has, so `fw new` and `fw start` do not create one while a feature it depends on is not done on the local base
   (exit 2, saying when the base is behind `origin`); `--ignore-deps` is the human's call.

The run ends, and the agent may stop, when no other feature of the phase is left that the agent can move on (each is
done or waits on a human), when nothing changed since the last move (no branch got a commit, the working tree is the
same), or after `maxIterations` moves. A feature the loop lets go unfinished (its own `maxIterations`, or no change)
is left for the human, and the run moves on. Nothing is lost: the work is committed and `progress.md` says where each
stopped; "build phase 0" again picks up from there. The run belongs to the session that stops first after
`fw start --phase`; `maxIterations` is counted per feature, so a session that builds a phase gets it for each.

## Parallel CI parts

`fw check --regression <types> --shard k/n` runs only the k-th of n even parts of the done features' AC tests, so n
jobs side by side run each test once. How to split is the project's: a stack whose e2e tests are slow (a simulator,
a browser) runs them in parts, one whose tests are fast keeps one job. In GitHub Actions, a matrix and a job joining
it, which is then the required check:

```yaml
jobs:
  fw-check:
    name: fw check (${{ matrix.part }})
    strategy:
      fail-fast: false
      matrix:
        include:
          - { part: checks, args: --rerun all --regression integration,unit }
          - { part: e2e 1/4, args: --regression e2e --shard 1/4 }
          - { part: e2e 2/4, args: --regression e2e --shard 2/4 }
          - { part: e2e 3/4, args: --regression e2e --shard 3/4 }
          - { part: e2e 4/4, args: --regression e2e --shard 4/4 }
    # runs-on and steps as in ci.fw.yml, ending in:
    #   fw check --base "origin/${{ github.base_ref }}" ${{ matrix.args }}
  fw-check-done:
    name: fw check
    needs: fw-check
    if: always()
    runs-on: ubuntu-latest
    steps:
      - run: test "${{ needs.fw-check.result }}" = success
```

## States in full

Nothing stores a feature's state; `fw` computes it from the files.

| State | Meaning | Exit of `fw status <id>` |
|---|---|---|
| `no-spec` | in the plan, no spec | 2 |
| `draft` | spec, not approved | 2 |
| `approved` | locked, not verified | 1 |
| `lock-broken` | a locked file changed | 1 |
| `stale` | report is for other code or an older approval, or does not record exactly the spec's ACs | 1 |
| `failing` | a gate, test or evaluator verdict failed (or a done feature's test, with `regression` set) | 1 |
| `unevaluated` | tests pass; the evaluator agent has not judged yet | 1 |
| `needs-human` | a manual AC or an evaluator question is open | 2 |
| `done` | every AC passed for this code and this approval | 0 |

Exit 1: the agent can move it on. Exit 2: only a human can.

## Human commands

The human's commands are the plugin's slash commands, typed in the Claude Code session; each runs its `fw` command
and the agent reports the result, then ends its turn (the loop does not start building).

| Slash command | Runs |
|---|---|
| `/feature-workflow:approve <id>` | `fw approve <id>` (`--phase <n>`: `fw approve --phase <n>`) |
| `/feature-workflow:reopen <id>` | `fw reopen <id>` |
| `/feature-workflow:signoff <id> <AC> --note "..."` | `fw signoff <id> <AC> --note "..."` |
| `/feature-workflow:overrule <id> <AC> --verdict <pass\|fail> --note "..."` | `fw overrule <id> <AC> ...` (`--retire --note "..."` takes the AC's overrules back) |
| `/fw-design:design-approve` | `fw design approve` (the design extension's plugin) |
| `/fw-design:design-reopen` | `fw design reopen` (the design extension's plugin) |

The agent cannot run them: they are marked `disable-model-invocation`, and the hook blocks a Bash command that runs
`fw approve` (and the rest) or names one of these commands, as in a `claude -p "/feature-workflow:approve <id>"`.
The same `fw` commands work in a terminal.

## CLI in full

`fw help` lists the commands; `fw <command> --help` explains one.

| Command | Does |
|---|---|
| `init` | create config, PLAN.md, REFERENCES.md and the CI job `.github/workflows/ci.fw.yml` |
| `plan` | check PLAN.md (ids, dependencies, cycles); print the build order, each feature's phase and state |
| `next` | features whose dependencies are done, and what each needs |
| `new <id>` | switch to `feature/<id>` (created from the base, as `start`), feature folder from the templates |
| `card <kind>` | the format of PLAN.md, spec.md, tasks.md, progress.md or an extension's document, with an example |
| `lint [<id>...]` | structure of PLAN.md, specs, tasks.md and progress.md, by line and column, and the extensions' spec rules |
| `approve <id>` | human: red check, then lock; `--phase <n>`: every draft of the phase, each on its branch |
| `reopen <id>` | human: unlock a spec to change it |
| `signoff <id> <AC>` | human: sign off a `needs-human` AC |
| `overrule <id> <AC>` | human: record an evaluator verdict found wrong, for later evaluators; `--retire` takes it back |
| `start <id> \| --phase <n>` | switch to `feature/<id>` (created from the base, not while a dependency is not done there: exit 2, `--ignore-deps` the human's) and print its state; `--phase`: open a phase run on its first feature the agent can move on |
| `gates [<id>]` | the gates; with an id, also the AC tests that passed in its last report (and the done dependencies', with `regression` set) |
| `verify <id>` | gates and AC tests (and the done dependencies', with `regression` set) on this commit; writes the report for the evaluator |
| `judge <id>` | evaluator agent only: record its verdicts (JSON on stdin) |
| `status [<id> \| --phase <n>]` | done or not, as an exit code; `--phase`: every feature of the phase, each read on its branch |
| `check [--base <ref> \| --without-base] [--rerun <types>] [--regression <types> [--shard <k>/<n>]]` | CI: specs, AC tests and gates match their approval; approvals and overrules signed; calibration.json only appended to; each feature the branch builds is done for its code; with `--rerun`, the gates and the reported AC tests pass here; with `--regression`, every done feature's AC tests pass here (`--shard k/n`: part k of n, for parallel jobs); fails when the base is missing or shares no history with HEAD (shallow clone), unless `--without-base`; lists the branch's approvals, overrules, evaluator runs, changed settings and the files CI, the gates and the evaluator rely on |
| `ext <list\|add\|remove\|packages> [<name>]` | the extensions installed here; turn one on or off in this project; what CI installs |
| `notes <skill or agent>` | what the project's extensions add to its instructions; for the evaluator, the human's overrules too |
| an extension's | with it on: `design <sub>` (`fw help` lists them) |
| `hook` | Claude Code PreToolUse, PostToolUse, SessionStart, UserPromptSubmit, SubagentStart and Stop hook |

## Development

`npm test` (Node's test runner; each CLI test builds a throwaway git repo). Tests play the evaluator by piping
`{"verdicts": [...]}` into `fw judge`.
`node test/example/build.mjs` runs the whole workflow on a small Node API and writes every fw output it printed to
[test/example/RUN.md](test/example/RUN.md), and the finished project to `test/example/orders-api/`.
`node test/bench/hook-latency.mjs [features] [extraFiles] [runs]` times `fw hook` for each Claude Code event on that
project grown to `features` features: every hook runs on every tool call, so none should grow with the plan.
The signed-approval tests need `ssh-keygen`, and are skipped without it.

```
bin/fw.js                 entry point (npm)
bin/fw                    entry point on the agent's PATH (plugin bin/)
src/cli.js                argument parsing, dispatch, help
src/commands/setup.js     fw init, new, start
src/commands/info.js      fw status, next, plan, card, lint
src/commands/approval.js  fw approve, reopen, signoff, overrule (human only)
src/commands/verify.js    fw gates, verify, judge, check
src/commands/ext.js       fw ext, notes
src/commands/hook.js      fw hook (Claude Code's hooks)
src/lib/core.js           exit codes and errors, console output, shell commands, templates
src/lib/project.js        config.json, the project and its feature paths, loading the plan and specs
src/lib/schemas.js        the documents' typed-markdown schemas, the AC rules
src/lib/docs.js           spec.md and PLAN.md: read, lint, build order
src/lib/approval.js       lock.json, signed human commits, the report, the evaluator's verdicts
src/lib/calibration.js    calibration.json: the overrules, what the evaluator is shown, fw check's append-only rule
src/lib/state.js          a feature's state, and the gates
src/lib/guard.js          the Bash guard, and the record of evaluators started the allowed way
src/lib/git.js            git, feature branches, blobs
src/lib/harness.js        Claude Code's settings and the plugin's files
src/lib/testroots.js      the approved test roots
src/lib/extensions.js     the extension API: finding, loading and checking the installed extensions
src/sdk.js                what fw gives an extension
templates/                PLAN.md, REFERENCES.md, feature/*, ci.fw.yml
skills/                   setup, plan, spec, implement, verify
skills/setup/stacks/      stack contracts: tools, layout, gates and REFERENCES per project type (CONTRACT.md: what each
                          settles; node-api, dotnet-api, python-api, rust-api)
test/fixtures/extensions/  test extensions (the real ones are their own repositories)
agents/                   spec-reviewer.md, evaluator.md
hooks/hooks.json
vendor/typed-markdown/    typed-markdown, bundled (its README says how to update it)
```
