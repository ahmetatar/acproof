# Example run: orders-api

Written by `node test/example/build.mjs`: a small Node HTTP API built feature by feature with the workflow. Every
acproof output below is real. The script plays three roles, named above each command: the **agent** (its files are fixed
text in the script), the **human** (approve, sign-off, merge) and the **evaluator** (its verdicts are fixed text in
the script; in Claude Code the evaluator agent writes them after driving the API). The finished project is in
[orders-api/](orders-api/).

## 1. Set up

An empty Node project (package.json only). The agent sets the workflow up.

_agent:_

```console
$ acproof init
Created:
  .acproof/config.json
  docs/features/PLAN.md
  docs/features/REFERENCES.md
  .github/workflows/ci.acproof.yml

Next:
  1. Put your build, lint and unit test commands in "gates" in .acproof/config.json, and the folders holding the tests in "testRoots".
  2. Fill docs/features/REFERENCES.md (how to build and exercise the product). Screens, a design system: acproof ext list.
  3. Fill the TODO in .github/workflows/ci.acproof.yml (what the gates and AC tests need), set --rerun and --regression to the AC types
     CI can run, and make it a required check. With CI of your own, move its steps there instead:
     acproof check --rerun <types> --regression <types>, with the full git history (fetch-depth: 0);
     install: npm install -g acproof, then what acproof ext packages names.
[exit 0]
```

_agent writes:_ `.acproof/config.json`

_agent:_

```console
$ git add -A && git commit -qm "Set up acproof" && git log --oneline -1
3ee5255 Set up acproof
```

## 2. Plan

The agent writes PLAN.md from what the human asked for; acproof derives the build order.

_agent writes:_ `docs/features/PLAN.md`

_agent:_

```console
$ acproof plan
#  PHASE  FEATURE       STATE    READ ON  DEPENDS ON
1  0      orders        no-spec  main     —
2  1      create-order  no-spec  main     orders
[exit 0]
```

_agent:_

```console
$ git add -A && git commit -qm "Plan: orders, create-order" && git log --oneline -1
c6ab0d0 Plan: orders, create-order
```

_agent:_

```console
$ acproof next
FEATURE  STATE    NEXT
orders   no-spec  write the spec: acproof new orders, then the spec skill
[exit 0]
```

## orders: spec

On its own branch: the spec, with its ACs, and one test per AC, written before the code.

_agent:_

```console
$ acproof new orders
Created from the base and switched to feature/orders.
Created docs/features/orders/spec.md, docs/features/orders/tasks.md and docs/features/orders/progress.md.
Fill the spec (its format: acproof card spec) and write the AC tests, then: acproof lint orders
[exit 0]
```

_agent writes:_ `docs/features/orders/spec.md`, `docs/features/orders/tasks.md`, `tests/helpers.js`, `tests/acceptance/orders/find.test.js`, `tests/acceptance/orders/not-found.test.js`

_agent:_

```console
$ acproof lint orders
Clean (1 feature).
[exit 0]
```

## orders: approve

The human reads the spec and approves it. acproof runs every AC test: each must fail before the code exists. Then the spec and tests are locked.

_human (in Claude Code: /acproof:approve):_

```console
$ acproof approve orders
Running AC-01: node --test tests/acceptance/orders/find.test.js
    …
    ✖ tests/acceptance/orders/find.test.js (62.104541ms)
    ℹ tests 1
    ℹ suites 0
    ℹ pass 0
    ℹ fail 1
    ℹ cancelled 0
    ℹ skipped 0
    ℹ todo 0
    ℹ duration_ms 66.640458
    
    ✖ failing tests:
    
    test at tests/acceptance/orders/find.test.js:1:1
    ✖ tests/acceptance/orders/find.test.js (62.104541ms)
      'test failed'
→ exit 1

Running AC-02: node --test tests/acceptance/orders/not-found.test.js
    …
    ✖ tests/acceptance/orders/not-found.test.js (57.583667ms)
    ℹ tests 1
    ℹ suites 0
    ℹ pass 0
    ℹ fail 1
    ℹ cancelled 0
    ℹ skipped 0
    ℹ todo 0
    ℹ duration_ms 62.089041
    
    ✖ failing tests:
    
    test at tests/acceptance/orders/not-found.test.js:1:1
    ✖ tests/acceptance/orders/not-found.test.js (57.583667ms)
      'test failed'
→ exit 1

  gate  ok    node --test "tests/*.test.js"
Approved orders: 3 files locked in docs/features/orders/lock.json; test roots recorded: tests.
Committed the spec, lock.json and the test roots as approved in 5c99226e0230.
[exit 0]
```

