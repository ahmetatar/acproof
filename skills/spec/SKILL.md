---
name: spec
description: 'Write a feature spec with acceptance criteria and their tests before any code, then hand it to the human to approve. Use when the user wants to start or specify a feature, write acceptance criteria, or change an approved spec. Triggers: "spec this", "write the spec", "new feature", "acceptance criteria", "change the spec".'
---

# Spec

The ACs in `spec.md` are the only definition of done. After `acproof approve` they and their tests are locked; the builder cannot change them and the evaluator checks the app against them. Write them so nothing is left to guess.

1. `acproof new <id>` (with a plan, the id comes from `acproof next`). It creates the files on the base branch, switching to it: every spec is written and approved there, so the human sees them side by side; `acproof start` creates `feature/<id>` from it later. Never push the base: the approvals reach `origin` with the pull requests. It exits 2 and creates nothing while a feature it depends on is not done on the base (its PR not merged, or the local base could not be updated: it says why): tell the human; `--ignore-deps` only when they ask for it. Read the plan entry, the specs of the features it depends on, and `REFERENCES.md`. `acproof notes spec` prints what the extensions this project uses add to these steps: follow it too.
2. Fill `spec.md` with the human: goal, scope, contracts, edge cases, stop-and-ask. Ask for what you cannot know; never invent a business rule.
3. One ``### `AC-NN` <behaviour>`` per observable behaviour, with Type, Tests, Run and **Given** / **When** / **Then** steps, one paragraph each (`acproof card spec` prints the format). Then is something you can see from outside: text on screen, status and body, a stored record.
   Cover every scope item and every edge case listed. Prefer `e2e` (through the product's outermost interface: its public API, commands, endpoints or screens) for anything a user observes; `manual` only for what no tool here can drive.
   Never write an AC that a later feature would make false (that something does not exist yet).
   When the feature changes code whose behaviour no test holds yet (code from before the workflow), write an AC that this behaviour stays as it is, for each part the change touches.
4. Write each AC's test now, before the code, using only what the Contracts section names (functions, commands, routes, accessibility identifiers). The test performs the When and asserts the full Then. `Run` runs just that test and names each test file as `runTarget` in `config.json` says (`acproof lint` checks it).
   Put the tests and everything they rely on (helpers, fixtures, seed data, runner config) under the `testRoots` in `config.json`, AC tests where the stack contract (or the project's `CLAUDE.md`) puts them: never where a gate's test command runs them. `acproof approve` records the roots; `acproof verify` always runs the AC tests with them as approved.
5. `acproof lint <id>` until clean. Then start the `acproof:spec-reviewer` agent with the feature id and, when `acproof notes spec-reviewer` prints notes, those notes as they are. Check each finding against the spec and the tests: it can be wrong. Fix what blocks approval, or show the human why not; take what the human decides to them in step 6, and change nothing for it on your own.
   Then settle every `unknown` in its trace by trying the test's instruments, never by writing app code: in a scratch folder outside the repo, make by hand the correct result the app would leave (a row in an in-memory database, a response body, a static page with the Contracts' identifiers), and pass it through the test's own helper or locator and its assertion. It must hold for the correct result and fail for a wrong one; otherwise fix the test. What cannot be tried without the app (a native screen), tell the human in step 6.
   When a fix changes a test, lint again and have the reviewer trace that test again.
6. Tell the human the spec is ready for them, with the path of its `spec.md`: they read the ACs and type `/acproof:approve <id>` (it checks every test fails before the feature exists). End your turn there.
7. `acproof approve` commits the spec, `lock.json`, the notes and the test roots itself, on the base: `acproof verify` runs the AC tests with the roots from that commit. Building it is the implement skill, on `feature/<id>`.

A phase ("the specs for phase 0"): steps 1–5 for each feature `acproof plan` lists in it, all on the base. Step 6 once, for all: the human types `/acproof:approve --phase <n>`.

Changing an approved spec: only the human unlocks it, with `/acproof:reopen <id>`; then steps 2–6 again. For a feature already built or being built, `acproof start <id>` first: its spec then changes on `feature/<id>`.
