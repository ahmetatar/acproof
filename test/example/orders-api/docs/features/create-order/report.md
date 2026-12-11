# Verification report — create-order

<!-- Written by fw verify. Do not edit. -->

- Commit: `9387904d71d49aba153b0520140b649e1c1fb3cb`
- Created: 2026-12-11T10:49:38.268Z
- Evaluator: ran 2026-12-11T10:49:38.453Z

## Gates

| Command | Exit |
|---|---|
| `node --test tests/` | 0 |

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
✔ AC-01: a valid order is created and can be read back (20.866333ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 119.416958
```

### AC-02: An invalid total is refused

**Verdict:** pass — A negative total, a string total and a non-JSON body each returned 400 with the error from the contract.

`node --test tests/create-order/invalid.test.js` → exit 0

```
✔ AC-02: an invalid total is refused (22.373333ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 119.831208
```

### AC-03: The on-call engineer can follow requests in the log

**Verdict:** needs-human — The log lines are there ("POST /orders 201"); whether they are readable for on-call is a human judgement.

**Signed off** by Example Human on 2026-12-11T10:49:38.754Z: Ran npm start, created and read an order: two clear lines, POST /orders 201 and GET /orders/1 200.
