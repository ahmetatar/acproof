---
name: verify
description: 'Verify a feature: fw verify runs the gates and AC tests on the committed code, then an independent evaluator checks the app against the spec and writes the report. Use when a feature looks finished, before opening its PR, or when the user asks whether it is done. Triggers: "verify", "is it done", "prove it works", "run the evaluator", "check the feature".'
---

# Verify

You do not judge your own work: `fw verify` does it, and its report is the only verdict.

1. Commit everything. `fw verify <id>` refuses an uncommitted tree, since it verifies a commit.
2. Run it in the background when the tool call has a time limit: the evaluator builds, starts and drives the app.
3. Read `<features-dir>/<id>/report.md`. Each `fail` says what the evaluator saw: fix the code (implement skill), commit, verify again.
   A `needs-human` AC: tell the human exactly what to check; they run `fw signoff <id> <AC> --note "..."`.
4. Commit `report.json` and `report.md`. `fw status <id>` exiting 0 is done; open the PR then.

Never edit, copy or summarise a verdict into the report yourself, and never claim done while `fw status <id>` exits non-zero.