## orders: build

The agent writes the code until the locked tests pass, then commits.

_agent:_

```console
$ acproof start orders
On feature/orders.
orders: APPROVED
Next: implement, then acproof verify orders
[exit 0]
```

_agent writes:_ `src/app.js`, `src/server.js`

_agent:_

```console
$ git add -A && git commit -qm "orders: implement" && git log --oneline -1
3360609 orders: implement
```

_agent:_

```console
$ acproof gates orders
  gate  ok    node --test "tests/*.test.js"
  orders has no report yet: no AC tests to re-run.
All passed.
[exit 0]
```

## orders: verify

acproof runs the gates and every AC test on this commit and writes the report. Exit 1: the evaluator has not judged yet.

_agent:_

```console
$ acproof verify orders
Verifying orders at 336060900fd8
  gate  ok    node --test "tests/*.test.js"
  test  ok    AC-01  node --test tests/acceptance/orders/find.test.js
  test  ok    AC-02  node --test tests/acceptance/orders/not-found.test.js
  pending     AC-01  waiting for the evaluator
  pending     AC-02  waiting for the evaluator

orders: unevaluated
  - the tests pass; the evaluator has not judged the ACs yet
Report: docs/features/orders/report.md.
Next: start the acproof:evaluator agent with "Evaluate orders". Do not judge it yourself.
Not done: unevaluated.
[exit 1]
```

_evaluator (in Claude Code: the evaluator agent, after driving the API):_

```console
$ acproof judge orders <<'EOF'
{
  "verdicts": [
    {
      "ac": "AC-01",
      "verdict": "pass",
      "reason": "Started the server, GET /orders/1001 returned 200 with the order as JSON; the test asserts the full body."
    },
    {
      "ac": "AC-02",
      "verdict": "pass",
      "reason": "GET /orders/9999 returned 404 with { \"error\": \"order not found\" }, the test checks status and body."
    }
  ]
}
EOF
  pass        AC-01  Started the server, GET /orders/1001 returned 200 with the order as JSON; the test asserts the full body.
  pass        AC-02  GET /orders/9999 returned 404 with { "error": "order not found" }, the test checks status and body.

orders: done
[exit 0]
```

_agent:_

```console
$ acproof status orders
orders: DONE
[exit 0]
```

_agent writes:_ `docs/features/orders/tasks.md`, `docs/features/orders/progress.md`

_agent:_

```console
$ acproof lint orders
Clean (1 feature).
[exit 0]
```

_agent:_

```console
$ git add -A && git commit -qm "orders: verified" && git log --oneline -1
3d51ca5 orders: verified
```

## orders: CI and merge

CI runs acproof check on the PR; the human reviews and merges.

_CI:_

```console
$ acproof check
Approvals in this branch (confirm each was a human's; review them in the PR):
  - orders: docs/features/orders/lock.json changed in 5c99226e0230 "Approve orders" together with code
acproof check: no .acproof/allowed_signers on main, so approvals are not checked for signatures.
Evaluator runs in this branch, oldest first (the last one counts; confirm the verdicts match what the app does):
  - orders: committed in 3d51ca537bf2, for code 336060900fd8: AC-01 pass, AC-02 pass
acproof check: 1 locked feature intact.
[exit 0]
```

_human (on GitHub: merge the PR):_

```console
$ git checkout -q main && git merge -q --no-ff feature/orders -m "Merge feature/orders" && git log --oneline -1
5f98694 Merge feature/orders
```

