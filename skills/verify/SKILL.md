---
name: verify
description: 'Verify a feature: acproof verify runs the gates and AC tests on the committed code, then the independent evaluator agent checks the app against the spec and records its verdicts. Use when a feature looks finished, before opening its PR, or when the user asks whether it is done. Triggers: "verify", "is it done", "prove it works", "run the evaluator", "check the feature".'
---

# Verify

You do not judge your own work: the `acproof:evaluator` agent does, and the report is the only verdict.

1. Commit everything. `acproof verify <id>` refuses an uncommitted tree, since it verifies a commit.
2. `acproof verify <id>` runs the gates and AC tests (with `regression` set, the fast tests of the done features it depends on too) and writes the report. After a run in which an AC failed, only the failed ACs' tests run again; CI runs them all. Commit `report.json` and `report.md` after every run and every `acproof judge`, failing or not: the next run replaces them, so git is their only record, and `acproof verify` refuses until they are committed. A failed gate or test: fix the code (implement skill), commit, verify again. A done feature's failing test (here or in CI's `acproof check --regression`) is your change breaking it: fix the code, never that feature's spec or tests; if the spec needs it to change, stop and tell the human.
3. When it says `unevaluated`, start the `acproof:evaluator` agent with the prompt `Evaluate <id>` and nothing else: no other words, model or option, and no messages to it afterwards (the hook refuses them, and an evaluator started otherwise cannot judge). It builds, starts and drives the app, then records its verdicts with `acproof judge`. It runs in the background and wakes you when it ends: end your turn, and do not poll the report or `acproof status` meanwhile.
4. Read `<features-dir>/<id>/report.md`. Each `fail` says what the evaluator saw: fix the code, commit, verify again.
   When the evaluator's `fail` contradicts the spec, do not change right code: commit the report and stop. Give the human the spec's sentence, what you ran with its output, and this command, the note left for them to fill in; once they ran it, verify again:
   ```
   /acproof:overrule <id> <AC> --verdict pass --note "<what you checked and saw>"
   ```
   A `needs-human` AC: end your turn with, for each one, exactly what to check (from its reason in the report) on the verified commit, and its ready command, the note left for the human to fill in:
   ```
   /acproof:signoff <id> <AC> --note "<what you checked and saw>"
   ```
   When the reason is a weak locked test, say so, and give the other way too: `/acproof:reopen <id>` to fix the test, then approve again.
   Never write the note yourself and never run `acproof signoff`; it commits the report itself.
5. A reason that has `Spec doubt:` changes no verdict and is not yours to settle: put each one, word for word, in your last message to the human and in the PR's description. Whether the spec is wrong is theirs to say (`/acproof:reopen <id>`).
6. Commit `report.json` and `report.md`. `acproof status <id>` exiting 0 is done here; push and open the PR then (implement skill, step 7).

Never run `acproof judge` yourself, never edit, copy or summarise a verdict into the report, never tell the evaluator what to conclude, and never claim done while `acproof status <id>` exits non-zero.
