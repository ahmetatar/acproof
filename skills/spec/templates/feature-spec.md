---
id: feature-NN-slug            # same as the folder name; branches: spec/<id>, feature/<id>
title: <Short title>
status: draft                  # draft | ready | done   (development starts only on "ready")
tracker: <issue ID / link>
owner: <human who approves the spec>
approved_at: <YYYY-MM-DD>
allow_test_changes:            # optional, space-separated globs of existing tests this feature may delete or weaken
---

<!-- LOCKED FILE: once merged, it changes only through a separate PR from a spec/<id> branch.
     A feature PR that touches it fails the PR guard. -->

## 1. Goal
<Who has which problem, and why now? 2-4 sentences. The agent decides ambiguous cases from this section.>

## 2. Scope
- In scope: ...
- Out of scope (non-goals): ...

## 3. Behaviour
<What changes from the user's point of view. A short flow or API contract if needed.>

```
GET /orders/search?id={id}  → 200 { ... } | 404 | 401
```

## 4. Acceptance criteria
Every criterion links to a scenario in acceptance/. A criterion without a scenario is not done.

| ID | Criterion | Scenario | Verification |
|----|-----------|----------|--------------|
| AC-01 | ... | acceptance/scenarios.md#ac-01 | e2e |
| AC-02 | ... | acceptance/scenarios.md#ac-02 | integration |

Gates for every task:
- [ ] `<test command>` passes
- [ ] `<lint/build command>` passes
- [ ] Existing tests are not deleted, skipped or weakened (enforced by the PR guard)

## 5. Context
- Related code: `src/...`
- Reference pattern: `<a similar, well-written module>` (make new code look like it)
- Related docs / ADRs: ...

## 6. Constraints
- New dependencies: none / allowed: ...
- Do not touch: ...
- Public API / schema: unchanged / changes (how)
- Performance, security, logging: ... (e.g. user data is never logged)

## 7. Edge cases and errors
- Empty / invalid input: ...
- Unauthenticated / unauthorised access: ...
- External service timeout: ...

## 8. When unsure
The agent decides how (naming, internal structure, test fixtures) and stops on any what (behaviour, data, scope) this spec does not answer.
- Stop and ask (optional): <risky "how" cases as conditions, e.g. "a migration on a large table is needed", "another team's module must change", "a new dependency is needed">
