# Verification report — orders

<!-- Written by fw verify. Do not edit. -->

- Commit: `8a20ab0d9342a0d38443de2ab518aab0c6bd33fe`
- Created: 2026-12-11T19:06:55.194Z
- Evaluator: ran 2026-12-11T19:06:55.333Z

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
TAP version 13
# Subtest: AC-01: staff get an order by its id
ok 1 - AC-01: staff get an order by its id
  ---
  duration_ms: 24.201399
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 82.798616
```

### AC-02: An unknown id is a 404

**Verdict:** pass — GET /orders/9999 returned 404 with { "error": "order not found" }, the test checks status and body.

`node --test tests/acceptance/orders/not-found.test.js` → exit 0

```
TAP version 13
# Subtest: AC-02: an unknown id is a 404
ok 1 - AC-02: an unknown id is a 404
  ---
  duration_ms: 19.182056
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 75.772244
```
