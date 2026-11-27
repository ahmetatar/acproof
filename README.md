# feature-workflow (Claude Code plugin)

Spec-first feature workflow. The agent can check its own "done" criteria but cannot change them:
the spec, acceptance scenarios and tasks are approved before any code, live on the base branch and are locked.
A local hook stops the agent early; a PR guard in CI enforces the rules and cannot be weakened by the PR itself.
Every workflow file (intent, plan, spec, scenarios, tasks, progress, report) is written in English, whatever language the human uses.

## Install the plugin

```
/plugin marketplace add <path or git URL of this folder>
/plugin install feature-workflow@feature-workflow
```

Then, in each project: ask Claude to "set up the feature workflow" (skill `feature-workflow:setup`).
The hook does nothing in repos without `.feature-workflow/config.env`.
Needs `git` and `python3` (3.9 or newer, standard library only) on developer machines and the CI runner.

## What it adds to a project

```
.feature-workflow/
  config.env      # base branch, prefixes, paths, test patterns (yours to edit)
  verify.md       # how to start, drive and stop the app for e2e scenarios (setup skill, after the foundation)
  bin/featwrk     # the engine (guard, lints), vendored so CI runs the base branch's copy
  VERSION         # plugin version bin/featwrk came from
  templates/feature/   # optional: overrides the plugin's feature templates
.github/workflows/feature-workflow.yml   or   pipelines/feature-workflow.yml
docs/features/INTENT.md   # the project's one intent, in the human's words (plan skill)
docs/features/PLAN.md     # features, dependencies, contracts, build order derived from it
docs/features/RULES.md    # project-wide "how" rules learned from earlier features (rules skill)
docs/features/<id>/   # one folder per feature, created by the spec skill
```

## Plugin contents

```
.claude-plugin/       plugin.json, marketplace.json
hooks/hooks.json      PreToolUse hook on Edit/Write/MultiEdit/NotebookEdit/Bash; Stop hook for unattended runs
agents/acceptance-auditor.md  read-only auditor the verify skill starts (Read, Grep, Glob)
skills/setup          install or upgrade the workflow in a repo, write the project verify file;
                      templates/ (config.env, CI files, verify.md)
skills/plan           intent → PLAN.md on spec/plan; templates/ (INTENT.md, PLAN.md)
skills/spec           write a spec on spec/<id>; templates/ (the feature folder)
skills/implement      build it task by task on feature/<id>
skills/verify         verify the finished feature end to end; templates/report.md
skills/rules          proposed rules → RULES.md on spec/rules; templates/RULES.md
scripts/featwrk       the engine: one Python file (3.9+, standard library) behind the hook, CI and the skills
```

## featwrk

Every check and helper is one command of `featwrk`; the skills, the hook and CI call it. In a project, run the vendored copy:
`python3 .feature-workflow/bin/featwrk <command>` (`--help` lists them).
`plan start`, `spec new` and `install` copy the plugin's templates, so they run from the plugin's copy (the skills call it).

| Command | Does |
|---------|------|
| `hook` | the PreToolUse hook (hook JSON on stdin; exit 2 blocks) |
| `stop` | the Stop hook: unless `FW_UNATTENDED=0`, keeps a feature run going (exit 2) until it is finished |
| `guard` | the PR guard CI runs (env `BASE`, `HEAD_REF`, `SOURCE_BRANCH`) |
| `lint spec <id> [ref]` / `lint plan [ref]` / `lint rules [ref]` | check a feature folder / INTENT.md and PLAN.md / RULES.md (no ref: the working tree) |
| `plan start [intent-file]` / `plan status` | create `spec/plan` / each planned feature's state from base |
| `rules start` | create `spec/rules` with RULES.md |
| `spec new <slug> [number]` | create `spec/<id>` and the feature folder |
| `install <github\|azure\|none>` | install or upgrade the workflow in a repo (plugin copy, on a `workflow/*` branch) |
| `mutate <manifest>` | plant each listed bug, run its test, restore the file, write the results as JSON (`--help`: manifest format). Works in any git repo, also without the workflow |

The hook lets the agent run `featwrk` itself through Bash on any branch; the rest of such a command is still checked.

## Intent and plan

| File | Locked | Purpose |
|------|:---:|---------|
| `INTENT.md` | ✓ | what the app is and must do, in the human's words, in English (an intent in another language is translated faithfully); never summarised or improved by the agent |
| `PLAN.md` | ✓ | frontmatter `status: draft \| ready`; `Intent coverage` (each intent capability, quoted → feature or `out of scope: <reason>`); `Open questions` (empty when ready); `Stack` (runtime, data, tests, Gates, Foundation; filled when ready); one `## feature-NN-slug: Title` per feature in build order with Depends on, Scope, Provides, Uses |

One intent and one plan file per repo. The draft and the ready plan are the same PLAN.md on `spec/plan`; its history
is git, so there are no draft or revision copies next to it (the guard rejects them). The plan holds no feature status: `featwrk plan status` computes it from base. A feature is done when its
report is merged to base or its spec says `status: done`. Contracts between features (Provides / Uses) are written in
full in the providing feature's spec. Without a PLAN.md the workflow runs per feature as before.

