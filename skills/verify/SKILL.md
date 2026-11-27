---
name: verify
description: 'Verify a finished feature end to end on its feature/<id> branch: run every acceptance scenario against the final commit, have an independent auditor check the evidence, and write evidence/report.md. Use when all tasks are verified and before opening the feature PR. Triggers: "verify the feature", "feature is done", "prove it works", "open the feature PR", "final verification".'
---

# Feature verification

A feature PR needs every task `verified` and a passing `evidence/report.md` for a commit with no code change after it.
The PR guard checks this. Settings are in `.feature-workflow/config.env`.

## Steps

1. Be on `feature/<id>` with every task `verified` in `progress.md`; otherwise continue with the `implement` skill.
   A filled `## Handover` is resolved first, as in the `implement` skill's step 1.
   Commit all work. Note the commit: `git rev-parse HEAD`.
2. Read the spec and `acceptance/scenarios.md` from the base branch: `git show <remote>/<base>:<features-dir>/<id>/...`.
3. Run the spec's gates, then every AC's Test file. For e2e scenarios also drive the running app through the scenario's
   Steps; take only how to start, drive and stop the app from the project's `.feature-workflow/verify.md`.
   No such file for an e2e scenario: stop and ask how to run the app. Do not invent it.
   Collect at least this evidence, plus what the scenario's Evidence asks for:

   | Platform | Evidence |
   |---|---|
   | Web | screenshot per step, console errors, failed network requests |
   | iOS / Android | screenshot per step (`simctl io booted screenshot`, `adb exec-out screencap`), app log lines |
   | Backend / API | request, status, response body, relevant log lines |
   | CLI | command, stdout, stderr, exit code |

   Stop every process you started and revert tracked files the run changed (fixtures, snapshots).
4. Prove each AC test can fail. Write `<features-dir>/<id>/evidence/mutations.md` with at least one mutant per AC:
   a bug in the code the AC covers (flip a condition, shift a boundary, force a return value, drop a call) as a `## M-NN`
   section: Bug (one line), AC, File, a Test command that runs that AC's Test file, an Expect text the failing test prints
   (its name or assertion), and the Find and Replace code blocks.
   Format: `featwrk mutate --help`. Run `python3 "${CLAUDE_SKILL_DIR}/../../scripts/featwrk" mutate <that file>`: it plants each
   bug, runs its test, restores the code and writes `evidence/mutations.json` for the commit, plus the same results as a
   table in `evidence/mutations-results.md`. Never plant a bug by hand, and never edit either file.
   A mutant that is not `caught` is a weak test, fixed like a failing AC.
5. Start the `feature-workflow:acceptance-auditor` agent with the feature id, the scenarios, the test files, the evidence and
   `evidence/mutations.json`. Copy its verdict per AC into the report's Auditor line unchanged.
6. Write `<features-dir>/<id>/evidence/report.md` from `${CLAUDE_SKILL_DIR}/templates/report.md`: the commit from step 1,
   one `## AC-NN` section per AC, and the Limits. Commit only `evidence/` (and `progress.md`). Then open the PR.
7. A fix during this run that proved a cause other features would hit goes under `## Proposed rules` in `progress.md`, as in the
   `implement` skill. When that section is not `—`, the run is not over at the feature PR: in the same run, use the `rules`
   skill, which opens a `spec/rules` PR next to it. The human approves or rejects each rule there.

## Rules

- The report and the Handover are written in English, whatever language the human uses.
- Fill the report only from what you ran, with exit codes from the real output. Describe a failure as what happened
  ("Place order stayed disabled: GET /api/payment-config returned 404"), not "Timeout after 30s".
- An AC you could not run gets `Result: not-verified — <reason>`, never pass. Never open the PR with a report that is not all pass.
- Do not change code after step 1. A failing AC or an auditor verdict other than pass is fixed as a task: set the task that
  covers the AC back to `in-progress`, add 1 to its `Attempts`, fix, commit, and start again at step 1. A rebase also means
  starting again. At `FW_MAX_ATTEMPTS` (`config.env`, default 3): stop, and keep the failing report.
- Stop means: set that task to `blocked`, fill `## Handover` in `progress.md` (the check, what each round tried, the current
  hypothesis, the evidence, the decision needed) and end your turn. Only the human's answer resumes the work; an instruction
  to keep going does not.
