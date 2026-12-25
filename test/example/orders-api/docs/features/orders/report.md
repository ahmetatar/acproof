# Verification report — orders

<!-- Written by acproof verify. Do not edit. -->

- Commit: `36ba276d0e322cd93f0d9d0c7906bde3b59f01d0`
- Created: 2026-12-25T12:21:26.679Z
- Evaluator: ran 2026-12-25T12:21:26.923Z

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
✔ AC-01: staff get an order by its id (17.259334ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 93.939625
```

### AC-02: An unknown id is a 404

**Verdict:** pass — GET /orders/9999 returned 404 with { "error": "order not found" }, the test checks status and body.

`node --test tests/acceptance/orders/not-found.test.js` → exit 0

```
✔ AC-02: an unknown id is a 404 (16.790416ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 98.352792
```