_agent:_

```console
$ acproof plan
#  PHASE  FEATURE       STATE    READ ON         DEPENDS ON
1  0      orders        done     feature/orders  —
2  1      create-order  no-spec  main            orders
[exit 0]
```

## create-order: spec

On its own branch: the spec, with its ACs, and one test per AC, written before the code.

_agent:_

```console
$ acproof new create-order
Created from the base and switched to feature/create-order.
Created docs/features/create-order/spec.md, docs/features/create-order/tasks.md and docs/features/create-order/progress.md.
Fill the spec (its format: acproof card spec) and write the AC tests, then: acproof lint create-order
[exit 0]
```

_agent writes:_ `docs/features/create-order/spec.md`, `docs/features/create-order/tasks.md`, `tests/helpers.js`, `tests/acceptance/create-order/create.test.js`, `tests/acceptance/create-order/invalid.test.js`

_agent:_

```console
$ acproof lint create-order
Clean (1 feature).
[exit 0]
```

## create-order: approve

The human reads the spec and approves it. acproof runs every AC test: each must fail before the code exists. Then the spec and tests are locked.

_human (in Claude Code: /acproof:approve):_

```console
$ acproof approve create-order
Running AC-01: node --test tests/acceptance/create-order/create.test.js
    …
      AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
      
      404 !== 201
      
          at TestContext.<anonymous> (file://orders-api/tests/acceptance/create-order/create.test.js:9:12)
          at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
          at async Test.run (node:internal/test_runner/test:1409:7)
          at async startSubtestAfterBootstrap (node:internal/test_runner/harness:387:3) {
        generatedMessage: true,
        code: 'ERR_ASSERTION',
        actual: 404,
        expected: 201,
        operator: 'strictEqual',
        diff: 'simple'
      }
→ exit 1

Running AC-02: node --test tests/acceptance/create-order/invalid.test.js
    …
      AssertionError [ERR_ASSERTION]: {"total":-5}
      
      404 !== 400
      
          at TestContext.<anonymous> (file://orders-api/tests/acceptance/create-order/invalid.test.js:10:14)
          at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
          at async Test.run (node:internal/test_runner/test:1409:7)
          at async startSubtestAfterBootstrap (node:internal/test_runner/harness:387:3) {
        generatedMessage: false,
        code: 'ERR_ASSERTION',
        actual: 404,
        expected: 400,
        operator: 'strictEqual',
        diff: 'simple'
      }
→ exit 1

  gate  ok    node --test "tests/*.test.js"
Approved create-order: 3 files locked in docs/features/create-order/lock.json; test roots recorded: tests.
Committed the spec, lock.json and the test roots as approved in 47c8c5af5b16.
[exit 0]
```

## create-order: build

The agent writes the code until the locked tests pass, then commits.

_agent:_

```console
$ acproof start create-order
On feature/create-order.
create-order: APPROVED
Next: implement, then acproof verify create-order
[exit 0]
```

_agent writes:_ `src/app.js`

_agent:_

```console
$ git add -A && git commit -qm "create-order: implement" && git log --oneline -1
d6d04e8 create-order: implement
```

_agent:_

```console
$ acproof gates create-order
  gate  ok    node --test "tests/*.test.js"
  create-order has no report yet: no AC tests to re-run.
  regr  ok    orders AC-01  node --test tests/acceptance/orders/find.test.js
  regr  ok    orders AC-02  node --test tests/acceptance/orders/not-found.test.js
All passed.
[exit 0]
```

## create-order: verify

acproof runs the gates and every AC test on this commit and writes the report. Exit 1: the evaluator has not judged yet.

_agent:_

