<!-- LOCKED FILE: written and approved with the spec, BEFORE implementation.
     User-facing, executable, measurable. -->

# Acceptance scenarios — feature-01-foundation

## AC-01
- **Criterion:** With the database up and migrated, `npm start` serves `GET /api/health` → 200 `{ status: "ok", db: "ok" }` and `GET /` the app shell
- **Type:** integration
- **Preconditions:** `npm ci` done; `npm run db:up` and `npm run db:migrate` done; `DATABASE_URL` set; `PORT=3000`
- **Entry point:** `npm start`
- **Steps:**
  1. Run `npm start` in the background
  2. Poll `GET http://localhost:3000/api/health` every 250 ms for at most 30 seconds
  3. `GET http://localhost:3000/`
  4. Stop the server
- **Expected:** step 2 returns 200 `{ "status": "ok", "db": "ok" }` within 30 seconds; step 3 returns 200 HTML containing
  `data-testid="app-root"`; the server exits on stop
- **Evidence:** both responses (status, body); seconds until the first 200
- **Test file:** `tests/integration/foundation/health.test.ts`

## AC-02
- **Criterion:** With the database down, `GET /api/health` returns 503 `{ status: "error", db: "unreachable" }` within 3 seconds
- **Type:** integration
- **Preconditions:** the server started as in AC-01 and healthy
- **Entry point:** `GET /api/health`
- **Steps:**
  1. `npm run db:down`
  2. `GET /api/health` and measure the time to the response
  3. `npm run db:up`, then poll `GET /api/health` for at most 30 seconds
- **Expected:** step 2 returns 503 `{ "status": "error", "db": "unreachable" }` in under 3 seconds and the server process is still running;
  step 3 returns 200 again
- **Evidence:** the 503 response and its duration; the 200 after recovery
- **Test file:** `tests/integration/foundation/health.test.ts`

## AC-03
- **Criterion:** `npm run db:migrate` applies pending migrations once; running it again changes nothing
- **Type:** integration
- **Preconditions:** an empty database; two test migrations `0001-a.sql` (creates table `t_a`) and `0002-b.sql` (creates table `t_b`) in a temporary migrations directory
- **Entry point:** `npm run db:migrate`
- **Steps:**
  1. Run `db:migrate`
  2. Read `schema_migrations` and the list of tables
  3. Run `db:migrate` again and read both again
  4. Add `0003-bad.sql` (creates table `t_c`, then invalid SQL) and run `db:migrate`
- **Expected:** step 1 exits 0; `schema_migrations` has `0001-a.sql`, `0002-b.sql` in that order and both tables exist;
  step 3 exits 0 and nothing changed; step 4 exits 1, `t_c` does not exist and `0003-bad.sql` is not in `schema_migrations`
- **Evidence:** exit codes; `schema_migrations` rows and table list after each step
- **Test file:** `tests/integration/foundation/migrate.test.ts`

## AC-04
- **Criterion:** Without `DATABASE_URL` the server does not start: exit code 1 and the message names the variable
- **Type:** integration
- **Preconditions:** `DATABASE_URL` unset; `PORT=3000`
- **Entry point:** `npm start`
- **Steps:**
  1. Run `npm start` and wait for it to exit (at most 10 seconds)
  2. Run it again with `DATABASE_URL` set and `PORT=70000`
- **Expected:** step 1 exits 1 with stderr containing `DATABASE_URL`; step 2 exits 1 with stderr containing `PORT`;
  nothing listens on port 3000 in either case
- **Evidence:** exit codes and stderr of both runs
- **Test file:** `tests/integration/foundation/config.test.ts`

## AC-05
- **Criterion:** On a clean checkout, `npm ci`, each gate command and `npm run test:e2e` exit 0
- **Type:** integration
- **Preconditions:** a fresh clone of the branch; Docker running; no `node_modules`
- **Entry point:** shell
- **Steps:**
  1. `npm ci`
  2. `npm run db:up && npm run db:migrate`
  3. `npm test`
  4. `npm run lint && npm run build`
  5. `npm run test:e2e` (one Playwright smoke test: open `/`, see `[data-testid=app-root]`)
- **Expected:** every step exits 0; step 5 reports 1 passed test
- **Evidence:** command, exit code and the last 20 lines of output per step
- **Test file:** `tests/e2e/smoke.spec.ts`

## Invariants (optional, property-test candidates)
- Idempotency: running `db:migrate` n times gives the same schema as running it once.
