---
id: feature-01-order-search
title: Search orders by ID
status: ready
tracker: TS-1234
owner: support-lead
approved_at: 2026-11-20
allow_test_changes:
---

<!-- LOCKED FILE: once merged, it changes only through a separate PR from a spec/<id> branch.
     A feature PR that touches it fails the PR guard. -->

## 1. Goal
When a customer gives an order number on the phone, the support team currently goes through
three screens to find the order. They need one search that opens the order summary.

## 2. Scope
- In scope: exact-match search by order ID (API + a search box in the support panel).
- Out of scope: partial match, filtering, pagination, search by customer name (feature-02).

## 3. Behaviour
```
GET /orders/search?id={id}
  200 → { id, status, createdAt, customer: { id, maskedEmail }, total }
  400 → { error: "INVALID_ID" }        (empty or wrong format)
  401 → not authenticated
  403 → authenticated without the support role
  404 → { error: "ORDER_NOT_FOUND" }
  503 → { error: "UPSTREAM_TIMEOUT" }  (repository timeout)
```
Panel: search box in the top bar → Enter → order summary card.

## 4. Acceptance criteria
| ID | Criterion | Scenario | Verification |
|----|-----------|----------|--------------|
| AC-01 | Searching a valid ID returns the order summary and shows it in the panel | acceptance/scenarios.md#ac-01 | e2e |
| AC-02 | An unknown ID returns 404 and shows "Order not found" | acceptance/scenarios.md#ac-02 | e2e |
| AC-03 | An unauthenticated request gets 401; an authenticated user without the support role gets 403 | acceptance/scenarios.md#ac-03 | integration |
| AC-04 | The response masks the email; the full email is never returned | acceptance/scenarios.md#ac-04 | property |

Gates for every task:
- [ ] `npm test` passes
- [ ] `npm run lint && npm run build` passes
- [ ] Existing tests are not deleted, skipped or weakened (enforced by the PR guard)

## 5. Context
- Related code: `src/orders/`, `web/support-panel/`
- Reference pattern: `src/customers/lookup/` (route → service → repository, same error format)

## 6. Constraints
- No new dependencies.
- The `orders` table schema does not change; the existing index on `orders.id` is enough.
- Order IDs and emails are never logged.

## 7. Edge cases and errors
- Leading/trailing whitespace is trimmed. Lowercase is upper-cased (ID format: `ORD-` + 8 digits).
- Repository timeout: 503 + `{ error: "UPSTREAM_TIMEOUT" }`.

## 8. When unsure
The agent decides how (naming, internal structure, test fixtures) and stops on any what (behaviour, data, scope) this spec does not answer.
- Stop and ask (optional): a new index or migration on the orders table is needed