```console
$ acproof verify create-order
Verifying create-order at d6d04e8c24f5
  gate  ok    node --test "tests/*.test.js"
  test  ok    AC-01  node --test tests/acceptance/create-order/create.test.js
  test  ok    AC-02  node --test tests/acceptance/create-order/invalid.test.js
  regr  ok    orders AC-01  node --test tests/acceptance/orders/find.test.js
  regr  ok    orders AC-02  node --test tests/acceptance/orders/not-found.test.js
  pending     AC-01  waiting for the evaluator
  pending     AC-02  waiting for the evaluator
  pending     AC-03  waiting for the evaluator

create-order: unevaluated
  - the tests pass; the evaluator has not judged the ACs yet
Report: docs/features/create-order/report.md.
Next: start the acproof:evaluator agent with "Evaluate create-order". Do not judge it yourself.
Not done: unevaluated.
[exit 1]
```

_evaluator (in Claude Code: the evaluator agent, after driving the API):_

```console
$ acproof judge create-order <<'EOF'
{
  "verdicts": [
    {
      "ac": "AC-01",
      "verdict": "pass",
      "reason": "POST /orders { \"total\": 19.9 } returned 201 with id \"1\"; GET /orders/1 returned the same order."
    },
    {
      "ac": "AC-02",
      "verdict": "pass",
      "reason": "A negative total, a string total and a non-JSON body each returned 400 with the error from the contract."
    },
    {
      "ac": "AC-03",
      "verdict": "needs-human",
      "reason": "The log lines are there (\"POST /orders 201\"); whether they are readable for on-call is a human judgement."
    }
  ]
}
EOF
  pass        AC-01  POST /orders { "total": 19.9 } returned 201 with id "1"; GET /orders/1 returned the same order.
  pass        AC-02  A negative total, a string total and a non-JSON body each returned 400 with the error from the contract.
  needs-human AC-03  The log lines are there ("POST /orders 201"); whether they are readable for on-call is a human judgement.

create-order: needs-human
  - AC-03: The log lines are there ("POST /orders 201"); whether they are readable for on-call is a human judgement.
Not done: needs-human.
[exit 2]
```

_agent:_

```console
$ acproof status create-order
create-order: NEEDS-HUMAN
  - AC-03: The log lines are there ("POST /orders 201"); whether they are readable for on-call is a human judgement.
Next: human: check the listed ACs, then acproof signoff create-order <AC>; acproof reopen create-order when an AC test must change
[exit 2]
```

_human (in Claude Code: /acproof:signoff):_

```console
$ acproof signoff create-order AC-03 --note "Ran npm start, created and read an order: two clear lines, POST /orders 201 and GET /orders/1 200."
Signed off create-order AC-03 in d4a7d49f5377. create-order: done
[exit 0]
```

_agent:_

```console
$ acproof status create-order
create-order: DONE
[exit 0]
```

_agent writes:_ `docs/features/create-order/tasks.md`, `docs/features/create-order/progress.md`

_agent:_

```console
$ acproof lint create-order
Clean (1 feature).
[exit 0]
```

_agent:_

```console
$ git add -A && git commit -qm "create-order: verified" && git log --oneline -1
554fff2 create-order: verified
```

## create-order: CI and merge

CI runs acproof check on the PR; the human reviews and merges.

_CI:_

```console
$ acproof check
Approvals in this branch (confirm each was a human's; review them in the PR):
  - create-order: docs/features/create-order/lock.json changed in 47c8c5af5b16 "Approve create-order"
acproof check: no .acproof/allowed_signers on main, so approvals are not checked for signatures.
Evaluator runs in this branch, oldest first (the last one counts; confirm the verdicts match what the app does):
  - create-order: committed in d4a7d49f5377, for code d6d04e8c24f5: AC-01 pass, AC-02 pass, AC-03 needs-human (The log lines are there ("POST /orders 201"); whether they are readable for on-call is a human judgement.)
acproof check: 2 locked features intact.
[exit 0]
```

_human (on GitHub: merge the PR):_

```console
$ git checkout -q main && git merge -q --no-ff feature/create-order -m "Merge feature/create-order" && git log --oneline -1
d165443 Merge feature/create-order
```

_agent:_

```console
$ acproof plan
#  PHASE  FEATURE       STATE  READ ON               DEPENDS ON
1  0      orders        done   feature/orders        —
2  1      create-order  done   feature/create-order  orders
[exit 0]
```

## Done

Both features are merged; the plan shows them done.
