---
id: feature-01-foundation
title: Project foundation
status: ready
tracker: TW-1
owner: product-owner
approved_at: 2026-11-26
allow_test_changes:
---

<!-- LOCKED FILE: once merged, it changes only through a separate PR from a spec/<id> branch.
     A feature PR that touches it fails the PR guard. -->

## 1. Goal
There is no code yet. Every feature of the plan needs the same base: a server and a web app that start, a database with
migrations, configuration, and test runners behind the plan's gate commands. This feature builds that base on the
plan's `## Stack`, so the next features add behaviour instead of setup, and so the project's verify skill can be
written against an app that really starts.

## 2. Scope
- In scope: the repository layout, the API server and the web app shell, PostgreSQL through Docker Compose,
  migrations, configuration from environment variables, `GET /api/health`, the test runners and the gate commands.
- Out of scope (non-goals): any user-visible behaviour (accounts, pages beyond the empty shell); deployment and hosting;
  CI beyond the workflow's guard; the project's `.claude/skills/verify` (written after this feature, `setup` skill).

## 3. Behaviour
Commands (all from the repository root, after `npm ci`):

| Command | Does |
|---------|------|
| `npm run db:up` / `npm run db:down` | start / stop PostgreSQL in Docker Compose |
| `npm run db:migrate` | apply every migration in `db/migrations/` that is not applied yet, in file name order |
| `npm start` | start the API server and serve the built web app on `PORT` |
| `npm test` | run all Vitest tests (unit and integration) |
| `npm run test:e2e` | build, start the app and run the Playwright tests against it |
| `npm run lint` / `npm run build` | lint / type-check and build server and web app |

Configuration (environment variables, `.env.example` lists them):

| Variable | Required | Default |
|----------|:---:|---------|
| `DATABASE_URL` | ✓ | — |
| `PORT` | | `3000` |

```
GET /api/health
  200 → { status: "ok", db: "ok" }
  503 → { status: "error", db: "unreachable" }      (the database does not answer within 2 seconds)
```
`GET /` serves the web app shell: an HTML page with `<main data-testid="app-root">`.

### Contract provided to later features
- **Routes**: a feature adds its API routes as a module under `src/server/<area>/` registered in `src/server/routes.ts`;
  errors are JSON `{ error: "CODE" }` with the HTTP status.
- **Database**: one connection pool from `src/server/db.ts`; schema changes only as new files `db/migrations/NNNN-<name>.sql`.
  Applied migrations are recorded in the table `schema_migrations`.
- **Configuration**: `src/server/config.ts` reads and checks every variable at start-up; a later feature adds its own
  variables there and to `.env.example`. A missing required variable stops the server at start.
- **Tests**: integration tests get a migrated, empty database per test file from `tests/helpers/db.ts`.

## 4. Acceptance criteria
| ID | Criterion | Scenario | Verification |
|----|-----------|----------|--------------|
| AC-01 | With the database up and migrated, `npm start` serves `GET /api/health` → 200 `{ status: "ok", db: "ok" }` and `GET /` the app shell | acceptance/scenarios.md#ac-01 | integration |
| AC-02 | With the database down, `GET /api/health` returns 503 `{ status: "error", db: "unreachable" }` within 3 seconds | acceptance/scenarios.md#ac-02 | integration |
| AC-03 | `npm run db:migrate` applies pending migrations once; running it again changes nothing | acceptance/scenarios.md#ac-03 | integration |
| AC-04 | Without `DATABASE_URL` the server does not start: exit code 1 and the message names the variable | acceptance/scenarios.md#ac-04 | integration |
| AC-05 | On a clean checkout, `npm ci`, each gate command and `npm run test:e2e` exit 0 | acceptance/scenarios.md#ac-05 | integration |

Gates for every task:
- [ ] `npm test` passes
- [ ] `npm run lint && npm run build` passes
- [ ] Existing tests are not deleted, skipped or weakened (enforced by the PR guard)

## 5. Context
- Stack: the plan's `## Stack`: TypeScript on Node.js 22 with npm, Fastify, React with Vite, PostgreSQL 16 in Docker Compose,
  Vitest, Playwright.
- No existing code; this feature defines the reference pattern (`src/server/health/`) the next features copy.

## 6. Constraints
- New dependencies: allowed: the packages the Stack names, the PostgreSQL driver (`pg`), TypeScript, ESLint and their type
  packages. A migration library is not used; `db:migrate` is a small script. Anything else: stop and ask.
- Node.js version is pinned in `package.json` `engines` and `.nvmrc`.
- No secrets in the repository; `.env` is git-ignored, `.env.example` holds no real values.
- `DATABASE_URL` is never logged.

## 7. Edge cases and errors
- A migration that fails: `db:migrate` stops at that file, exits 1, and records none of that file's changes (one transaction per file).
- `PORT` that is not a number between 1 and 65535: the server does not start, exit code 1, the message names `PORT`.
- The database goes down while the server runs: the server keeps running and `GET /api/health` reports 503.

## 8. When unsure
The agent decides how (naming, internal structure, test fixtures) and stops on any what (behaviour, data, scope) this spec does not answer.
- Stop and ask (optional): a dependency outside the list in section 6 is needed; Docker is not available on the machine running the tests
