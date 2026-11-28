---
name: implement
description: 'Build an approved feature until fw status says it is done: implement task by task, make the locked AC tests pass, then run fw verify. Use when the user asks to build, implement or continue a feature, or sets a goal to finish one. Triggers: "implement", "build feature", "continue the feature", "next task", "make it pass".'
---

# Implement

Done is `fw status <id>` exiting 0, nothing else. It means the evaluator, not you, judged every AC on the committed code.

1. `fw status <id>`. Exit 2: stop and tell the human what it needs (approval, sign-off). Otherwise read `spec.md`, the AC tests, `tasks.md` and `REFERENCES.md`.
2. Work through `tasks.md`, one slice at a time; revise the tasks as you learn. Make the locked AC tests pass by building the behaviour, plus unit tests of your own where they help.
3. Commit, then `fw verify <id>` (in the background if the tool call has a time limit). Read `report.md`: fix every `fail`, commit, verify again. Commit `report.json` and `report.md` when it passes.
4. Repeat until `fw status <id>` exits 0, or exits 2.

## Rules

- The spec, the AC tests, `lock.json` and the reports are not yours to change, also not through Bash. If one looks wrong, stop and tell the human why.
- You decide how (structure, naming, internals). You never decide what: behaviour, data or scope the spec does not settle, or a "Stop and ask" case, is a stop.
- Stop means: end your turn with what you tried, what you saw, and the decision you need. Do not route around a failing check or the hook.
- Never skip, delete or weaken tests; never hide a flaky test with retries or sleeps. Find the cause.
