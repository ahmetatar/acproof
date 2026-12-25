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

## Assumptions

<!-- Every choice in this spec the human did not state: a default, a limit, a rounding, an error text, an order, how a
     word was read. One bullet each: the choice, what else it could be, and the ACs it decides. The human reads this
     first, and approving the spec accepts them. Write — when there are none. -->

## Acceptance criteria

<!-- One ### entry per observable behaviour, e.g.

### `AC-01` Guest finds an order by its id

- **Type:** `e2e`
- **Tests:** `tests/e2e/order-search.spec.ts`
- **Run:** `npx playwright test tests/e2e/order-search.spec.ts`

**Given** the starting state: data, user, screen

**When** the action, through the UI or API

**Then** the visible result: text, status code, field value, stored record

A rule that must hold for many inputs or orders of events is one AC with two more fields after Run (a property AC):

- **Inputs:** what the test generates, with its limits: `1 to 30 documents with 3 different ids, in any order`
- **Examples:** two or three, with their results: `A, B, A leaves 2 drafts; A, A, A leaves 1`
-->
