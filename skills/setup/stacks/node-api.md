# Stack contract: Node HTTP API

Applies when the app is an HTTP API on Node with no UI of its own. Everything here is settled; ask only the Ask list.

## Ask

Project name, data store (none, SQLite, or PostgreSQL).

## Tools

| Job | Tool |
|---|---|
| Runtime | Node, the current LTS installed here; `engines.node` in `package.json` |
| Language | TypeScript, run directly by Node (type stripping): no build step |
| Type check | `tsc --noEmit` with `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions` |
| HTTP | Express 5 |
| Validation | zod, at the route boundary |
| Tests | `node:test` and `node:assert`; API tests start the app on port 0 and call it with `fetch` |
| Lint | ESLint with typescript-eslint (`eslint.config.js`) |
| Package manager | npm, `package-lock.json` committed |
| Data | none; SQLite with `node:sqlite`; or PostgreSQL with `pg` and a `compose.yaml` |
| Evaluator drives the app | `curl` |

Never add: nodemon, ts-node, tsx, Babel, a bundler, Jest or Vitest, a `scripts/` folder (use `package.json` scripts), a Dockerfile unless asked, or an ORM unless a feature needs one.

## Layout

```
src/
  app.ts                  builds the Express app; no listen (tests import it)
  server.ts               reads config, listens, closes on SIGTERM
  config.ts               every environment variable, read and checked once
  modules/<name>/
    <name>.routes.ts      routes and request validation
    <name>.service.ts     the logic, no Express types
  db/                     connection and migrations, if there is a store
  shared/                 error handler, helpers used by more than one module
test/
  <name>.test.ts          the builder's tests for one module (imports src/app.ts, never a test helper from src/)
  acceptance/<feature>/   the feature's AC tests, one file per AC; only fw runs them, never `npm test`
  helpers/                test helpers and fixtures, shared by both
package.json
tsconfig.json
eslint.config.js
.env.example              every variable config.ts reads, with a safe local value
.gitignore                node_modules/, .env
```

`GET /health` answers 200 once the app can serve requests.

## Scripts and gates

`package.json` scripts: `start` (`node src/server.ts`), `dev` (`node --watch src/server.ts`), `typecheck`, `lint`, `test` (`node --test "test/*.test.ts"`: the module tests only).

```
npm run typecheck
npm run lint
npm test
```

`testRoots`: `["test"]`. `regression`: `["integration", "unit"]`.

An AC's Run is `node --test test/acceptance/<feature>/<file>.test.ts`. `npm test` never reaches `test/acceptance/`: an approved feature's AC tests fail until it is built, and a gate that ran them would fail every other feature too (`fw approve` refuses such a gate). fw runs them instead: `fw verify` the feature's own, and with `regression` the integration and unit AC tests of the done features it depends on in `PLAN.md`. Every other done feature's run in CI: `ci.fw.yml` as `fw init` writes it, one job (the tests run in-process, curl against the started app, so they are fast).

## REFERENCES.md

- Build: `npm ci`
- Exercise: `npm start` (PostgreSQL: `docker compose up -d` first), ready when `curl -fsS localhost:$PORT/health` returns 200; then `curl` against `http://localhost:$PORT`, with the seed data and test accounts listed; stop with Ctrl-C or SIGTERM to the `npm start` process (PostgreSQL: `docker compose down`).
- Limits: third-party services with no local stand-in; ACs that need them are Type: manual.
