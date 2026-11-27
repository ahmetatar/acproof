---
status: draft                  # draft | ready   (feature specs are written only against a ready plan)
owner: <human who approves the plan>
approved_at: <YYYY-MM-DD>
---

<!-- LOCKED FILE: derived from INTENT.md. Changes only through a spec/plan PR.
     Feature status is not kept here: it comes from each feature's spec and report (featwrk plan status). -->

# Plan

## Intent coverage
Every capability the intent asks for, quoted, and the feature that delivers it. A feature with no row here is not in the intent.

| Intent (quoted) | Feature |
|-----------------|---------|
| "<words from INTENT.md>" | feature-01-slug |
| "<words from INTENT.md>" | out of scope: <reason the human agreed to> |

## Open questions
"What" questions the intent does not answer. A ready plan has none.
- —

## Stack
How the app is built. Read from the repo when the code exists; chosen by the human when it does not.
Feature specs take their gates from here.
- **Runtime:** <language and version>
- **Web / API:** <frameworks, or — >
- **Data:** <database, storage, or — >
- **Tests:** <test runners per level: unit, integration, e2e>
- **Gates:** <commands every task must pass, e.g. `npm test`; `npm run lint && npm run build`>
- **Foundation:** <feature-01-foundation when there is no code yet; — when the code already exists>

<!-- One entry per feature, in build order. A feature is one PR that can be merged and verified on its own.
     Depends on: only features listed above it. Provides / Uses: contracts between features
     (API, data model, events); every feature named in Uses is also in Depends on.
     The last feature covers the intent's end-to-end flows. -->

## feature-01-slug: <Title>
- **Depends on:** —
- **Scope:** <what this feature delivers, one or two lines>
- **Provides:** <API, data, events other features use, or —>
- **Uses:** —
