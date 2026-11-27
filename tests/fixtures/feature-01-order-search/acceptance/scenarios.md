<!-- LOCKED FILE: written and approved with the spec, BEFORE implementation.
     User-facing, executable, measurable. -->

# Acceptance scenarios — feature-01-order-search

## AC-01
- **Criterion:** Searching a valid ID returns the order summary and shows it in the panel
- **Type:** e2e
- **Preconditions:** seed `ORD-00001234` (status: SHIPPED); user role: support
- **Entry point:** `/support` panel
- **Steps:**
  1. Type ` ord-00001234 ` into the search box — selector: `[data-testid=order-search-input]`
  2. Press Enter
- **Expected:** `[data-testid=order-summary-card]` is visible with ID `ORD-00001234` and status "Shipped"
- **Evidence:** card screenshot + network `GET /orders/search?id=ORD-00001234` → 200
- **Test file:** `tests/e2e/order-search.spec.ts`

## AC-02
- **Criterion:** An unknown ID returns 404 and shows "Order not found"
- **Type:** e2e
- **Preconditions:** `ORD-99999999` does not exist; role: support
- **Entry point:** `/support` panel
- **Steps:**
  1. Search for `ORD-99999999`
- **Expected:** `[data-testid=order-search-empty]` shows "Order not found"; API returns 404 `ORDER_NOT_FOUND`
- **Evidence:** screenshot + response body
- **Test file:** `tests/e2e/order-search.spec.ts`

## AC-03
- **Criterion:** An unauthenticated request gets 401; an authenticated user without the support role gets 403
- **Type:** integration
- **Preconditions:** seed `ORD-00001234`; a user with role `customer`
- **Entry point:** `GET /orders/search?id=ORD-00001234`
- **Steps:**
  1. Call without a session
  2. Call with the `customer` user's session
- **Expected:** step 1 → 401, step 2 → 403; neither body contains order data
- **Evidence:** both status codes and bodies
- **Test file:** `src/orders/search/search.auth.test.ts`

## AC-04
- **Criterion:** The response masks the email; the full email is never returned
- **Type:** property
- **Invariant:** for every randomly generated customer email, `maskedEmail` in the response does not
  contain the original email and shows at most the first character before `@`.
- **Evidence:** property test run with seed and number of cases
- **Test file:** `src/orders/search/search.mask.property.test.ts`
