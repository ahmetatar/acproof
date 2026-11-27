---
name: plan
description: 'Turn the project''s one intent (a prompt or intent.md describing the app) into PLAN.md: the features, their dependencies, contracts and build order, on the spec/plan branch. Also shows what to do next across the plan. Use when the user describes the app to build, asks for a plan or roadmap, wants to change the plan, or asks what is next. Triggers: "plan the app", "here is the intent", "intent.md", "break the app into features", "change the plan", "what is next".'
---

# Plan

A repo has one intent (`<features-dir>/INTENT.md`, the human's words) and one plan (`<features-dir>/PLAN.md`) derived from it.
Both are locked: they change only on `spec/plan`. Every feature that is not done must be in the plan, and the
guard does not accept a feature PR until the feature's plan dependencies are done on base.
Needs the workflow installed (`.feature-workflow/config.env`); otherwise use the `setup` skill first.

## Steps

1. `python3 "${CLAUDE_SKILL_DIR}/../../scripts/featwrk" plan start [intent-file]`. It creates `spec/plan` from base and, the first time,
   INTENT.md and PLAN.md from `${CLAUDE_SKILL_DIR}/templates/`. An intent file is copied verbatim. An intent given as a
   prompt: write the user's words into INTENT.md unchanged. INTENT.md is in English: an intent in another language is
   translated first (into a scratch file you pass to the script, or straight into INTENT.md), sentence by sentence,
   nothing added, dropped or reworded beyond translation. Show the human the translation. Never summarise or improve the intent.
2. List every capability the intent asks for. Each one becomes a row in `## Intent coverage`, quoting the intent, with
   the feature that delivers it or `out of scope: <reason>` (only with the human's agreement). Do not add features the intent does not ask for.
   Anything you think is missing (moderation, password reset, rate limits) goes to `## Open questions`, not into the plan.
3. Fill `## Stack`. Code already exists: read runtime, frameworks, data, test runners and gate commands from the repo
   (manifests, configs, CI) and set `Foundation: —`. No code yet: the stack is the human's choice; put each choice
   under Open questions (with options if useful) and set `Foundation: feature-01-foundation`.
4. Split into features. A feature is one PR that can be merged and verified on its own, small enough to spec in one session.
   The foundation, when there is one, comes first: project skeleton, data store and migrations, test runners, gate
   commands, starting and stopping the app with a health check; no user-visible behaviour. Every other feature depends
   on a feature above it, so all build on the foundation; its Provides need not be listed in Uses. Its ACs cannot be
   e2e, since the project's verify skill (how to drive the app) is written after it is done (`setup` skill).
   Then data model and accounts, then user-visible slices. The last feature covers the intent's end-to-end
   flows, so its ACs verify the parts working together.
5. Per feature: `## feature-NN-slug: Title` in build order, numbers after any existing feature folders.
   - Depends on: only features listed above it.
   - Scope: what it delivers, one or two lines.
   - Provides / Uses: contracts between features (API, data model, events). Every feature in Uses is also in Depends on.
     The contract's details are written in the providing feature's spec; the using feature's spec refers to it.
6. Run `python3 .feature-workflow/bin/featwrk lint plan` and fix every problem. Ask the human the open questions; each answer goes
   into the plan (a coverage row, a scope line, or a new feature) and the question is removed.
7. Only the human sets `status: ready`, `owner` and `approved_at`. Then open the PR `spec/plan` → base and end your turn.

## What next

`python3 "${CLAUDE_SKILL_DIR}/../../scripts/featwrk" plan status` prints each feature's state from base: `done`, `implement`,
`wait: <ids>`, `spec in review`, `write spec`, `wait spec: <ids>`. Take `implement` with the `implement` skill and
`write spec` with the `spec` skill. Several features in these states can be worked on in parallel.
Once the foundation is `done`, write the project's verify skill (`setup` skill, "Project verify skill") before any spec with an e2e AC is approved.

## Changing the plan

The plan changes on `spec/plan` through steps 2–7: a new feature, a scope change, a contract change, or a "what" answer
from a Handover that is bigger than one feature. A contract change also needs spec PRs for the features that provide or use it.

## Rules

- INTENT.md and PLAN.md are written in English, whatever language the human uses.
- `spec/plan` changes only INTENT.md and PLAN.md. Feature specs are written on their own `spec/<id>` branch.
- PLAN.md is the only plan file. The draft becomes the ready plan in place; never add copies or revisions
  (`PLAN.draft.md`, `PLAN-v2.md`). Earlier versions are in git: `git log -p <features-dir>/PLAN.md`. Outside `spec/plan`, read the plan from base.
- Do not keep feature status in PLAN.md. It comes from each feature's spec and report.
