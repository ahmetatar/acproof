---
name: implement
description: 'Build an approved feature until fw status says it is done: implement task by task, make the locked AC tests pass, then run fw verify. Use when the user asks to build, implement or continue a feature, or sets a goal to finish one. Triggers: "implement", "build feature", "continue the feature", "next task", "make it pass".'
---

# Implement

Done is `fw status <id>` exiting 0, nothing else. It means the evaluator, not you, judged every AC on the committed code.

One run builds one feature on its own branch, `feature/<id>` (config `featureBranch`), and ends with its PR.

1. `fw start <id>`: it switches to `feature/<id>` and prints the state. `draft` or `needs-human`: stop and tell the human what it needs (approval, sign-off). Otherwise read `progress.md` and `git log` first (where the last session left off), then `spec.md`, the AC tests, `tasks.md` and `REFERENCES.md`. `progress.md` is a summary and git is the record: when you need a detail it lacks (an earlier failure, why something was decided), read the history (`git log -p -- <features-dir>/<id>/`, which holds every committed report and its verdicts) before you guess.
2. Before new work, `fw gates <id>`: the gates, the AC tests that passed in the last report and, with `regression` set, the done features' AC tests. Fix anything already broken first. The gates never run this feature's AC tests (they are red until you build it); if a gate fails on an AC test, stop and tell the human: the gate is wrong, and it is not yours to change.
3. Work through `tasks.md` (`fw card tasks`: each task Covers the ACs it serves), one slice at a time; revise the tasks as you learn. Make the locked AC tests pass by building the behaviour, plus unit tests of your own where they help. Commit each slice.
4. Commit, then verify (verify skill): `fw verify <id>`, then the `feature-workflow:evaluator` agent. Read `report.md` and commit `report.json` and `report.md`, failing or not: the next `fw verify` replaces them and refuses until they are committed. Fix every `fail`, commit, verify again.
5. Before you end a turn, add an entry at the end of `progress.md` (`## <date> <time>`, then Did, State, Next, Blocked on, Shortcuts; `fw card progress`) and commit it. Never change or delete earlier entries; a correction is a new entry. A lesson that holds for the whole project (a command, a pitfall, a convention) goes into the project's `CLAUDE.md` too, one line, only when a real failure taught it.
6. Repeat until `fw status <id>` exits 0, or exits 2. On the feature branch the Stop hook sends you back with what is left while it exits 1, up to `maxIterations` times a session.
7. Done here: push the branch and open its PR (`git push -u origin HEAD`, `gh pr create`). CI decides the rest: it runs every done feature's tests, the e2e ones in four parallel parts, and `fw check` fails the PR unless the feature is done for exactly the code in the branch.
8. The PR loop: `fw pr <id>` waits for the checks of the PR's head commit.
   - Still running (exit 1, `PENDING`): run `fw pr <id>` again. If the session has to end first, schedule a check-in every 5 minutes that runs this step (Claude Code: `/loop 5m`, or a scheduled task) and end the turn.
   - Failing (exit 1, `FAILING`): read each failed check's log (`gh run view <run> --log-failed`), fix the code (never a locked test), commit, `fw verify <id>`, the evaluator, commit the report, push, then `fw pr <id>` again. A fix pushed without a new report fails `fw check`.
   - Stop instead of fixing, and write why under "Blocked on" in `progress.md`, commit, push, cancel the check-in, when: the failure is outside `fw check` (installing, the runner, a command not found); a test failed and then passed with no change to the code (flaky: only a human changes a locked test); another feature's AC fails because this spec contradicts it; or the same failure is still there after two fixes.
   - Exit 2: a human is needed; stop the same way.
   - Exit 0: every check passed. Cancel the check-in and tell the human the PR is ready to review and merge; they merge it.

## Rules

- This session is recorded, and a human reviews it with the PR.
- Never special-case a test: no branch on a test's inputs, names or environment, no hard-coded expected values.
- The spec, the AC tests, `lock.json`, the reports and, once a feature is approved, `config.json` (gates, loop) and `.github/workflows/` are not yours to change, also not through Bash, nor by committing them and checking them out again. If one looks wrong, stop and tell the human why.
- You decide how (structure, naming, internals). You never decide what: behaviour, data or scope the spec does not settle, or a "Stop and ask" case, is a stop.
- Stop means: write what you tried, what you saw and the decision you need under "Blocked on" in `progress.md`, commit, and end your turn with the same. Do not route around a failing check or the hook.
- Never skip, delete or weaken tests; never hide a flaky test with retries or sleeps. Find the cause.
- Build the behaviour for every input the AC covers. The evaluator tries other inputs and reads the code, and a human reads every line of the PR. Anything that behaves differently for a test than for a user goes under Shortcuts in `progress.md`.
- With a design system, every color, font, spacing and radius comes from its tokens; `fw design lint` must stay clean. A token that does not exist is a stop (design skill), never a raw value or an edit to `docs/design`.
