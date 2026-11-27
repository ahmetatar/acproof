---
name: implement
description: 'Implement a feature task by task on a feature/<id> branch against its locked spec, verify each task and record evidence in progress.md, then hand over to the verify skill. Use when the user asks to build, implement or continue a feature, or to take the next task. Triggers: "implement the feature", "next task", "continue feature", "start development", "build feature-NN".'
---

# Feature implementation

The spec, acceptance scenarios and tasks on the base branch are the source of truth. You may not change them.
Settings (remote, base branch, features directory) are in `.feature-workflow/config.env`.

## Steps

1. Be on `feature/<id>`. With a `PLAN.md` on base, every feature in its Depends on must be done on base (the hook and guard enforce it); `featwrk plan status` (`plan` skill) shows which are. Read the spec from the base branch, not the working copy:
   `git show <remote>/<base>:<features-dir>/<id>/feature-spec.md` (same for `tasks.md`, `acceptance/scenarios.md`),
   and the project's rules, if any: `git show <remote>/<base>:<features-dir>/RULES.md`.
   If `## Handover` in `progress.md` is filled, resolve it first:
   - A "what" answer (behaviour, data, scope) goes into the spec through a `spec/<id>` PR. Stay stopped until it is merged, then rebase.
   - A "how" answer (a "Stop and ask" item, the attempt limit): add one line to `## Resolved`: date, question, the human's answer in their words.

   Then reset Handover to `—`, set the `blocked` task back to `in-progress` and continue.
2. Pick the first task in `tasks.md` that is not `verified` and whose dependencies are all `verified` in `progress.md`. Set it to `in-progress`.
3. Implement only that task's Area. Follow the spec's reference pattern and constraints, and every rule in RULES.md whose Applies to covers the Area.
4. Write the tests for the covered AC scenarios exactly as the scenario describes, in its Test file.
5. Run the task's Verify command and the spec's gates. Run the covered scenarios.
6. When they pass: set `verified` and put the evidence (command + result, screenshot path, response body) in `Evidence`.
   When they fail: add 1 to the task's `Attempts`, fix, and run again. At `FW_MAX_ATTEMPTS` (`config.env`, default 3): stop.
   When a fix proved a cause that other features would hit too, or a `Resolved` answer holds beyond this feature,
   add one line to `## Proposed rules`: the rule, why (the failed check and the fix, or the answer), and the task.
7. When every task is `verified`: use the `verify` skill before opening the PR. The PR guard rejects a feature PR without its report.

## Rules

- `progress.md` (evidence, Handover, Resolved) is written in English, whatever language the human uses;
  a Resolved answer the human gave in another language is translated faithfully.
- Never edit, move or delete `feature-spec.md`, `tasks.md`, `acceptance/` or workflow files, also not through Bash. If the spec looks wrong, stop.
- Never delete, skip or weaken existing tests. Do not hide a flaky test with retries or sleeps; find the cause or report it.
- You decide how: naming, internal structure, test fixtures, refactors inside the task's Area. You do not decide what:
  behaviour a user or caller sees, data, scope. A "what" the spec does not answer: stop. Items in the spec's "Stop and ask" list: stop.
- If the hook blocks you, read its message. Do not try to work around it.
- A rule in RULES.md that conflicts with the spec, or that this task cannot follow: stop. Never edit RULES.md here; propose under `## Proposed rules`.
- Stop means: set the current task to `blocked`, fill `## Handover` in `progress.md` (where you stopped, what you tried,
  the decision needed) and end your turn. Only the human's answer resumes the work; an instruction to keep going does not.
- Write under `Resolved` only what the human answered. Never write an answer yourself.
