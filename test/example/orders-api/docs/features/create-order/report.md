# Verification report — create-order

<!-- Written by fw verify. Do not edit. -->

- Commit: `85d1ba6958171357ccf07c5a31182551336a8a01`
- Created: 2026-12-11T19:06:58.253Z
- Evaluator: ran 2026-12-11T19:06:58.378Z

## Gates

| Command | Exit |
|---|---|
| `node --test "tests/*.test.js"` | 0 |

## Test roots (as approved; the AC tests ran with these)

| Root | Object |
|---|---|
| `tests` | `22ba005c518c34c37eded1935de6a2641d65d8e6` |

## Earlier features (their AC tests, run again)

| Feature | AC | Type | Exit |
|---|---|---|---|
| orders | AC-01 | integration | 0 |
| orders | AC-02 | integration | 0 |

## Acceptance criteria

| AC | Type | Test exit | Verdict |
|---|---|---|---|
| AC-01 | integration | 0 | pass |
| AC-02 | integration | 0 | pass |
| AC-03 | manual | — | pass |

### AC-01: A valid order is created and can be read back

**Verdict:** pass — POST /orders { "total": 19.9 } returned 201 with id "1"; GET /orders/1 returned the same order.

`node --test tests/acceptance/create-order/create.test.js` → exit 0

```
TAP version 13
# Subtest: AC-01: a valid order is created and can be read back
ok 1 - AC-01: a valid order is created and can be read back
  ---
  duration_ms: 24.246038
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
# duration_ms 83.584644
```

### AC-02: An invalid total is refused

**Verdict:** pass — A negative total, a string total and a non-JSON body each returned 400 with the error from the contract.

`node --test tests/acceptance/create-order/invalid.test.js` → exit 0

```
TAP version 13
# Subtest: AC-02: an invalid total is refused
ok 1 - AC-02: an invalid total is refused
  ---
  duration_ms: 26.626685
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
# duration_ms 126.466578
```

### AC-03: The on-call engineer can follow requests in the log

**Verdict:** needs-human — The log lines are there ("POST /orders 201"); whether they are readable for on-call is a human judgement.

**Signed off** by Example Human on 2026-12-11T19:06:58.603Z: Ran npm start, created and read an order: two clear lines, POST /orders 201 and GET /orders/1 200.
