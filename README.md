# feature-workflow

Plan features, define their done criteria as executable acceptance tests **before** any code,
build them with an agent, and let an **independent evaluator** decide when they are done.
The agent that builds a feature never grades it.

Code does what code can check (order, locks, test runs, exit codes): the `fw` CLI.
Judgement goes to the LLM: writing specs, building, and the evaluator's verdict.
The same commands work by hand or in a normal session.

## Install

Claude Code plugin (skills, hooks, spec reviewer and evaluator agents):

```
/plugin marketplace add <path or git URL of this folder>
/plugin install feature-workflow@feature-workflow
```

The core fits any product, a library included. What only some projects need comes as an [extension](#extensions),
a plugin of the same marketplace: `/plugin install fw-ui@feature-workflow`, then `fw ext add ui` in the project.

CLI (Node 20+, no dependencies): inside Claude Code the plugin's `bin/` is on the Bash tool's PATH, so the agent runs `fw` with no install,
and the human's commands are slash commands (see [Human commands](#human-commands)).
CI, and your own terminal if you want `fw` there: `npm install -g github:ahmetatar/feature-workflow`.
Then in a project: `fw init`, or ask Claude to "set up the feature workflow". `fw init` also writes
`.github/workflows/ci.fw.yml`, a GitHub Actions job that runs `fw check --rerun all --regression all` (an existing
file is left alone): fill in what your gates and tests need, and make it a required check, or move its steps into
your own CI (`fw check` is a command: any CI runs it). When the done features' tests outgrow one job, split them:
[Parallel CI parts](#parallel-ci-parts).

## Flow

| Step | Who | Command | Result |
|---|---|---|---|
| Extensions | agent + human | `fw ext add <name>` | what the product needs on top of the core (screens, a design system), set up before any feature |
| Plan | agent + human | `fw plan`, `fw next` | `PLAN.md`: features, `Depends`, build order |
| Spec | agent + human | `fw new <id>`, `fw lint <id>` | on `feature/<id>`: `spec.md` with ACs, and each AC's test written before the code |
| Review | spec-reviewer agent | — | vague, untestable or missing criteria found before approval |
| Approve | **human** | `/feature-workflow:approve <id>` | every AC test must fail first and every gate pass with them in place; spec and tests locked in `lock.json`, committed (signed, with `allowed_signers`) |
| Build | agent, in a loop | `fw start <id>`, `fw gates <id>` | on `feature/<id>`: code until the locked tests pass; the Stop hook keeps it going |
| Verify | `fw`, then the evaluator agent | `fw verify <id>`, `fw judge <id>` | gates and AC tests on this commit (with `regression` set, the fast tests of the done features it depends on too); then a separate agent checks each AC, drives the app and records its verdicts |
| Done | — | `fw status <id>` | exit 0 only when every AC passed for exactly this code |
| Merge | **human** | — | reviews the feature's PR and merges it |

One run builds one feature on its own branch, `feature/<id>`, and ends with one PR (spec, tests, `lock.json`,
code and report): the human is there at the start (approve the spec) and at the end (review the PR), not in between.
After approval, `lock.json` makes any change to the done criteria visible: `fw status` and `fw verify` refuse it,
and `fw check` fails it in CI. `fw check` also lists every `lock.json` change in the branch, marking those after
(or together with) code, for the reviewer: a re-approval mid-build is allowed, but it is never hidden.

## Files

```
.feature-workflow/config.json   base branch, features dir, gates, testRoots, regression, featureBranch, loop, maxIterations,
                                commandTimeout, extensions
.feature-workflow/allowed_signers  optional: the keys that may sign approvals and sign-offs (git's SSH format)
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

Type is `e2e`, `integration`, `unit` or `manual`; every AC but a manual one names its tests, and its Run includes
each of them.

`manual` ACs (real device, real payment) are never passed by the evaluator: a human checks them and
types `/feature-workflow:signoff <id> <AC> --note "..."`.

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

## State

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

## The loop

One run is one feature on its branch, `feature/<id>` (`featureBranch` in `config.json`). On that branch the
Stop hook keeps the agent working: while `fw status <id>` exits 1, it sends the agent back with what is left
(and any uncommitted tracked changes) instead of letting it end its turn. It lets the agent stop when the feature
is done or waits on a human (exit 2), when nothing changed since the last block (a stuck agent writes what it
needs under "Blocked on" in `progress.md`), or after `maxIterations` blocks in one session (default 10).
Other branches are not affected. Each session starts from `progress.md` and `git log`, and ends with an entry
there and a commit; lessons for the whole project go into its `CLAUDE.md`. When the loop would let the agent stop
but the session committed work and no commit touched `progress.md`, the Stop hook asks for the entry, once per
commit (the SessionStart hook records where the session began). It also asks, once per commit, for earlier entries
the session changed or deleted to be put back: `progress.md` is a summary that only grows, and git is the record.
Once the feature is done, it asks once per commit for HEAD to be pushed (git only; a repository without a remote
is left alone). There the run ends: the agent opens the PR, and what happens to it is the team's process, unless
an extension the project uses asks for more before the agent stops (its `stop` hook: the `pr` extension keeps it on
the PR until CI passes).
`fw verify` refuses while the last report is uncommitted, so every run's gates, test runs and verdicts stay in the
history, failing ones included, and `fw check` lists every evaluator run in the branch for the reviewer. A history
rewritten after `fw verify` drops the report's commit from the branch, and `fw check` then fails it until a new
`fw verify` and evaluator run.
Off with `"loop": false` in `config.json`, or `FW_LOOP=0 claude` for one interactive session.
After `/feature-workflow:approve feature-03`, "build feature-03" is all it takes; use auto mode for unattended runs.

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

## Human commands

The human's commands are the plugin's slash commands, typed in the Claude Code session; each runs its `fw` command
and the agent reports the result, then ends its turn (the loop does not start building).

| Slash command | Runs |
|---|---|
| `/feature-workflow:approve <id>` | `fw approve <id>` |
| `/feature-workflow:reopen <id>` | `fw reopen <id>` |
| `/feature-workflow:signoff <id> <AC> --note "..."` | `fw signoff <id> <AC> --note "..."` |
| `/fw-design:design-approve` | `fw design approve` (the design extension's plugin) |
| `/fw-design:design-reopen` | `fw design reopen` (the design extension's plugin) |

The agent cannot run them: they are marked `disable-model-invocation`, and the hook blocks a Bash command that runs
`fw approve` (and the rest) or names one of these commands, as in a `claude -p "/feature-workflow:approve <id>"`.
The same `fw` commands work in a terminal.

## CLI

`fw help` lists the commands; `fw <command> --help` explains one.

| Command | Does |
|---|---|
| `init` | create config, PLAN.md, REFERENCES.md and the CI job `.github/workflows/ci.fw.yml` |
| `plan` | check PLAN.md (ids, dependencies, cycles); print the build order and states |
| `next` | features whose dependencies are done, and what each needs |
| `new <id>` | switch to `feature/<id>` (created from the base), feature folder from the templates |
| `card <kind>` | the format of PLAN.md, spec.md, tasks.md, progress.md or an extension's document, with an example |
| `lint [<id>...]` | structure of PLAN.md, specs, tasks.md and progress.md, by line and column, and the extensions' spec rules |
| `approve <id>` | human: red check, then lock |
| `reopen <id>` | human: unlock a spec to change it |
| `signoff <id> <AC>` | human: sign off a `needs-human` AC |
| `start <id>` | switch to `feature/<id>` (created from the base) and print its state |
| `gates [<id>]` | the gates; with an id, also the AC tests that passed in its last report (and the done dependencies', with `regression` set) |
| `verify <id>` | gates and AC tests (and the done dependencies', with `regression` set) on this commit; writes the report for the evaluator |
| `judge <id>` | evaluator agent only: record its verdicts (JSON on stdin) |
| `status [<id>]` | done or not, as an exit code |
| `check [--base <ref> \| --without-base] [--rerun <types>] [--regression <types> [--shard <k>/<n>]]` | CI: specs, AC tests and gates match their approval; approvals signed; each feature the branch builds is done for its code; with `--rerun`, the gates and the reported AC tests pass here; with `--regression`, every done feature's AC tests pass here (`--shard k/n`: part k of n, for parallel jobs); fails when the base is missing or shares no history with HEAD (shallow clone), unless `--without-base`; lists the branch's approvals, evaluator runs, changed settings and the files CI, the gates and the evaluator rely on |
| `ext <list\|add\|remove\|packages> [<name>]` | the extensions installed here; turn one on or off in this project; what CI installs |
| `notes <skill or agent>` | what the project's extensions add to its instructions |
| an extension's | with it on: `design <sub>` (`fw help` lists them) |
| `hook` | Claude Code PreToolUse, PostToolUse, SessionStart, UserPromptSubmit, SubagentStart and Stop hook |

## How the agent is kept honest

- **Tests before code.** AC tests are written with the spec and must fail at approval, so they can fail. They must
  fail an assertion, not fail to run: exit 126, 127 (a command not executable or not found) or 128+ (killed by a
  signal) is refused, and so is a test that runs longer than `commandTimeout`.
- **Gates never run AC tests.** The gates run on every feature's verification, and an approved feature's AC tests
  fail until it is built, so a gate that ran them would fail every other feature. `fw approve` runs the gates with
  the new AC tests in place and refuses when one fails. fw runs AC tests itself: `fw verify` the feature's, and
  `regression` (or `fw check --regression` in CI) the done features'.
- **Nothing hangs.** Every gate and AC test is stopped after `commandTimeout` seconds (default 600; 0: no limit) and
  counts as failed (exit 124, "test timed out" in the report), so a hanging test cannot hold up an unattended run.
- **Locked criteria.** `lock.json` holds the hashes of the spec and the AC tests; `fw status <id>` and `fw verify`
  refuse a changed one, and `fw check` fails it in CI.
- **Locked gates and settings.** `lock.json` also records the gates: one removed or changed after approval makes the
  feature `lock-broken` (a gate added later does not). Once any feature is approved the hook blocks edits to
  `config.json`, and `fw check` lists every setting that differs from the base (gates, `loop`, `maxIterations` …).
- **Approved test code.** `testRoots` in `config.json` names the folders (or files) that hold the tests and what they
  rely on: helpers, fixtures, runner config. Roots must not overlap. `fw approve` records each root as one git object
  (a tree for a folder) and commits the roots, the spec and `lock.json`, so the commit holds exactly what was approved;
  it refuses AC tests that write into a root. `fw verify` and `fw gates <id>` put the approved objects in place of the
  working tree's roots, run the AC tests, and put the working tree back (uncommitted work included), so weakening
  a tracked helper after approval changes no verdict. Nothing else is locked: the agent and later features change
  helpers freely. One run at a time: while `fw verify`, `fw gates`, `fw approve` or `fw check --rerun`/`--regression`
  runs (say, in the background), another of them stops and says which is running. A root changed while the approved
  ones are in place is not overwritten: the run does not count and needs a human, as after a run that was killed.
- **Interrupted runs.** A run stopped mid-test (Ctrl-C, a timeout) leaves a marker in `.git`: the next `fw verify`
  or `fw gates` puts the roots back, unless they changed since, in which case it stops (exit 2) and prints how to
  recover the pre-run roots. Until then the Stop hook tells the agent to run `fw gates`.
- **No self-grading.** A separate agent, `agents/evaluator.md` (fresh context, no edit tools), judges each AC and
  records its verdicts with `fw judge`. Its instructions carry worked examples of a fail, a pass and a needs-human. It fails tests that mock the behaviour or assert less than the AC, tries
  inputs other than the test's, and reads the Shortcuts the builder must list in `progress.md`. `fw judge`
  refuses a working tree that changed since `fw verify`, or a verdict for an AC the spec does not have.
- **A real evaluator, with its own instructions.** Only the plugin's agent judges: Claude Code names it
  `feature-workflow:evaluator`, a name a project agent cannot take. The hook lets the builder start it only with the
  prompt `Evaluate <id>` (no other words, model or option), records it when it starts (SubagentStart), lets only an
  evaluator started that way run `fw judge`, and blocks `SendMessage` to it.
- **The evaluator's model.** By default the evaluator runs on the builder's model, which tends to favour its own
  work. To judge with another model, the human sets `CLAUDE_CODE_SUBAGENT_MODEL` (for example `opus` when the
  builder runs on Sonnet) in the shell or under `env` in the project's `.claude/settings.json`. The agent cannot
  change that `env`, the evaluator's definition sets no `model:` and the hook refuses a model in the spawn call, so
  the variable decides. It also applies to the project's other subagents that set no model, but not to the
  built-in Explore and Plan.
- **The hook** blocks edits to locked files (the files an extension locks too), `config.json` and the CI workflows
  (`.github/workflows/`) after an approval, lock and report files, `.feature-workflow/allowed_signers`, and the
  human-only commands.
- **The hooks stay on.** Claude Code's settings (the project's `.claude/settings.json` and `settings.local.json`,
  the user's `settings.json`) can turn hooks off (`disableAllHooks`, `hooks`, `enabledPlugins`, `env`), and a change
  applies to the running session. The agent may change only their `"permissions"` (Claude Code writes those when the
  human allows a command): the hook refuses any other edit and puts back any other change a Bash command makes. It
  does the same for the plugin's own files, the installed extensions' and Claude Code's `installed_plugins.json` (in
  a git checkout it only reports them). `fw check` lists
  every commit that changes the project's settings.
- **Only fw writes them.** A Bash command is not read for what it might write. Before it runs, the hook records
  those files (as git objects); after it, any that changed to content nothing vouches for is put back, and a commit
  the command made with such content is reported. Content is vouched for when fw wrote it (fw keeps a ledger in
  `.git/fw-written.json`), when it matches its `lock.json` hash, when it is in the file's history on a ref that
  existed before the command (`git switch`, `git checkout --`, a rebase), or when it is what HEAD has. Content put
  back is flagged in the ledger, and nothing vouches for it after that, not HEAD or the history: checking a commit's
  forged verdicts out of HEAD is put back too, and while HEAD holds flagged content the feature is `lock-broken`
  (`fw status`, `fw verify`, `fw judge` and the Stop hook) until that commit is dropped or the file is committed as
  fw wrote it.
- **Earlier features stay done, checked in CI.** `fw check --regression <types>` runs the AC tests of every done
  feature, each with its own test roots as approved: a branch that breaks an earlier feature fails the check, so a
  required check keeps it out of the base branch, and the fix lands on the same branch. A change an earlier AC no
  longer allows is a human's decision: they reopen that feature and approve it again (`--allow-green` for its ACs
  that still pass). Every feature with a `lock.json` is checked, its `spec.md` there or not, and `fw check` lists
  each feature approved on the base that the branch un-approves or removes, whose tests then no longer run.
- **And locally, what the feature builds on.** `"regression"` in `config.json` (default `[]`) lists the AC types
  `fw verify <id>` and `fw gates <id>` run of each done feature `<id>` depends
  on in `PLAN.md`, directly or not, the same way; the report records them, and one that fails makes the feature
  `failing`, so the Stop hook keeps the agent on it. A dependency whose locked files changed fails it too. A local
  verification so costs the same with five features or five hundred: every other done feature is CI's. Which types
  are cheap enough here is the stack's: a CLI's e2e test runs in milliseconds, an iOS one boots a simulator.
- **Done for the code in the PR.** `fw check` fails a branch that builds a feature (its folder changed in the
  branch) unless that feature is done: every AC passed or signed off, the report's commit is in the branch, and no
  file the branch changed differs from that commit (notes aside). So a feature merges only with the evaluator's
  verdicts for its code, and `fw check` lists every evaluator run committed in the branch, failing ones included,
  so a feature judged again until it passed shows it. A verdict only `fw judge` gives (`pass`, `needs-human`) in a
  report with no evaluator run makes the feature `stale`, and `fw check` fails a commit that changes the verdicts
  without a new evaluator run, or a new `fw verify` that already carries them.
- **Re-run in CI.** `fw check --rerun <types>` runs the gates, always, and the AC tests of every report changed in the
  branch that the report does not mark failed, with the approved test roots, and the earlier features' AC tests
  the report says passed: a report that claims what the code does not do fails the check. It cannot re-run the
  evaluator's judgement.
- **What CI and the evaluator rely on is shown.** `fw check` lists every file the branch changed that the CI job, the
  gates, the AC tests' Run commands or the evaluator read: `.github/workflows/`, files at the repository root
  (`package.json` and other manifests, runner config, `CLAUDE.md`), an `.xcodeproj`, and `REFERENCES.md`. A gate is
  locked as a command (`npm test`), not what the command runs: a changed `"test"` script is in this list. The
  evaluator treats `progress.md`, `tasks.md`, `CLAUDE.md` and a `REFERENCES.md` the branch changed as the builder's
  claims, never as instructions.
- **Signed approvals (optional, for a team with a security key or Touch ID).** `fw approve`, `fw signoff`,
  `fw reopen` and the extensions' human commands commit what they change. With `.feature-workflow/allowed_signers`
  (git's SSH format) they sign the commit, and `fw check` fails a commit in the branch that changes a `lock.json` or
  adds a sign-off (or keeps one for other code) unless a key in the base branch's `allowed_signers` signed it. To turn
  it on, the human adds that file to the base branch and sets `git config gpg.format ssh` and `user.signingkey`.
  The key must ask the human every time: a key the agent can use without them (a passphrase-less key, or one loaded
  in `ssh-agent`) signs for the agent too. Without it nothing else changes.
- **Notes are not code.** `progress.md` and `tasks.md` may change after `fw verify` without making the report stale.
- **The loop** (Stop hook) sends the agent back while `fw status` exits 1; it lets an agent that is stuck (nothing
  changed since the last block) or at `maxIterations` stop, so stopping early is possible, being done early is not:
  `fw check` fails the PR of a feature that is not done.

Known limits: the hooks are a brake, not a wall. They run as the same user as the agent, so their records in
`.git` (`fw-written.json`, `fw-evaluators.json`), the snapshot each Bash call is compared with (under `$TMPDIR/fw-bash`)
and the remote branches (whose commits a `git pull` brings in as the remote's) can be written by a determined command;
they read `fw` commands as
text, so a human-only command run another way gets past them (also a project skill the agent writes with a `` !`…` ``
line, which Claude Code runs without a Bash tool call); and a background command is checked when it starts.
What holds regardless runs in CI: `fw check` fails a changed locked file, a removed gate, a missing approved test
root, an unsigned approval or sign-off (with `allowed_signers`), a feature built in the branch that is not done for
its code, verdicts no evaluator run recorded and, with `--rerun`, a report whose tests fail on the code. It cannot
prove the evaluator wrote the verdicts: a report forged past the hooks with a new evaluator run in it reads like a real
one, so the human reviewing the PR confirms the verdicts match what the app does, with the evaluator runs `fw check`
lists (a forged one among them).
The CI job runs from the PR's own workflow file: the hook keeps the agent from changing it and `fw check` lists a
change, but a workflow that no longer runs `fw check` reports nothing. Protect `.github/workflows/` on the base
branch (a CODEOWNERS entry with required review, or a ruleset that requires the workflow).
Without `allowed_signers`, nothing proves who ran `fw approve` or `fw signoff`: `approvedBy` is the git user name.
Test code outside `testRoots` runs as the working tree has it, and so do files the roots' `.gitignore` excludes
(a git object holds only tracked content): the stack's layout keeps all test code in the roots and out of
`.gitignore`, and the spec reviewer flags an AC test that relies on anything outside them. Runner config at the repo
root (`package.json`, `tsconfig.json`, an `.xcodeproj`) is outside the roots unless listed: a change there can make a
gate or an AC test's Run pass without testing anything (an emptied `"test"` script), and `fw check` only lists it
for the reviewer.
`fw verify` needs the approved objects in the repository. They live in the branch's history, so CI needs the full
history (`fetch-depth: 0`): `fw check` fails a branch whose new approval records roots it does not contain, and
`fw verify` asks a human (exit 2). A deleted, squash-merged branch cannot re-verify an old approval.
What must stay unchanged is held only by tests: behaviour no AC test or gate covers, and properties nothing here
measures (speed, memory, compatibility with a client no test plays), are not checked. The spec skill and the spec
reviewer ask for an AC for existing behaviour a feature touches; the rest is for the PR reviewer.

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
src/commands/approval.js  fw approve, reopen, signoff (human only)
src/commands/verify.js    fw gates, verify, judge, check
src/commands/ext.js       fw ext, notes
src/commands/hook.js      fw hook (Claude Code's hooks)
src/lib/core.js           exit codes and errors, console output, shell commands, templates
src/lib/project.js        config.json, the project and its feature paths, loading the plan and specs
src/lib/schemas.js        the documents' typed-markdown schemas, the AC rules
src/lib/docs.js           spec.md and PLAN.md: read, lint, build order
src/lib/approval.js       lock.json, signed human commits, the report, the evaluator's verdicts
src/lib/state.js          a feature's state, and the gates
src/lib/guard.js          the Bash guard, and the record of evaluators started the allowed way
src/lib/git.js            git, feature branches, blobs
src/lib/harness.js        Claude Code's settings and the plugin's files
src/lib/testroots.js      the approved test roots
src/lib/extensions.js     the extension API: finding, loading and checking the installed extensions
src/sdk.js                what fw gives an extension
templates/                PLAN.md, REFERENCES.md, feature/*, ci.fw.yml
skills/                   setup, plan, spec, implement, verify
skills/setup/stacks/      stack contracts: tools, layout, gates and REFERENCES per project type (node-api)
test/fixtures/extensions/  test extensions (the real ones are their own repositories)
agents/                   spec-reviewer.md, evaluator.md
hooks/hooks.json
vendor/typed-markdown/    typed-markdown, bundled (its README says how to update it)
```
