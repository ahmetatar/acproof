---
status: ready
owner: product-lead
approved_at: 2026-11-26
---

# Plan

## Intent coverage

| Intent (quoted) | Feature |
|-----------------|---------|
| "support staff find an order by its ID" | feature-01-order-search |
| "export the orders they found as CSV" | feature-02-order-export |
| "Every export is written to an audit log" | feature-05-audit-log, feature-02-order-export |
| "Customer-facing order tracking comes later" | out of scope: the intent defers it |

## Open questions
- —

## Stack
- **Runtime:** TypeScript on Node.js 22
- **Web / API:** Express, React
- **Data:** PostgreSQL
- **Tests:** Jest, Playwright
- **Gates:** `npm test`; `npm run lint && npm run build`
- **Foundation:** —

## feature-01-order-search: Search orders by ID
- **Depends on:** —
- **Scope:** support panel search box and `GET /orders/search`
- **Provides:** `GET /orders/search` (feature-01-order-search spec, section 3)
- **Uses:** —

## feature-02-order-export: Export found orders as CSV
- **Depends on:** feature-01-order-search
- **Scope:** CSV export of the search result
- **Provides:** `order.exported` event
- **Uses:** feature-01-order-search: `GET /orders/search`

## feature-05-audit-log: Audit log of exports
- **Depends on:** feature-02-order-export
- **Scope:** store every `order.exported` event, read-only list for admins
- **Provides:** —
- **Uses:** feature-02-order-export: `order.exported`
