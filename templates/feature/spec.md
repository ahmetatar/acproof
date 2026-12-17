# {{title}}

<!-- The format: acproof card spec. Once approved (acproof approve), this file and every AC test are locked. -->

## Goal

<!-- Who has which problem, and why it matters. The plan's scope: {{scope}} -->

## Scope

- **In:**
- **Out:**

## Contracts

<!-- Everything the AC tests rely on and the code must provide: routes and payloads, screens and their
     accessibility identifiers / data-testid, data model, events. Tests are written before the code, so a test may
     only use what this section names. -->

## Edge cases and errors

<!-- Empty or invalid input, no permission, offline, timeout ... Write — when none apply. -->

## Stop and ask

<!-- Risky "how" cases that need a human, as conditions: "a migration on a large table is needed". Write — when
     there are none. Any "what" (behaviour, data, scope) this spec does not answer is a stop too. -->

## Acceptance criteria

<!-- One ### entry per observable behaviour, e.g.

### `AC-01` Guest finds an order by its id

- **Type:** `e2e`
- **Tests:** `tests/e2e/order-search.spec.ts`
- **Run:** `npx playwright test tests/e2e/order-search.spec.ts`

**Given** the starting state: data, user, screen

**When** the action, through the UI or API

**Then** the visible result: text, status code, field value, stored record
-->
