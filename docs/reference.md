# Reference

Everything the [README](../README.md) leaves out: the files, the document format, fixes, extensions, the loop,
phases, CI, the states, the human commands and the CLI.
Why each check exists and what it cannot stop: [guarantees.md](guarantees.md).

## Files

```
.acproof/config.json   base branch, features dir, gates, testRoots, runTarget, watchPaths, regression,
                                retest, featureBranch, loop, maxIterations, commandTimeout, extensions
.acproof/allowed_signers  optional: the keys that may sign approvals and sign-offs (git's SSH format)
.acproof/calibration.json  the evaluator verdicts a human overruled; every later evaluator reads them
                                (written by acproof overrule; records are only added)
docs/features/
  PLAN.md                       intent and features (### `<id>` <title>, - **Depends:**, the scope)
  REFERENCES.md                 how to build and exercise the product; the evaluator reads it
  <id>/spec.md                  goal, scope, contracts, edge cases, assumptions, ### `AC-NN` criteria   (locked)
  <id>/progress.md              the agent's notes between sessions, one ## <date> <time> entry each: Did, State,
                                Next, Blocked on, Shortcuts; not locked; entries are only added
  <id>/lock.json                sha256 of spec.md and every AC test; one git object per test root;
                                the gates and the extensions                           (written by acproof approve)
  <id>/report.json, report.md   verdict per AC for one commit                (written by acproof verify and acproof judge;
                                committed after every run, so git keeps each one)
```

