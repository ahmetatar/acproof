---
name: verify
description: 'Verify a feature: fw verify runs the gates and AC tests on the committed code, then the independent evaluator agent checks the app against the spec and records its verdicts. Use when a feature looks finished, before opening its PR, or when the user asks whether it is done. Triggers: "verify", "is it done", "prove it works", "run the evaluator", "check the feature".'
---

# Verify

You do not judge your own work: the `feature-workflow:evaluator` agent does, and the report is the only verdict.

1. Commit everything. `fw verify <id>` refuses an uncommitted tree, since it verifies a commit.
2. `fw verify <id>` runs the gates and AC tests (with `regression` set, the fast tests of the done features it depends on too) and writes the report. Commit `report.json` and `report.md` after every run and every `fw judge`, failing or not: the next run replaces them, so git is their only record, and `fw verify` refuses until they are committed. A failed gate or test: fix the code (implement skill), commit, verify again. A done feature's failing test (here or in CI's `fw check --regression`) is your change breaking it: fix the code, never that feature's spec or tests; if the spec needs it to change, stop and tell the human.
3. When it says `unevaluated`, start the `feature-workflow:evaluator` agent with the prompt `Evaluate <id>` and nothing else: no other words, model or option, and no messages to it afterwards (the hook refuses them, and an evaluator started otherwise cannot judge). It builds, starts and drives the app, then records its verdicts with `fw judge`.
4. Read `<features-dir>/<id>/report.md`. Each `fail` says what the evaluator saw: fix the code, commit, verify again.
   A `needs-human` AC: end your turn with, for each one, exactly what to check (from its reason in the report) on the verified commit, and its ready command, the note left for the human to fill in:
   ```
   /feature-workflow:signoff <id> <AC> --note "<what you checked and saw>"
   ```
   Never write the note yourself and never run `fw signoff`; it commits the report itself.
5. Commit `report.json` and `report.md`. `fw status <id>` exiting 0 is done here; open the PR then, and stay on it with `fw pr <id>` (implement skill, step 8).

Never run `fw judge` yourself, never edit, copy or summarise a verdict into the report, never tell the evaluator what to conclude, and never claim done while `fw status <id>` exits non-zero.
