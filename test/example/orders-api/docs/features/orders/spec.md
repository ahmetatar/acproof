# Look up an order

## Goal

Support staff look up an order by its id to answer a customer. The plan's scope: GET /orders/:id returns the order,
404 for an unknown id.

## Scope

- **In:** GET /orders/:id for one order.
- **Out:** listing or searching orders, authentication.

## Contracts

- `GET /orders/:id` → 200, `{ "id": "1001", "status": "shipped", "total": 42.5 }` (`Content-Type: application/json`).
- Unknown id → 404, `{ "error": "order not found" }`.
- `createApp({ orders, log })` in `src/app.js` returns a Node `http.Server`; `orders` is the starting list.

## Edge cases and errors

- An id that does not exist: 404, never 500.

## Stop and ask

—

## Acceptance criteria

### `AC-01` Staff get an order by its id

- **Type:** `integration`
- **Tests:** `tests/acceptance/orders/find.test.js`
- **Run:** `node --test tests/acceptance/orders/find.test.js`

**Given** order 1001 exists with status "shipped" and total 42.5

**When** a client sends GET /orders/1001

**Then** the response is 200 with { "id": "1001", "status": "shipped", "total": 42.5 }

### `AC-02` An unknown id is a 404

- **Type:** `integration`
- **Tests:** `tests/acceptance/orders/not-found.test.js`
- **Run:** `node --test tests/acceptance/orders/not-found.test.js`

**Given** no order 9999 exists

**When** a client sends GET /orders/9999

**Then** the response is 404 with { "error": "order not found" }
