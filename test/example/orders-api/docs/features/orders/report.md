# Verification report — orders

<!-- Written by fw verify. Do not edit. -->

- Commit: `5437c8b86389a882ab968428b57ff5d45d3bf761`
- Created: 2026-12-11T10:49:35.136Z
- Evaluator: ran 2026-12-11T10:49:35.314Z

## Gates

| Command | Exit |
|---|---|
| `node --test tests/` | 0 |

## Test roots (as approved; the AC tests ran with these)

| Root | Object |
|---|---|
| `tests` | `a3a2eefa9282a412b1d2ee48b01b455f0324d3ae` |

## Acceptance criteria

| AC | Type | Test exit | Verdict |
|---|---|---|---|
| AC-01 | integration | 0 | pass |
| AC-02 | integration | 0 | pass |

### AC-01: Staff get an order by its id

**Verdict:** pass — Started the server, GET /orders/1001 returned 200 with the order as JSON; the test asserts the full body.

`node --test tests/orders/find.test.js` → exit 0

```
✔ AC-01: staff get an order by its id (17.443ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 100.227625
```

### AC-02: An unknown id is a 404

**Verdict:** pass — GET /orders/9999 returned 404 with { "error": "order not found" }, the test checks status and body.

`node --test tests/orders/not-found.test.js` → exit 0

```
✔ AC-02: an unknown id is a 404 (17.209125ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 106.416209
```
