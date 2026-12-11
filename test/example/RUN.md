# Example run: orders-api

Written by `node test/example/build.mjs`: a small Node HTTP API built feature by feature with the workflow. Every
fw output below is real. The script plays three roles, named above each command: the **agent** (its files are fixed
text in the script), the **human** (approve, sign-off, merge) and the **evaluator** (its verdicts are fixed text in
the script; in Claude Code the evaluator agent writes them after driving the API). The finished project is in
[orders-api/](orders-api/).

## 1. Set up

An empty Node project (package.json only). The agent sets the workflow up.

_agent:_

```console
$ fw init
Created:
  .feature-workflow/config.json
  docs/features/PLAN.md
  docs/features/REFERENCES.md
  .github/workflows/ci.fw.yml

Next:
  1. Put your build, lint and unit test commands in "gates" in .feature-workflow/config.json, and the folders holding the tests in "testRoots".
  2. Fill docs/features/REFERENCES.md (how to build, start, drive and stop the app).
  3. Fill the TODO in .github/workflows/ci.fw.yml (what the gates and AC tests need), set --rerun and --regression to the AC types
     CI can run, and make it a required check. With CI of your own, move its steps there instead:
     fw check --rerun <types> --regression <types>, with the full git history (fetch-depth: 0);
     install: npm install -g github:ahmetatar/feature-workflow.
[exit 0]
```

_agent writes:_ `.feature-workflow/config.json`

_agent:_

```console
$ git add -A && git commit -qm "Set up the feature workflow" && git log --oneline -1
d67956f Set up the feature workflow
```

## 2. Plan

The agent writes PLAN.md from what the human asked for; fw derives the build order.

_agent writes:_ `docs/features/PLAN.md`

_agent:_

```console
$ fw plan
#  FEATURE       STATE    DEPENDS ON
1  orders        no-spec  —
2  create-order  no-spec  orders
[exit 0]
```

_agent:_

```console
$ git add -A && git commit -qm "Plan: orders, create-order" && git log --oneline -1
cd99ae0 Plan: orders, create-order
```

_agent:_

```console
$ fw next
FEATURE  STATE    NEXT
orders   no-spec  write the spec: fw new orders, then the spec skill
[exit 0]
```

## orders: spec

On its own branch: the spec, with its ACs, and one test per AC, written before the code.

_agent:_

```console
$ fw new orders
Created from the base and switched to feature/orders.
Created docs/features/orders/spec.md, docs/features/orders/tasks.md and docs/features/orders/progress.md.
Fill the spec (its format: fw card spec) and write the AC tests, then: fw lint orders
[exit 0]
```

_agent writes:_ `docs/features/orders/spec.md`, `docs/features/orders/tasks.md`, `tests/helpers.js`, `tests/acceptance/orders/find.test.js`, `tests/acceptance/orders/not-found.test.js`

_agent:_

```console
$ fw lint orders
Clean (1 feature).
[exit 0]
```

## orders: approve

The human reads the spec and approves it. fw runs every AC test: each must fail before the code exists. Then the spec and tests are locked.

_human (in Claude Code: /feature-workflow:approve):_

```console
$ fw approve orders
Running AC-01: node --test tests/acceptance/orders/find.test.js
    …
      failureType: 'testCodeFailure'
      exitCode: 1
      signal: ~
      error: 'test failed'
      code: 'ERR_TEST_FAILURE'
      ...
    1..1
    # tests 1
    # suites 0
    # pass 0
    # fail 1
    # cancelled 0
    # skipped 0
    # todo 0
    # duration_ms 45.195842
→ exit 1

Running AC-02: node --test tests/acceptance/orders/not-found.test.js
    …
      failureType: 'testCodeFailure'
      exitCode: 1
      signal: ~
      error: 'test failed'
      code: 'ERR_TEST_FAILURE'
      ...
    1..1
    # tests 1
    # suites 0
    # pass 0
    # fail 1
    # cancelled 0
    # skipped 0
    # todo 0
    # duration_ms 44.226447
→ exit 1

  gate  ok    node --test "tests/*.test.js"
Approved orders: 3 files locked in docs/features/orders/lock.json; test roots recorded: tests.
Committed the spec, lock.json and the test roots as approved in ccf2bdf8a08b.
[exit 0]
```

## orders: build

The agent writes the code until the locked tests pass, then commits.

