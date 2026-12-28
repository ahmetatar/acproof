# Verification report — orders

<!-- Written by acproof verify. Do not edit. -->

- Commit: `4db4319f4831ef49ce81b4f64bb6410cbf42fd97`
- Created: 2026-12-28T05:02:54.975Z
- Evaluator: ran 2026-12-28T05:02:55.213Z

## Gates

| Command | Exit |
|---|---|
| `node --test "tests/*.test.js"` | 0 |

## Test roots (as approved; the AC tests ran with these)

| Root | Object |
|---|---|
| `tests` | `f1d30576d7eaae1e478c7ba478e7ac83ee52e093` |

## Acceptance criteria

| AC | Type | Test exit | Verdict |
|---|---|---|---|
| AC-01 | integration | 0 | pass |
| AC-02 | integration | 0 | pass |

### AC-01: Staff get an order by its id

**Verdict:** pass — Started the server, GET /orders/1001 returned 200 with the order as JSON; the test asserts the full body.

`node --test tests/acceptance/orders/find.test.js` → exit 0

```
✔ AC-01: staff get an order by its id (16.720084ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 96.494375
```

### AC-02: An unknown id is a 404

**Verdict:** pass — GET /orders/9999 returned 404 with { "error": "order not found" }, the test checks status and body.

`node --test tests/acceptance/orders/not-found.test.js` → exit 0

```
✔ AC-02: an unknown id is a 404 (16.042333ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 84.601417
```
