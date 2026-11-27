<!-- LOCKED FILE: written with the spec, before implementation. Progress goes to progress.md. -->

# Tasks — feature-01-foundation

Each task is a vertical slice that can be verified on its own. The agent takes a task only when every task in
"Depends on" is `verified` in progress.md.

## T-01: Repository layout, tooling and gate commands
- **Depends on:** —
- **Area:** `package.json`, `.nvmrc`, `tsconfig*.json`, `eslint.config.js`, `vitest.config.ts`, `tests/unit/`
- **Covers AC:** —
- **Verify:** `npm ci && npm test && npm run lint && npm run build`
- **Out of scope:** server, database, web app

## T-02: Database in Docker Compose and migrations
- **Depends on:** T-01
- **Area:** `docker-compose.yml`, `db/`, `scripts/migrate.ts`, `src/server/db.ts`, `tests/helpers/db.ts`
- **Covers AC:** AC-03
- **Verify:** `npm test -- foundation/migrate`
- **Out of scope:** application tables

## T-03: API server, configuration and health check
- **Depends on:** T-02
- **Area:** `src/server/`, `.env.example`
- **Covers AC:** AC-01, AC-02, AC-04
- **Verify:** `npm test -- foundation`
- **Out of scope:** the web app

## T-04: Web app shell and the e2e runner
- **Depends on:** T-03
- **Area:** `src/web/`, `playwright.config.ts`, `tests/e2e/`
- **Covers AC:** AC-01, AC-05
- **Verify:** `npm run test:e2e`
- **Out of scope:** any page beyond the empty shell
