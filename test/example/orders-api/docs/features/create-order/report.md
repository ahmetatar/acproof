# Verification report — create-order

<!-- Written by acproof verify. Do not edit. -->

- Commit: `58dce35d97909831b011ad4b50200534a4efc98c`
- Created: 2026-12-17T16:34:21.874Z
- Evaluator: ran 2026-12-17T16:34:22.099Z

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
✔ AC-01: a valid order is created and can be read back (19.728541ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 120.726875
```

### AC-02: An invalid total is refused

**Verdict:** pass — A negative total, a string total and a non-JSON body each returned 400 with the error from the contract.

`node --test tests/acceptance/create-order/invalid.test.js` → exit 0

```
✔ AC-02: an invalid total is refused (21.815791ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 116.307625
```

### AC-03: The on-call engineer can follow requests in the log

**Verdict:** needs-human — The log lines are there ("POST /orders 201"); whether they are readable for on-call is a human judgement.

**Signed off** by Example Human on 2026-12-17T16:34:22.451Z: Ran npm start, created and read an order: two clear lines, POST /orders 201 and GET /orders/1 200.
