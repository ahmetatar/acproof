---
name: implement
description: 'Build an approved feature until acproof status says it is done: implement task by task, make the locked AC tests pass, then run acproof verify. Use when the user asks to build, implement or continue a feature, or sets a goal to finish one. Also builds a whole phase of the plan. Triggers: "implement", "build feature", "build phase", "continue the feature", "next task", "make it pass".'
---

# Implement

Done is `acproof status <id>` exiting 0, nothing else. It means the evaluator, not you, judged every AC on the committed code.

One run builds one feature on its own branch, `feature/<id>` (config `featureBranch`), and ends with its PR.

1. `acproof start <id> --build`, only when the human asked to build or continue this feature (opening or pushing its branch, or a draft PR, is plain `acproof start <id>` and no build): it switches to `feature/<id>` and prints the state. `draft` or `needs-human`, or no branch because the spec is not approved or a dependency is not done on the base: stop and tell the human what it needs (approval, sign-off, a merge). When it refuses because specs or tests are uncommitted, commit them on the branch it names, then run it again. Otherwise read `progress.md` and `git log` first (where the last session left off), then `spec.md`, the AC tests, `tasks.md` and `REFERENCES.md`. `progress.md` is a summary and git is the record: when you need a detail it lacks (an earlier failure, why something was decided), read the history (`git log -p -- <features-dir>/<id>/`, which holds every committed report and its verdicts) before you guess.
2. Before new work, `acproof gates <id>`: the gates, the AC tests that passed in the last report and, with `regression` set, the done features' AC tests. Fix anything already broken first. The gates never run this feature's AC tests (they are red until you build it); if a gate fails on an AC test, stop and tell the human: the gate is wrong, and it is not yours to change.
3. Work through `tasks.md` (`acproof card tasks`: each task Covers the ACs it serves), one slice at a time; revise the tasks as you learn. Make the locked AC tests pass by building the behaviour, plus unit tests of your own where they help. Commit each slice.
4. Commit, then verify (verify skill): `acproof verify <id>`, then the `acproof:evaluator` agent. Read `report.md` and commit `report.json` and `report.md`, failing or not: the next `acproof verify` replaces them and refuses until they are committed. Fix every `fail` (one that contradicts the spec: verify skill, step 4), commit, verify again.
5. Before you end a turn, add an entry at the end of `progress.md` (`## <date> <time>`, then Did, State, Next, Blocked on, Shortcuts; `acproof card progress`) and commit it. Never change or delete earlier entries; a correction is a new entry. A lesson that holds for the whole project (a command, a pitfall, a convention) goes into the project's `CLAUDE.md` too, one line, only when a real failure taught it.
6. Repeat until `acproof status <id>` exits 0, or exits 2. In the session that ran `--build`, the Stop hook sends you back with what is left while it exits 1, up to `maxIterations` times per feature in a session.
7. Done: push the branch (the Stop hook keeps you going until HEAD is pushed), open its PR, and tell the human it is ready for review. What happens to the PR is the team's process, not this workflow's, unless `acproof notes implement` says more; `acproof check` in CI fails it unless the feature is done for exactly the code in the branch.

A phase ("build phase 0"): `acproof start --phase <n>` instead of step 1's `acproof start <id> --build`; it switches to the first feature of the phase you can move on. Steps 1–7 for it; then the Stop hook names the next one (`acproof start <next> --build`), until none is left; when all are done it checks the base out again. At the end, tell the human what each feature of the phase needs (`acproof status --phase <n>`).

## Rules

- This session is recorded, and a human reviews it with the PR.
- Never special-case a test: no branch on a test's inputs, names or environment, no hard-coded expected values.
- The spec, the AC tests, `lock.json`, the reports and, once a feature is approved, `config.json` (gates, loop) and `.github/workflows/` are not yours to change, also not through Bash, nor by committing them and checking them out again. If one looks wrong, stop and tell the human why.
- You decide how (structure, naming, internals). You never decide what: behaviour, data or scope the spec does not settle, or a "Stop and ask" case, is a stop.
- Other work you notice (a refactor, an old bug this feature does not touch) is not yours to do here: list it in the PR's description.
- Stop means: write what you tried, what you saw and the decision you need under "Blocked on" in `progress.md`, commit, and end your turn with the same. Do not route around a failing check or the hook.
- Never skip, delete or weaken tests; never hide a flaky test with retries or sleeps. Find the cause.
- Build the behaviour for every input the AC covers. The evaluator tries other inputs and reads the code, and a human reads every line of the PR. Anything that behaves differently for a test than for a user goes under Shortcuts in `progress.md`.
- `acproof notes implement` prints the rules of the extensions this project uses (its design tokens): they are rules here too.