_agent:_

```console
$ fw start orders
On feature/orders.
orders: APPROVED
Next: implement, then fw verify orders
[exit 0]
```

_agent writes:_ `src/app.js`, `src/server.js`

_agent:_

```console
$ git add -A && git commit -qm "orders: implement" && git log --oneline -1
e693591 orders: implement
```

_agent:_

```console
$ fw gates orders
  gate  ok    node --test "tests/*.test.js"
  orders has no report yet: no AC tests to re-run.
All passed.
[exit 0]
```

## orders: verify

fw runs the gates and every AC test on this commit and writes the report. Exit 1: the evaluator has not judged yet.

_agent:_

```console
$ fw verify orders
Verifying orders at e6935917341f
  gate  ok    node --test "tests/*.test.js"
  test  ok    AC-01  node --test tests/acceptance/orders/find.test.js
  test  ok    AC-02  node --test tests/acceptance/orders/not-found.test.js
  pending     AC-01  waiting for the evaluator
  pending     AC-02  waiting for the evaluator

orders: unevaluated
  - the tests pass; the evaluator has not judged the ACs yet
Report: docs/features/orders/report.md.
Next: start the feature-workflow:evaluator agent with "Evaluate orders". Do not judge it yourself.
Not done: unevaluated.
[exit 1]
```

_evaluator (in Claude Code: the evaluator agent, after driving the API):_

```console
$ fw judge orders <<'EOF'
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
$ fw status orders
orders: DONE
[exit 0]
```

_agent writes:_ `docs/features/orders/tasks.md`, `docs/features/orders/progress.md`

_agent:_

```console
$ fw lint orders
Clean (1 feature).
[exit 0]
```

_agent:_

```console
$ git add -A && git commit -qm "orders: verified" && git log --oneline -1
981f86a orders: verified
```

## orders: CI and merge

CI runs fw check on the PR; the human reviews and merges.

_CI:_

```console
$ fw check
Approvals in this branch (confirm each was a human's; review them in the PR):
  - orders: docs/features/orders/lock.json changed in ccf2bdf8a08b "Approve orders" together with code
fw check: no .feature-workflow/allowed_signers on main, so approvals are not checked for signatures.
Evaluator runs in this branch, oldest first (the last one counts; confirm the verdicts match what the app does):
  - orders: committed in 981f86a154cc, for code e6935917341f: AC-01 pass, AC-02 pass
fw check: 1 locked feature intact.
[exit 0]
```

_human (on GitHub: merge the PR):_

```console
$ git checkout -q main && git merge -q --no-ff feature/orders -m "Merge feature/orders" && git log --oneline -1
be8d12e Merge feature/orders
```

_agent:_

```console
$ fw plan
#  FEATURE       STATE    DEPENDS ON
1  orders        done     —
2  create-order  no-spec  orders
[exit 0]
```

## create-order: spec

On its own branch: the spec, with its ACs, and one test per AC, written before the code.

_agent:_

```console
$ fw new create-order
Created from the base and switched to feature/create-order.
Created docs/features/create-order/spec.md, docs/features/create-order/tasks.md and docs/features/create-order/progress.md.
Fill the spec (its format: fw card spec) and write the AC tests, then: fw lint create-order
[exit 0]
```

_agent writes:_ `docs/features/create-order/spec.md`, `docs/features/create-order/tasks.md`, `tests/helpers.js`, `tests/acceptance/create-order/create.test.js`, `tests/acceptance/create-order/invalid.test.js`

_agent:_

```console
$ fw lint create-order
Clean (1 feature).
[exit 0]
```

## create-order: approve

The human reads the spec and approves it. fw runs every AC test: each must fail before the code exists. Then the spec and tests are locked.

_human (in Claude Code: /feature-workflow:approve):_

