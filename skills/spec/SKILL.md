---
name: spec
description: 'Write or change a feature spec (feature-spec.md, acceptance/scenarios.md, tasks.md) on a spec/<id> branch, before any code. Use when the user asks to start a new feature, write or update a spec, acceptance criteria or task breakdown. Triggers: "new feature", "write the spec", "spec this", "acceptance criteria", "break it into tasks", "change the spec".'
---

# Feature spec

Specs are written and approved before code. They are locked once merged; only a `spec/<id>` PR changes them.
Needs the workflow installed in the repo (`.feature-workflow/config.env`); otherwise use the `setup` skill first.

## Steps

1. New feature: `python3 "${CLAUDE_SKILL_DIR}/../../scripts/featwrk" spec new <slug>`. It creates `spec/<id>` and the folder from `${CLAUDE_SKILL_DIR}/templates/` (or the project's `.feature-workflow/templates/feature/`).
   With a `PLAN.md` on base the slug must be a planned feature and the plan's number is used; a feature that is not in the plan goes through the `plan` skill first.
   Changing an existing spec: `git switch -c spec/<id> <remote>/<base>`.
2. With a plan, read the feature's plan entry and, for every feature in its Uses, that feature's spec from base. The spec stays
   inside the entry's Scope, writes out in full every contract the entry Provides, and uses the contracts in Uses as their specs define them.
   A spec is approved only against a ready plan. The stack and the gate commands come from the plan's `## Stack`.
   Read `<features-dir>/RULES.md` from base, if it exists: the spec follows every rule whose Applies to covers this feature.
   A rule this feature cannot follow is a question for the human, not something to work around.
   Fill `feature-spec.md` with the human. Ask for what you cannot know: goal, scope, non-goals, constraints, what to stop and ask about. Do not invent business rules.
   Aim for a spec the agent can build without stopping: the agent decides how, never what, so settle now every
   behaviour, data and scope question it would otherwise guess. "Stop and ask" lists only risky "how" cases, as
   conditions ("a migration is needed"); it may be empty.
3. Write one scenario per AC in `acceptance/scenarios.md`: executable steps, measurable expected result, a test file path.
   A scenario checks behaviour that stays true when later features land, never a state a later feature changes
   (`tests/e2e/` is empty, a route does not exist yet): that test would block the later feature.
   An `e2e` scenario needs the project's `.feature-workflow/verify.md` (how to start, drive and stop the app). It is a workflow
   file: if it is missing, the `setup` skill's "Project verify file" step adds it through a `workflow/*` PR first;
   in a new project that is after the foundation feature is done.
4. Write the tasks in `tasks.md`. Split into vertical slices only where parts can be verified on their own (e.g. separate layers, a migration, dependent steps); a small feature is one task. Every task has Depends on, Area, Covers AC, Verify. Every AC is covered by at least one task. Add a matching `## T-NN` entry with `Status: todo` to `progress.md`.
5. Run `python3 .feature-workflow/bin/featwrk lint spec <id>` and fix every problem.
6. Only the human sets `status: ready`, `owner` and `approved_at`. Then open the PR `spec/<id>` → base.
   Your part ends when lint is clean: hand the spec to the human for approval and end your turn. Do not start implementation.

## Rules

- The spec, scenarios, tasks and progress are written in English, whatever language the human uses.
- A spec branch changes only feature folders under the features directory. No code; INTENT.md and PLAN.md change only on `spec/plan`.
- `allow_test_changes` is set only when the human explicitly approves deleting or weakening named tests.
