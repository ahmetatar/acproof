# Verification report — create-order

<!-- Written by acproof verify. Do not edit. -->

- Commit: `83f379fba649396a5152ebbf1784ae324fc1461d`
- Created: 2026-12-25T12:21:32.851Z
- Evaluator: ran 2026-12-25T12:21:33.070Z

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
✔ AC-01: a valid order is created and can be read back (22.056583ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 124.29825
```

### AC-02: An invalid total is refused

**Verdict:** pass — A negative total, a string total and a non-JSON body each returned 400 with the error from the contract.

`node --test tests/acceptance/create-order/invalid.test.js` → exit 0

```
✔ AC-02: an invalid total is refused (24.377625ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 122.938834
```

### AC-03: The on-call engineer can follow requests in the log

**Verdict:** needs-human — The log lines are there ("POST /orders 201"); whether they are readable for on-call is a human judgement.

**Signed off** by Example Human on 2026-12-25T12:21:33.436Z: Ran npm start, created and read an order: two clear lines, POST /orders 201 and GET /orders/1 200.