## Rules

| File | Locked | Purpose |
|------|:---:|---------|
| `RULES.md` | ✓ | project-wide "how" rules (naming, structure, test fixtures, tooling), one `## R-NN` entry each with Rule, Why, Source, Applies to |

What a feature teaches would otherwise stay in its own `progress.md`. When a fix proves a cause other features would hit,
or a `Resolved` answer holds beyond the feature, the agent writes it under `## Proposed rules` in `progress.md`. The `rules`
skill keeps only backed "how" rules and moves them into RULES.md on `spec/rules`; the human approves them in that PR.
The `spec` and `implement` skills read RULES.md from base and follow every rule whose Applies to covers the work;
a rule that conflicts with the spec is a stop. "What" (behaviour, data, scope) never goes into RULES.md.

## Feature folder

| File | Locked | Purpose |
|------|:---:|---------|
| `feature-spec.md` | ✓ | goal, scope, criteria, constraints; frontmatter `status: draft \| ready \| done` |
| `acceptance/scenarios.md` | ✓ | one executable scenario per AC, with a test file |
| `tasks.md` | ✓ | tasks, dependencies, Verify commands |
| `progress.md` | | task status (`todo \| in-progress \| blocked \| verified`), evidence, `Handover` (filled when the agent stops for the human), `Resolved` (the human's answers) and `Proposed rules` (for RULES.md) |
| `evidence/report.md` | | feature verification for one commit: per AC result, evidence, auditor verdict (verify skill) |
| `evidence/mutations.md`, `mutations.json`, `mutations-results.md` | | the mutants per AC, what `featwrk mutate` recorded for them, and the same results as a table (verify skill) |

## Branches

| Branch | May change | Checked |
|--------|------------|---------|
| `spec/plan` | only INTENT.md and PLAN.md | the plan lints |
| `spec/rules` | only RULES.md | the rules lint |
| `spec/<id>` | only feature folders (`feature-NN-slug/`) in the features directory | changed features lint; feature number not reused |
| `feature/<id>` | code, tests, its own `progress.md` and `evidence/` | spec `ready` on base; with a plan: in the plan and every plan dependency done on base; no other feature's folder; Handover empty; test guard; `verified` needs evidence and verified dependencies; every task `verified`; fresh passing report |
| `workflow/<name>` | only workflow files (`FW_WORKFLOW_PATHS`) | — |
| ungated (`FW_UNGATED_PREFIXES`, default `hotfix/`) | code and tests | test guard |
| anything else | nothing | hook blocks, guard fails |

The test guard fails on deleted test files, added `skip`/`only`/`xit`-style markers and fewer assertion lines in changed tests.
Exceptions only through `allow_test_changes:` in the spec, read from base, so a human approves them.

## Flow

0. `plan` skill (once per repo, then on every plan change): `featwrk plan start [intent-file]` creates `spec/plan` with INTENT.md and PLAN.md.
   The agent derives the features from the intent, `featwrk lint plan` is clean, the human answers the open questions and sets `status: ready`. PR → base.
   `featwrk plan status` shows what is next; features without a dependency on each other can be specced and built in parallel.
   A project without code starts with the Stack's Foundation feature (skeleton, data store, test runners, gates; no e2e ACs):
   it is first in the plan and every other feature builds on it. When it is done, the `setup` skill writes the project's
   `.feature-workflow/verify.md` through a `workflow/*` PR; only then can a spec with an e2e AC be ready.
1. `spec` skill: `featwrk spec new <slug>` creates `spec/feature-NN-<slug>` and the folder. Fill it, lint it; the human sets `status: ready`. PR → base.
2. `implement` skill on `feature/<id>`: one task at a time, `verified` with evidence.
3. `verify` skill: every AC scenario runs against the final commit (e2e through the project's `.feature-workflow/verify.md`),
   the `acceptance-auditor` agent checks tests and evidence against the scenarios, and `evidence/report.md` records it for that commit.
   PR → base; the human reviews the report and approves here.
4. Spec needs to change: a new `spec/<id>` PR, then rebase the feature branch and verify again. When merged: a spec PR sets `status: done`.
5. `rules` skill, when `## Proposed rules` in `progress.md` is filled: `featwrk rules start` creates `spec/rules`; the backed rules go into RULES.md. PR → base; the human approves each rule.

## When a run is finished

An agent run on a feature branch is finished when either holds:

- every task in `tasks.md` is `verified` and `evidence/report.md` passes for `HEAD`, or
- `## Handover` in `progress.md` is filled: the agent stopped for the human.

A spec run is finished when `featwrk lint spec <id>` is clean and the spec waits for the human's `status: ready`; a plan run likewise with `featwrk lint plan`;
a rules run when `featwrk lint rules` is clean and the `spec/rules` PR is open.
A run over the whole plan is finished when `featwrk plan status` shows every feature `done`, or a feature's Handover is filled.

Stops are the exception, not the plan. The agent decides how (naming, structure, fixtures), never what (behaviour,
data, scope), so the spec settles every "what" up front. "Stop and ask" lists only risky "how" cases, and lint rejects an `e2e` scenario when the project has no
`.feature-workflow/verify.md`. What remains: the spec turns out wrong or misses a "what", a "Stop and ask" item comes up, or a check keeps
failing after `FW_MAX_ATTEMPTS` attempts (counted per task in `progress.md`). Raise the limit for unattended runs
through a `workflow/*` PR (config.env is a workflow file); do not remove it.
A "what" answer to a Handover goes into the spec through a spec PR. Only "how" answers are kept under `Resolved` in
`progress.md`; the agent writes them there, so the PR reviewer checks each line against what they answered.
The guard rejects a feature PR while Handover is filled.
Anything that drives the agent without a human in the loop should use these as its end condition, never "the PR is open" alone.

With `FW_UNATTENDED=1` (`config.env`, the default), on a feature branch the Stop hook
lets the agent stop only when the Handover in `progress.md` is filled, or when nothing is left uncommitted in tracked files and
`featwrk guard` passes for `HEAD`; otherwise it sends the guard's failures back and the agent goes on. A second stop with
nothing changed since the last block (same `HEAD`, same `git status`, same failures) is let through, so a stuck agent is not trapped.
Other branches are not affected. `FW_UNATTENDED=0` turns it off, in `config.env` (a workflow PR) or in the environment
for one session (`FW_UNATTENDED=0 claude`), e.g. an interactive one where the agent should answer and stop.

## Branch protection (per project)

- **GitHub:** required status check `guard`, "Require branches to be up to date", "Require review from Code Owners".
  `.github/CODEOWNERS`: spec owners for the features directory, workflow owners for the workflow paths (setup prints them).
  `pull_request_target` runs the workflow and scripts from the base branch; the workflow only runs once it is merged.
  All of `.github/workflows/` is a workflow path, so a feature PR cannot add a second workflow that reports a `guard` check.
- **Azure Repos:** build validation with `pipelines/feature-workflow.yml` (required, expires when the base branch updates);
  automatically included reviewers for the same paths. The pipeline runs `.feature-workflow/bin/featwrk` from the target branch.

## Feature verification

The guard accepts a feature PR only when every task in the base `tasks.md` is `verified`, and `evidence/report.md` has
a `commit` (a full SHA, not a ref name) in the PR's history and, for every AC in the base spec, `Result: pass`, an `Evidence` and an `Auditor` verdict
starting with `pass`. `evidence/mutations.json` must be `featwrk mutate` output for the same commit, recorded
without uncommitted changes, with passing baseline and restored runs, every mutant `caught`, at least one per AC, and
each mutant's find text exactly once in a non-test code file at that commit, and `evidence/mutations-results.md` exactly as `featwrk mutate` renders it from that JSON. After that commit only `progress.md` and `evidence/` may change. Any other change,
also a rebase or an amend, means verifying again ("a passing check on an out-of-date commit means nothing").

## Known limits

- The hooks are a brake. The PreToolUse Bash check catches commands that name a locked or workflow file and can write to it;
  a path built at runtime gets through. The CI guard catches the result.
- Azure reads the pipeline YAML from the PR, so the required reviewer on `pipelines/feature-workflow.yml` is what stops a PR from skipping the guard.
- The test guard is pattern-based: it does not see a test weakened without losing an assertion line, and `FW_TEST_*` must match your frameworks.
  Test selection inside a file with other settings too (`package.json` "test" script, `pyproject.toml`) is not locked; review it.
- A field value that starts with `<…>` counts as an unfilled template placeholder. Evidence that starts with markup needs a prefix (`body: <html>…`).
- The guard refuses paths git has to quote (quotes, backslashes, control characters).
- The guard checks that each scenario names a test file, not that the test implements it. That stays a review job.
- The Stop hook ends a stuck run by letting the second unchanged stop through; it does not limit how long an agent
  that keeps changing something runs. `FW_MAX_ATTEMPTS` and the Handover remain the agent's limit.
- After a plugin upgrade, re-run setup on a `workflow/*` branch so the vendored `bin/featwrk` matches the plugin's hook.
- Without `python3` the hook blocks every edit in a repo that uses the workflow and does nothing elsewhere.
- The agent writes the report itself. The guard checks that it is complete, passing and fresh, not that it is true:
  the auditor and the human reviewing the evidence are the check on that. CI does not re-run the tests.
- The auditor cannot run anything; it judges from the test files, the evidence and the mutation output it is given.
- `mutations.json` is checked for consistency with the verified commit, not re-run: CI cannot tell it apart from a
  careful forgery. The test output in it is what the auditor and the reviewer read.
- `featwrk mutate` restores files in place; a build tool that caches by timestamp can keep a mutant compiled. The
  restored run catches that; clean the build when it fails.
