# Verification report — create-order

<!-- Written by fw verify. Do not edit. -->

- Commit: `3afea485907f72f241e116392a88228404422f7f`
- Created: 2026-12-11T13:38:03.328Z
- Evaluator: ran 2026-12-11T13:38:03.405Z

## Gates

| Command | Exit |
|---|---|
| `node --test "tests/**/*.test.js"` | 0 |

## Test roots (as approved; the AC tests ran with these)

| Root | Object |
|---|---|
| `tests` | `f22b3e387a4453c3669d97c9844c01a2e47e9bce` |

## Acceptance criteria

| AC | Type | Test exit | Verdict |
|---|---|---|---|
| AC-01 | integration | 0 | pass |
| AC-02 | integration | 0 | pass |
| AC-03 | manual | — | pass |

### AC-01: A valid order is created and can be read back

**Verdict:** pass — POST /orders { "total": 19.9 } returned 201 with id "1"; GET /orders/1 returned the same order.

`node --test tests/create-order/create.test.js` → exit 0

```
TAP version 13
# Subtest: AC-01: a valid order is created and can be read back
ok 1 - AC-01: a valid order is created and can be read back
  ---
  duration_ms: 23.024626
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
# duration_ms 79.423357
```

### AC-02: An invalid total is refused

**Verdict:** pass — A negative total, a string total and a non-JSON body each returned 400 with the error from the contract.

`node --test tests/create-order/invalid.test.js` → exit 0

```
TAP version 13
# Subtest: AC-02: an invalid total is refused
ok 1 - AC-02: an invalid total is refused
  ---
  duration_ms: 25.090782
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
# duration_ms 124.366224
```

### AC-03: The on-call engineer can follow requests in the log

**Verdict:** needs-human — The log lines are there ("POST /orders 201"); whether they are readable for on-call is a human judgement.

**Signed off** by Example Human on 2026-12-11T13:38:03.540Z: Ran npm start, created and read an order: two clear lines, POST /orders 201 and GET /orders/1 200.