```console
$ fw approve create-order
Running AC-01: node --test tests/acceptance/create-order/create.test.js
    …
      stack: |-
        TestContext.<anonymous> (file://orders-api/tests/acceptance/create-order/create.test.js:9:12)
        process.processTicksAndRejections (node:internal/process/task_queues:103:5)
        async Test.run (node:internal/test_runner/test:1054:7)
        async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
      ...
    1..1
    # tests 1
    # suites 0
    # pass 0
    # fail 1
    # cancelled 0
    # skipped 0
    # todo 0
    # duration_ms 79.624922
→ exit 1

Running AC-02: node --test tests/acceptance/create-order/invalid.test.js
    …
      stack: |-
        TestContext.<anonymous> (file://orders-api/tests/acceptance/create-order/invalid.test.js:10:14)
        process.processTicksAndRejections (node:internal/process/task_queues:103:5)
        async Test.run (node:internal/test_runner/test:1054:7)
        async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
      ...
    1..1
    # tests 1
    # suites 0
    # pass 0
    # fail 1
    # cancelled 0
    # skipped 0
    # todo 0
    # duration_ms 79.849597
→ exit 1

  gate  ok    node --test "tests/*.test.js"
Approved create-order: 3 files locked in docs/features/create-order/lock.json; test roots recorded: tests.
Committed the spec, lock.json and the test roots as approved in 1a71a31e5cbb.
[exit 0]
```

## create-order: build

The agent writes the code until the locked tests pass, then commits.

_agent:_

```console
$ fw start create-order
On feature/create-order.
create-order: APPROVED
Next: implement, then fw verify create-order
[exit 0]
```

_agent writes:_ `src/app.js`

_agent:_

```console
$ git add -A && git commit -qm "create-order: implement" && git log --oneline -1
7668cea create-order: implement
```

_agent:_

```console
$ fw gates create-order
  gate  ok    node --test "tests/*.test.js"
  create-order has no report yet: no AC tests to re-run.
  regr  ok    orders AC-01  node --test tests/acceptance/orders/find.test.js
  regr  ok    orders AC-02  node --test tests/acceptance/orders/not-found.test.js
All passed.
[exit 0]
```

## create-order: verify

fw runs the gates and every AC test on this commit and writes the report. Exit 1: the evaluator has not judged yet.

_agent:_

```console
$ fw verify create-order
Verifying create-order at 7668cea5abaf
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
Next: start the feature-workflow:evaluator agent with "Evaluate create-order". Do not judge it yourself.
Not done: unevaluated.
[exit 1]
```

_evaluator (in Claude Code: the evaluator agent, after driving the API):_

```console
$ fw judge create-order <<'EOF'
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
$ fw status create-order
create-order: NEEDS-HUMAN
  - AC-03: The log lines are there ("POST /orders 201"); whether they are readable for on-call is a human judgement.
Next: human: check the listed ACs, then fw signoff create-order <AC>
[exit 2]
```

_human (in Claude Code: /feature-workflow:signoff):_

```console
$ fw signoff create-order AC-03 --note "Ran npm start, created and read an order: two clear lines, POST /orders 201 and GET /orders/1 200."
Signed off create-order AC-03 in de539ea31ff4. create-order: done
[exit 0]
```

_agent:_

```console
$ fw status create-order
create-order: DONE
[exit 0]
```

_agent writes:_ `docs/features/create-order/tasks.md`, `docs/features/create-order/progress.md`

_agent:_

```console
$ fw lint create-order
Clean (1 feature).
[exit 0]
```

_agent:_

```console
$ git add -A && git commit -qm "create-order: verified" && git log --oneline -1
b56793e create-order: verified
```

## create-order: CI and merge

CI runs fw check on the PR; the human reviews and merges.

_CI:_

```console
$ fw check
Approvals in this branch (confirm each was a human's; review them in the PR):
  - create-order: docs/features/create-order/lock.json changed in 1a71a31e5cbb "Approve create-order"
fw check: no .feature-workflow/allowed_signers on main, so approvals are not checked for signatures.
Evaluator runs in this branch, oldest first (the last one counts; confirm the verdicts match what the app does):
  - create-order: committed in de539ea31ff4, for code 7668cea5abaf: AC-01 pass, AC-02 pass, AC-03 needs-human (The log lines are there ("POST /orders 201"); whether they are readable for on-call is a human judgement.)
fw check: 2 locked features intact.
[exit 0]
```

_human (on GitHub: merge the PR):_

```console
$ git checkout -q main && git merge -q --no-ff feature/create-order -m "Merge feature/create-order" && git log --oneline -1
b404708 Merge feature/create-order
```

_agent:_

```console
$ fw plan
#  FEATURE       STATE  DEPENDS ON
1  orders        done   —
2  create-order  done   orders
[exit 0]
```

## Done

Both features are merged; the plan shows them done.
