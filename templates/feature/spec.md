---
id: {{id}}
title: {{title}}
---

<!-- Once approved (fw approve), this file and every AC test are locked. -->

## Goal

<Who has which problem, and why it matters. The plan's scope: {{scope}}>

## Scope

- In: <...>
- Out: <...>

## Contracts

<Everything the AC tests rely on and the code must provide: routes and payloads, screens and
their accessibility identifiers / data-testid, data model, events. Tests are written before the
code, so a test may only use what this section names.>

## Test support

- Locked: <every file the AC tests rely on besides their own: runner config, helpers, fixtures, seed data; or —>

<!-- Locked with the tests at approval, so the build cannot weaken a test by changing what it imports. -->

## Edge cases and errors

- <empty or invalid input, no permission, offline, timeout ...>

## Stop and ask

<Risky "how" cases that need a human, as conditions: "a migration on a large table is needed".
May be empty. Any "what" (behaviour, data, scope) this spec does not answer is a stop too.>

## AC-01: <one observable behaviour, e.g. "Guest finds an order by its id">
- Type: e2e
- Test: `<tests/e2e/order-search.spec.ts>`
- Run: `<npx playwright test tests/e2e/order-search.spec.ts>`

Given <starting state: data, user, screen>
When <the action, through the UI or API>
Then <the visible result: text, status code, field value, stored record>
