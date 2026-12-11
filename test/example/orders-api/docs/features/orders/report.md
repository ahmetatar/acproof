# Verification report — orders

<!-- Written by fw verify. Do not edit. -->

- Commit: `3621ff0c86a47b569acc2f1358af57a165e0b3a5`
- Created: 2026-12-11T13:38:00.608Z
- Evaluator: ran 2026-12-11T13:38:00.694Z

## Gates

| Command | Exit |
|---|---|
| `node --test "tests/**/*.test.js"` | 0 |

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
TAP version 13
# Subtest: AC-01: staff get an order by its id
ok 1 - AC-01: staff get an order by its id
  ---
  duration_ms: 25.134703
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
# duration_ms 95.097747
```

### AC-02: An unknown id is a 404

**Verdict:** pass — GET /orders/9999 returned 404 with { "error": "order not found" }, the test checks status and body.

`node --test tests/orders/not-found.test.js` → exit 0

```
TAP version 13
# Subtest: AC-02: an unknown id is a 404
ok 1 - AC-02: an unknown id is a 404
  ---
  duration_ms: 27.372651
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
# duration_ms 102.163705
```
