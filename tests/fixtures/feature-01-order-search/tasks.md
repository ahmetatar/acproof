<!-- LOCKED FILE: written with the spec, before implementation. Progress goes to progress.md. -->

# Tasks — feature-01-order-search

Each task is a small vertical slice. The agent takes a task only when every task in
"Depends on" is `verified` in progress.md.

## T-01: Skeleton — route + service + repository, one passing test
- **Depends on:** —
- **Area:** `src/orders/search/*`
- **Covers AC:** —
- **Verify:** `npm test -- orders/search`
- **Out of scope:** UI, authorisation

## T-02: API behaviour (200/400/404/503, trim + upper-case, masked email)
- **Depends on:** T-01
- **Area:** `src/orders/search/*`
- **Covers AC:** AC-02 (API part), AC-04
- **Verify:** `npm test -- orders/search`
- **Out of scope:** UI

## T-03: Authorisation (401 unauthenticated, 403 without support role)
- **Depends on:** T-01
- **Area:** `src/orders/search/*`, `src/auth/` (read only)
- **Covers AC:** AC-03
- **Verify:** `npm test -- orders/search`
- **Out of scope:** defining new roles

## T-04: Support panel search box + summary card
- **Depends on:** T-02, T-03
- **Area:** `web/support-panel/*`
- **Covers AC:** AC-01, AC-02
- **Verify:** `npm run test:e2e -- order-search`
- **Out of scope:** partial match, suggestion list