Every one of these documents is typed Markdown ([typed-markdown](https://github.com/ahmetatar/typed-markdown),
vendored in `vendor/`): `acproof card <plan|spec|progress>` prints its format (an extension adds its own kinds), and `acproof lint` reports each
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

`acproof check` lists every file a branch changes that a gate or a Run reads besides the test roots: the files at the
repository root, and the folders and files `watchPaths` in `config.json` lists, here or on the base (a Rust project
watches `.cargo` and `.config`). The stack contract says which.

A rule over many inputs or orders of events is a property AC: after Run it has **Inputs** (what its test generates, with
the limits) and **Examples** (two or three with their results); `acproof lint` asks for both or neither. See
[Property ACs and fuzzing](#property-acs-and-fuzzing).

`manual` ACs (real device, real payment) are never passed by the evaluator: a human checks them and
types `/acproof:signoff <id> <AC> --note "..."`.

## Correcting the evaluator

When a human finds an evaluator verdict wrong (it passed behaviour that does not work, say, found in the PR review),
they record it: `/acproof:overrule <id> <AC> --verdict fail --note "..."`. The note says what they saw and what the
evaluator should have checked. `acproof overrule` appends the evaluator's verdict and reason, the human's and the note
to `.acproof/calibration.json` and commits it; `acproof notes evaluator` gives every later evaluator the overrules as
examples of how to judge in this project. `--retire` stops showing an AC's overrules (a lesson that moved into the
plugin's `agents/evaluator.md`, or one that no longer holds); the records stay. Every overrule is shown, none dropped by
count: only the human decides what the evaluator stops learning from.

An overrule changes no verdict and no state. The code is fixed the usual way: changes asked for in the PR, then
`acproof verify` and the evaluator again; or, when the AC test passes while the behaviour is wrong, `acproof reopen`.
When the evaluator failed code that is right (`--verdict pass`), no code changes: `acproof verify` and the evaluator
again, which now reads the overrule.

## Fixes

A fix needs no spec. What decides its path is one question: does it change what an approved AC says or tests?

| The fix | Example | Path |
|---|---|---|
| changes no AC | a button 2px off, a typo, a crash no AC covers | a branch outside `feature/` (`fix/...`) and a PR, as in any project |
| keeps an AC test green while the behaviour is wrong | the evaluator passed it, the PR review or production found it broken | `acproof overrule`, then `acproof start <id>` and `acproof reopen <id>`: fix the test and the code on `feature/<id>`, approve again (`--allow-green` for the ACs that already pass) |
| changes what an AC asks for | its **Then** no longer holds | not a fix but a new requirement: `acproof start <id>` and `acproof reopen <id>`, change the spec, approve again (`--allow-green` for the ACs that already pass) |
| adds behaviour no AC asked for | an empty search shows nothing, and no AC said what it should show | a new feature in `PLAN.md` |

On a branch outside `feature/` there is no loop: no spec, no approval, no evaluator. What holds there still holds: the
hook keeps the agent from changing locked files, and `acproof check --regression` in CI runs the AC tests of every done
feature, so a fix that breaks one does not merge. A test the fix adds is the project's own, not locked.

## Extensions

An extension adds what only some projects need, on top of the core and without changing it: its own `acproof` commands,
gates, locked files, checks and document kinds, and notes for the skills and agents. A library uses none.

| Extension | Adds | Plugin |
|---|---|---|
| `ui` | the product has screens: the evaluator starts the app and drives them (simulator, browser) as `REFERENCES.md`'s Start, Drive and Stop say; the ui skill and the UI stack contracts (iOS) | [`acproof-ui`](https://github.com/ahmetatar/acproof-ui) |
| `design` | a design system the human locks, code generated from its tokens, raw values refused (needs `ui`) | [`acproof-design`](https://github.com/ahmetatar/acproof-design) |
| `pr` | after the push, the agent waits for CI on its PR (`acproof pr wait`), fixes what fails and pushes again, at most `fixes` times, then hands the PR to the human; never merges, and CI runs no agent | [`acproof-pr`](https://github.com/ahmetatar/acproof-pr) |

- **Installed apart from acproof, mounted per project.** Each extension is a repository `acproof-<name>` that is both a
  Claude Code plugin (`acproof-<name>`) and an npm package (`@acproof/<name>`). `/plugin install acproof-<name>@acproof`
  installs it: its code, skills and human slash commands (`/acproof-design:design-approve`). `acproof ext add <name>`
  then mounts it in the project: it writes it into `"extensions"` in `config.json` with the version installed
  (`{ "design": { "version": "1.0.0" } }`).
- **Only where it is installed.** acproof loads an extension's code from Claude Code's installed plugins
  (`installed_plugins.json`), or from its npm package next to acproof's own; never from the project, since the hook runs
  it and the agent writes the project. The hook keeps the agent from changing those folders and
  `installed_plugins.json`, and blocks every installed extension's human commands, on or not.
- **The same version everywhere.** Every checkout must load the version `config.json` names. CI installs exactly that:
  `acproof ext packages` prints `@acproof/<name>@<version>` for each, and the CI workflow `acproof init` writes installs
  them next to acproof. A branch can pick a version, never other code. `acproof ext add` on a newer install moves the
  project to it.
- **Fail closed.** A project that names an extension not installed here, in another version, one that does not load,
  or one without what it requires, is an error for every command, and the hook blocks every tool call until a human
  fixes it.
- **Held by the approval.** `acproof approve` records the extensions in `lock.json`; one turned off afterwards makes the
  feature `lock-broken` (one added does not). `acproof ext remove` is refused once `config.json` is locked.
- **Notes, not edits.** `acproof notes <skill or agent>` prints what the project's extensions add to its instructions
  (`acproof notes evaluator`: drive the screens, check the tokens); the skills and agents run it.

An extension's `extension.js` exports `api` and a function that takes acproof's sdk (`src/sdk.js`: the only part of
acproof it uses) and returns the extension (the API: `src/lib/extensions.js`). Its tests run against a checkout of
acproof next to it (`ACPROOF_ROOT`).

## The loop

One run is one feature on its branch, `feature/<id>` (`featureBranch` in `config.json`). Other branches are not
affected. After `/acproof:approve feature-03`, `/acproof:build feature-03` is all it takes; use auto mode for
unattended runs.

- **Starts when you ask for the build.** `/acproof:build <id>` runs `acproof start --build <id>` itself, which opens the
  build for the session before the agent does anything. After "build feature-03" in words, the agent has to run it. A branch opened with plain `acproof start <id>`, or a session that did not open the build, is left alone:
  in a new session, "continue feature-03" opens it again. A new approval closes it, unless it
  has `--build`: `/acproof:approve <id> --build` approves and opens the build in one command.
- **Keeps going.** While `acproof status <id>` exits 1, the Stop hook sends the agent back with what is left (and any
  uncommitted tracked changes) instead of letting it end its turn.
- **Waits with it.** While a subagent it started (the evaluator) or `acproof verify` or `gates` runs in the background,
  the hook asks nothing: Claude Code wakes the agent when that ends, and the hook looks again then.
- **Lets it stop** when the feature is done or waits on a human (exit 2), when nothing changed since the last block
  (a stuck agent writes what it needs under "Blocked on" in `progress.md`), or after `maxIterations` blocks on one
  feature in one session (default 10).
- **Sessions.** Each session starts from `progress.md` and `git log`, and ends with an entry there and a commit;
  lessons for the whole project go into its `CLAUDE.md`. When the loop would let the agent stop but the session
  committed work and no commit touched `progress.md`, the Stop hook asks for the entry, once per commit (the
  SessionStart hook records where the session began). `progress.md` is a summary;
  git is the record.
- **End of the run.** Once the feature is done, it asks once per commit for HEAD to be pushed (git only; a
  repository without a remote is left alone). There the run ends: the agent opens the PR, and what happens to it is
  the team's process, unless an extension the project uses asks for more before the agent stops (its `stop` hook:
  the `pr` extension keeps it on the PR until CI passes).
- **Every run stays in history.** `acproof verify` refuses while the last report is uncommitted, so every run's gates,
  test runs and verdicts stay in the history, failing ones included, and `acproof check` lists every evaluator run in
  the branch for the reviewer. A history rewritten after `acproof verify` drops the report's commit from the branch, and
  `acproof check` then fails it until a new `acproof verify` and evaluator run.
- **Off** with `"loop": false` in `config.json`, or `ACPROOF_LOOP=0 claude` for one interactive session.

## Phases

A feature's phase is 0 when it depends on nothing, else one more than the highest phase it depends on (`acproof plan`
prints it). The features of one phase never depend on each other, so one session can build them one after the other,
each on its own branch and pull request, with the human there once before and once after:

1. "write the specs for phase 0": the spec skill for each feature, every spec and its tests on the local base,
   side by side.
2. `/acproof:approve --phase 0`: the human reads them and approves every draft of the phase, each committed on
   the local base; one not approved does not stop the others. A draft on another branch (a feature reopened on its own)
   is approved there, which needs a clean working tree. With `--build` it goes on to step 3 by itself, unless a draft
   was not approved.
3. `/acproof:build --phase 0` (or "build phase 0") runs `acproof start --phase 0`, which opens a phase run and switches to the first feature
   of the phase it can move on, on a branch created from the base with every approved spec. The Stop hook keeps it on that feature as for one feature (done, pushed, its PR), then
   sends it on to the next one it can move on (`acproof status --phase 0` reads each feature on its own branch). While
   an extension waits on something that wakes the agent, such as `acproof pr wait` on the PR's CI, the run does not move
   on: the agent ends its turn, and once the wait ends (green, fixed, or handed to the human) the run goes on. Before
   each move, and before the run ends, an extension can ask for what a done feature still owes on its own branch.
4. The human reviews and merges the PRs with merge commits (a squash or rebase merge loses the approved tests:
   [guarantees.md](guarantees.md)); then phase 1. Nobody pulls: `acproof new`, `acproof start` and `acproof next` fetch the
   base and bring the local one up to it, with a merge when it has approvals the remote lacks (never on a conflict). A
   feature's branch has only what the base has, so `acproof new` writes no spec and `acproof start` creates no branch
   while a feature it depends on is not done on the local base (exit 2, saying when the base could not be updated from `origin`); `--ignore-deps` is the human's call.

The local base is never pushed: it stays ahead of `origin` with the approvals until the first pull request of the phase,
which carries them all, merges. `acproof check` lists the specs a pull request only brings along, and fails one from
`feature/<id>` unless `<id>` is done. In a CI other than GitHub Actions that checks out a commit, give it the branch:
`--head <branch>`.

`acproof start` and `acproof new` do not switch branches while specs or tests are uncommitted, and `acproof approve` and
`acproof reopen` refuse on another feature's branch a spec the base does not have, and on any other branch a feature
whose own branch has work: a spec is never committed on the wrong branch.

When it ends with every feature of the phase done and nothing uncommitted, the Stop hook checks the base out again (a
feature that waits on a human keeps its branch checked out: a sign-off works there). Two pull requests that pass alone can
break the base together, so have the base branch require pull requests to be up to date before merging; the `pr`
extension's `acproof pr watch` then updates the open ones after each merge.

The run ends, and the agent may stop, when no other feature of the phase is left that the agent can move on (each is
done or waits on a human), when nothing changed since the last move (no branch got a commit, the working tree is the
same), or after `maxIterations` moves. A feature the loop lets go unfinished (its own `maxIterations`, or no change)
is left for the human, and the run moves on. Nothing is lost: the work is committed and `progress.md` says where each
stopped; "build phase 0" again picks up from there. The run belongs to the session that stops first after
`acproof start --phase`; `maxIterations` is counted per feature, so a session that builds a phase gets it for each.

## Parallel CI parts

`acproof check --regression <types> --shard k/n` runs only the k-th of n even parts of the done features' AC tests, so n
jobs side by side run each test once. How to split is the project's: a stack whose e2e tests are slow (a simulator,
a browser) runs them in parts, one whose tests are fast keeps one job. In GitHub Actions, a matrix and a job joining
it, which is then the required check:

```yaml
jobs:
  acproof-check:
    name: acproof check (${{ matrix.part }})
    strategy:
      fail-fast: false
      matrix:
        include:
          - { part: checks, args: --rerun all --regression integration,unit }
          - { part: e2e 1/4, args: --regression e2e --shard 1/4 }
          - { part: e2e 2/4, args: --regression e2e --shard 2/4 }
          - { part: e2e 3/4, args: --regression e2e --shard 3/4 }
          - { part: e2e 4/4, args: --regression e2e --shard 4/4 }
    # runs-on and steps as in ci.acproof.yml, ending in:
    #   acproof check --base "origin/${{ github.base_ref }}" ${{ matrix.args }}
  acproof-check-done:
    name: acproof check
    needs: acproof-check
    if: always()
    runs-on: ubuntu-latest
    steps:
      - run: test "${{ needs.acproof-check.result }}" = success
```

## Property ACs and fuzzing

A property AC's test generates its inputs from a fixed seed (100 of them in the stack contracts), so `acproof approve`,
`acproof verify` and the pull request's check try the same ones every time: none fails for an input another run did not
try. Looking further is a separate run:

```
acproof check --regression all --fuzz 2000
```

It runs the done features' AC tests, each property with 2000 inputs from a new seed (`ACPROOF_FUZZ_RUNS` and
`ACPROOF_FUZZ_SEED`, which the stack contract's helper reads; acproof removes them from every other run), and prints the
seed and the smallest failing input of what fails. `--seed <n>` runs the same inputs again. Each test still ends after
`commandTimeout`. The CI job `acproof init` writes runs it every night on the default branch, not on pull requests: it
can fail on a defect the pull request did not bring. A project set up earlier takes the `schedule` trigger and the step
from `templates/ci.acproof.yml`; the human adds them, since the hook keeps the agent out of the workflows.

What it finds is a defect in a done feature: [Fixes](#fixes) says its path. When the code is wrong and the AC right, the
smallest failing input becomes a test of the project's own on the fix's branch.

## States

Nothing stores a feature's state; `acproof` computes it from the files.

| State | Meaning | Exit of `acproof status <id>` |
|---|---|---|
| `no-spec` | in the plan, no spec | 2 |
| `draft` | spec, not approved | 2 |
| `approved` | locked, not verified | 1 |
| `lock-broken` | a locked file changed | 1 |
| `stale` | report is for other code or an older approval, or does not record exactly the spec's ACs | 1 |
| `failing` | a gate, test or evaluator verdict failed (or a done feature's test, with `regression` set) | 1 |
| `unevaluated` | tests pass; the evaluator agent has not judged yet | 1 |
| `needs-human` | a manual AC, an evaluator question or a weak locked test is open | 2 |
| `done` | every AC passed for this code and this approval | 0 |

Exit 1: the agent can move it on. Exit 2: only a human can.

## Human commands

The human's commands are the plugin's slash commands, typed in the Claude Code session; each runs its `acproof` command
and the agent reports the result, then ends its turn (the loop does not start building). After `/acproof:build`, or
`/acproof:approve` with `--build`, it builds instead; `/acproof:build` is not human only, since the agent may run `acproof start --build` when you ask for a build in words.

| Slash command | Runs |
|---|---|
| `/acproof:approve <id>` | `acproof approve <id>` (`--phase <n>`: `acproof approve --phase <n>`); with `--build`, then opens the build as `/acproof:build` does, and the agent builds |
| `/acproof:build <id>` | `acproof start --build <id>` (`--phase <n>`: the phase), then the agent builds |
| `/acproof:reopen <id>` | `acproof reopen <id>` |
| `/acproof:signoff <id> <AC> --note "..."` | `acproof signoff <id> <AC> --note "..."` |
| `/acproof:overrule <id> <AC> --verdict <pass\|fail> --note "..."` | `acproof overrule <id> <AC> ...` (`--retire --note "..."` takes the AC's overrules back) |
| `/acproof-design:design-approve` | `acproof design approve` (the design extension's plugin) |
| `/acproof-design:design-reopen` | `acproof design reopen` (the design extension's plugin) |

The agent cannot run them: they are marked `disable-model-invocation`, and the hook blocks a Bash command that runs
`acproof approve` (and the rest) or names one of these commands, as in a `claude -p "/acproof:approve <id>"`.
The same `acproof` commands work in a terminal.

## CLI

`acproof help` lists the commands; `acproof <command> --help` explains one.

| Command | Does |
|---|---|
| `init` | create config, PLAN.md, REFERENCES.md and the CI job `.github/workflows/ci.acproof.yml` |
| `plan` | check PLAN.md (ids, dependencies, cycles); print the build order, each feature's phase, and its state on its own branch (on the base until it is built, and once merged) |
| `next` | features whose dependencies are done on the base, and what each needs; the done ones not merged yet |
| `new <id>` | switch to `feature/<id>` (created from the base, as `start`), feature folder from the templates |
| `card <kind>` | the format of PLAN.md, spec.md, progress.md or an extension's document, with an example |
| `lint [<id>...]` | structure of PLAN.md, specs and progress.md, by line and column, and the extensions' spec rules |
| `approve <id>` | human: red check, then lock; `--phase <n>`: every draft of the phase, on the base; `--build`: then open the build |
| `reopen <id>` | human: unlock a spec to change it |
| `signoff <id> <AC>` | human: sign off a `needs-human` AC |
| `overrule <id> <AC>` | human: record an evaluator verdict found wrong, for later evaluators; `--retire` takes it back |
| `start <id> \| --phase <n>` | switch to `feature/<id>` (created from the base, not while a dependency is not done there: exit 2, `--ignore-deps` the human's) and print its state; `--build`: open its build, so the Stop hook keeps the agent on it; `--phase`: open a phase run on its first feature the agent can move on |
| `gates [<id>]` | the gates; with an id, also the AC tests that passed in its last report (and the done dependencies', with `regression` set) |
| `verify <id>` | gates and AC tests (after a run in which an AC failed, only the failed ACs' tests, and those of the types in `retest`) (and the done dependencies', with `regression` set) on this commit; writes the report for the evaluator |
| `judge <id>` | evaluator agent only: record its verdicts (JSON on stdin) |
| `status [<id> \| --phase <n>]` | done or not, as an exit code; `--phase`: every feature of the phase, each read on its branch |
| `check [--base <ref> \| --without-base] [--head <branch>] [--rerun <types>] [--regression <types> [--shard <k>/<n>] [--fuzz <runs> [--seed <n>]]]` | CI: specs, AC tests and gates match their approval; approvals and overrules signed; calibration.json only appended to; each feature the branch builds is done for its code; with `--rerun`, the gates and the reported AC tests pass here; with `--regression`, every done feature's AC tests pass here (`--shard k/n`: part k of n, for parallel jobs; `--fuzz`: with that many new inputs per property AC); fails when the base is missing or shares no history with HEAD (shallow clone), unless `--without-base`; lists the branch's approvals, overrules, evaluator runs, changed settings and the files CI, the gates and the evaluator rely on |
| `ext <list\|add\|remove\|packages> [<name>]` | the extensions installed here; turn one on or off in this project; what CI installs |
| `notes <skill or agent>` | what the project's extensions add to its instructions; for the evaluator, the human's overrules too |
| an extension's | with it on: `design <sub>` (`acproof help` lists them) |
| `hook` | Claude Code PreToolUse, PostToolUse, SessionStart, UserPromptSubmit, SubagentStart and Stop hook |
