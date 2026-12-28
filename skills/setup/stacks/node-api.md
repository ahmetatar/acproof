# Stack contract: Node HTTP API

Applies when the app is an HTTP API on Node with no UI of its own. Everything here is settled; ask only the Ask list.
What each section must settle: `CONTRACT.md` next to this file.

## Ask

Project name, data store (none, SQLite, or PostgreSQL).

## Tools

| Job | Tool |
|---|---|
| Runtime | Node, the current LTS installed here; `engines.node` in `package.json` as a caret range on that version (`^26.13.0`), so CI stays on its major |
| Language | TypeScript, run directly by Node (type stripping): no build step |
| Type check | `tsc --noEmit` with `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`; `tsconfig.json` excludes `test/acceptance` |
| HTTP | Express 5 |
| Validation | zod, at the route boundary |
| Tests | `node:test` and `node:assert`; API tests start the app on port 0 and call it with `fetch` |
| Property tests | fast-check (a dev dependency) |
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
  acceptance/<feature>/   the feature's AC tests, one file per AC; only acproof runs them, never `npm test`
  helpers/                test helpers and fixtures, shared by both; `property.ts` (below)
  run-ac.ts               runs AC test files (below); acproof's Run calls it
package.json
tsconfig.json             "exclude": ["test/acceptance"]: an AC test may use code the feature has not built yet
eslint.config.js
.env.example              every variable config.ts reads, with a safe local value
.gitignore                node_modules/, .env
```

`GET /health` answers 200 once the app can serve requests.

`node:sqlite` returns rows with a null prototype, which `deepStrictEqual` never finds equal to an object literal: a
test helper that reads rows copies each one (`{ ...row }`).

## Gates and AC tests

`package.json` scripts: `start` (`node src/server.ts`), `dev` (`node --watch src/server.ts`), `typecheck`, `lint`, `test` (`node --test "test/*.test.ts"`: the module tests only).

```
npm run typecheck
npm run lint
npm test
```

`testRoots`: `["test"]`. `runTarget`: `"{path}"`. `watchPaths`: `[]` (what steers a run sits at the root).
`regression`: `["integration", "unit"]`. `retest`: `[]` (CI runs every AC type).

An AC's Run is `node test/run-ac.ts test/acceptance/<feature>/<file>.test.ts`. `node --test` exits 0 for a file
with no test in it, or one that ends its process before a test finishes; `test/run-ac.ts` runs the files with
`node:test` and exits 0 only when each one ran a test and every test in it passed. Exit 1 for a failing assertion,
a test that does not load, a missing file, a file with no test, and a skipped or todo test. Write it as is:

```ts
// Runs AC test files and exits 0 only when each one ran a test and every test in it passed (none skipped or todo).
// `node --test` exits 0 for a file with no test in it; acproof needs an honest exit code.
import { resolve } from 'node:path';
import { run } from 'node:test';
import { spec } from 'node:test/reporters';

const files = process.argv.slice(2).map((f) => resolve(f));
if (files.length === 0) {
  console.error('usage: node test/run-ac.ts <test file>...');
  process.exit(1);
}

const passed = new Set<string>();
const stream = run({ files });
stream.on('test:summary', ({ file, counts }) => {
  if (file && counts.tests > 0 && counts.passed === counts.tests) passed.add(file);
});
stream.on('end', () => {
  const bad = files.filter((f) => !passed.has(f));
  for (const f of bad) console.error(`run-ac: ${f}: no test ran, or not every test passed`);
  process.exitCode = bad.length ? 1 : 0;
});
stream.compose(spec).pipe(process.stdout);
```

A property AC test passes `property` to `fc.assert` (`await fc.assert(fc.asyncProperty(...), property)`, with
`import * as fc from 'fast-check'`). Generated objects compared with
parsed JSON come from `fc.record(..., { noNullPrototype: true })`: by default some have a null prototype, which
`deepStrictEqual` never finds equal to a parsed one. `test/helpers/property.ts`:

```ts
// A fixed seed and run count, so every run tries the same inputs; only `acproof check --fuzz` sets the variables.
export const property = {
  seed: Number(process.env.ACPROOF_FUZZ_SEED ?? 1),
  numRuns: Number(process.env.ACPROOF_FUZZ_RUNS ?? 100),
};
```

The Run calls `node` directly, never through npm, so no `package.json` script or `.npmrc` stands in for it. `npm test` never reaches `test/acceptance/`: an approved feature's AC tests fail until it is built, and a gate that ran them would fail every other feature too (`acproof approve` refuses such a gate). acproof runs them instead: `acproof verify` the feature's own, and with `regression` the integration and unit AC tests of the done features it depends on in `PLAN.md`. Every other done feature's run in CI: `ci.acproof.yml` as `acproof init` writes it, one job (the tests run in-process, curl against the started app, so they are fast).

## REFERENCES.md

- Build: `npm ci`
- Exercise: `npm start` (PostgreSQL: `docker compose up -d` first), ready when `curl -fsS localhost:$PORT/health` returns 200; then `curl` against `http://localhost:$PORT`, with the seed data and test accounts listed; stop with Ctrl-C or SIGTERM to the `npm start` process (PostgreSQL: `docker compose down`).
- Limits: third-party services with no local stand-in; ACs that need them are Type: manual.

## CI

In `ci.acproof.yml`: `actions/setup-node` with `node-version-file: package.json` (it reads `engines.node`), then
`npm ci`. One job.

Proven with Node 26.13, TypeScript 6.0, Express 5.3, zod 4.6, ESLint 10.17 (2026-12-17), CI on GitHub Actions `ubuntu-latest`; the property helper
with fast-check 5.0 (2026-12-25), locally.
