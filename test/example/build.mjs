#!/usr/bin/env node
/**
 * Builds the example project test/example/orders-api by running the whole workflow on a small Node HTTP API, and writes
 * every command with its real output to test/example/RUN.md.
 *
 * Everything acproof prints is real. Three roles are played by this script, and RUN.md marks each:
 *   agent      writes PLAN.md, specs, AC tests and code (here: fixed text below)
 *   human      runs acproof approve and acproof signoff, and merges the PR (in Claude Code: slash commands and GitHub)
 *   evaluator  sends its verdicts to acproof judge (in Claude Code: the evaluator agent, after driving the API)
 *
 * Run: node test/example/build.mjs
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const HERE = dirname(new URL(import.meta.url).pathname);
const ACPROOF = join(HERE, '../../bin/acproof.js');
const OUT = join(HERE, 'orders-api');
const NAME = 'orders-api';

const dir = mkdtempSync(join(tmpdir(), 'acproof-example-'));
const claudeConfig = mkdtempSync(join(tmpdir(), 'acproof-example-claude-'));
const log = [];

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Output with the temporary folder replaced by the project's name. */
const clean = (s) =>
  s.replaceAll(realpathSync(dir), NAME).replaceAll(dir, NAME).replaceAll(realpathSync(claudeConfig), '~/.claude').replaceAll(claudeConfig, '~/.claude').trimEnd();

/** An argument as a shell would need it written. */
const quote = (a) => (/^[\w./:=@-]+$/.test(a) ? a : `"${a.replaceAll('"', '\\"')}"`);

function git(...args) {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

function write(rel, content) {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), content);
}

/** A heading in RUN.md. */
const step = (title, note = '') => log.push(`\n## ${title}\n${note ? `\n${note}\n` : ''}`);

/** Files written by a role, listed in RUN.md. */
function writes(who, files) {
  for (const [rel, content] of Object.entries(files)) write(rel, content);
  log.push(`\n_${who} writes:_ ${Object.keys(files).map((f) => `\`${f}\``).join(', ')}\n`);
}

/** Runs acproof as `who`, logs the command and its real output, and checks the exit code. */
function acproof(who, args, { input, expect = 0 } = {}) {
  const r = spawnSync(process.execPath, [ACPROOF, ...args], {
    cwd: dir,
    encoding: 'utf8',
    input,
    env: { ...process.env, ACPROOF_LOOP: '', CLAUDE_CONFIG_DIR: claudeConfig },
  });
  const line = `acproof ${args.map(quote).join(' ')}`;
  const shown = input ? `${line} <<'EOF'\n${input}\nEOF` : line;
  const out = clean(`${r.stdout}${r.stderr}`);
  log.push(`\n_${who}:_\n\n\`\`\`console\n$ ${shown}\n${out}${out ? '\n' : ''}[exit ${r.status}]\n\`\`\`\n`);
  if (r.status !== expect) throw new Error(`acproof ${args.join(' ')}: exit ${r.status}, expected ${expect}\n${out}`);
  return r;
}

/** Runs a shell command (git, node) as `who` and logs it. */
function sh(who, command) {
  const r = spawnSync('sh', ['-c', command], { cwd: dir, encoding: 'utf8' });
  log.push(`\n_${who}:_\n\n\`\`\`console\n$ ${command}\n${clean(`${r.stdout}${r.stderr}`)}\n\`\`\`\n`);
  if (r.status !== 0) throw new Error(`${command}: exit ${r.status}\n${r.stdout}${r.stderr}`);
}

const json = (v) => JSON.stringify(v, null, 2);

// ── the project's files ──────────────────────────────────────────────────────────────────────────────────────────────

const PACKAGE = `${json({ name: NAME, version: '0.1.0', private: true, type: 'module', scripts: { start: 'node src/server.js', test: 'node --test "tests/*.test.js"' } })}\n`;

const PLAN = `# Plan

## Intent

"A tiny HTTP API for our shop's orders: look an order up by its id, and create new orders. JSON in, JSON out."

## Features

### \`orders\` Look up an order

GET /orders/:id returns the order, 404 for an unknown id.

### \`create-order\` Create an order

- **Depends:** \`orders\`

POST /orders validates the body, stores the order and returns it with its new id.
`;

const TEST_HELPER = `import { createApp } from '../src/app.js';

/** Starts the app on a free port with the given orders; returns its base URL and a stop function. */
export async function startApp(orders = []) {
  const server = createApp({ orders, log: () => {} });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: \`http://127.0.0.1:\${server.address().port}\`, stop: () => new Promise((r) => server.close(r)) };
}
`;

const ORDERS_SPEC = `# Look up an order

## Goal

Support staff look up an order by its id to answer a customer. The plan's scope: GET /orders/:id returns the order,
404 for an unknown id.

## Scope

- **In:** GET /orders/:id for one order.
- **Out:** listing or searching orders, authentication.

## Contracts

- \`GET /orders/:id\` → 200, \`{ "id": "1001", "status": "shipped", "total": 42.5 }\` (\`Content-Type: application/json\`).
- Unknown id → 404, \`{ "error": "order not found" }\`.
- \`createApp({ orders, log })\` in \`src/app.js\` returns a Node \`http.Server\`; \`orders\` is the starting list.

## Edge cases and errors

- An id that does not exist: 404, never 500.

## Stop and ask

—

## Acceptance criteria

### \`AC-01\` Staff get an order by its id

- **Type:** \`integration\`
- **Tests:** \`tests/acceptance/orders/find.test.js\`
- **Run:** \`node --test tests/acceptance/orders/find.test.js\`

**Given** order 1001 exists with status "shipped" and total 42.5

**When** a client sends GET /orders/1001

**Then** the response is 200 with { "id": "1001", "status": "shipped", "total": 42.5 }

### \`AC-02\` An unknown id is a 404

- **Type:** \`integration\`
- **Tests:** \`tests/acceptance/orders/not-found.test.js\`
- **Run:** \`node --test tests/acceptance/orders/not-found.test.js\`

**Given** no order 9999 exists

**When** a client sends GET /orders/9999

**Then** the response is 404 with { "error": "order not found" }
`;

const ORDERS_TESTS = {
  'tests/acceptance/orders/find.test.js': `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from '../../helpers.js';

test('AC-01: staff get an order by its id', async () => {
  const app = await startApp([{ id: '1001', status: 'shipped', total: 42.5 }]);
  try {
    const res = await fetch(\`\${app.url}/orders/1001\`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /application\\/json/);
    assert.deepEqual(await res.json(), { id: '1001', status: 'shipped', total: 42.5 });
  } finally {
    await app.stop();
  }
});
`,
  'tests/acceptance/orders/not-found.test.js': `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from '../../helpers.js';

test('AC-02: an unknown id is a 404', async () => {
  const app = await startApp([]);
  try {
    const res = await fetch(\`\${app.url}/orders/9999\`);
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'order not found' });
  } finally {
    await app.stop();
  }
});
`,
};

const APP_V1 = `import { createServer } from 'node:http';

/** The orders API: an http.Server over an in-memory list of orders. */
export function createApp({ orders = [], log = console.log } = {}) {
  const byId = new Map(orders.map((o) => [o.id, o]));
  return createServer((req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
      log(\`\${req.method} \${req.url} \${status}\`);
    };
    const m = /^\\/orders\\/([^/]+)$/.exec(req.url);
    if (req.method === 'GET' && m) {
      const order = byId.get(decodeURIComponent(m[1]));
      return order ? send(200, order) : send(404, { error: 'order not found' });
    }
    send(404, { error: 'not found' });
  });
}
`;

const SERVER = `import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);
createApp({ orders: [{ id: '1001', status: 'shipped', total: 42.5 }] }).listen(port, () => {
  console.log(\`orders-api on http://localhost:\${port}\`);
});
`;

const CREATE_SPEC = `# Create an order

## Goal

The shop front creates orders through the API. The plan's scope: POST /orders validates the body, stores the order
and returns it with its new id.

## Scope

- **In:** POST /orders with a JSON body; the new order can be read with GET /orders/:id (feature orders).
- **Out:** payment, stock, persistence across restarts.

## Contracts

- \`POST /orders\` with \`{ "total": <number > 0> }\` → 201, \`{ "id": "<new id>", "status": "new", "total": <total> }\`.
- A missing, non-numeric or non-positive total, or a body that is not JSON → 400, \`{ "error": "total must be a positive number" }\`.
- Every request is logged as one line: \`<METHOD> <path> <status>\`.

## Edge cases and errors

- Body that is not JSON: 400, same error.

## Stop and ask

- Orders need to survive a restart (that needs a database: a question for the human).

## Acceptance criteria

### \`AC-01\` A valid order is created and can be read back

- **Type:** \`integration\`
- **Tests:** \`tests/acceptance/create-order/create.test.js\`
- **Run:** \`node --test tests/acceptance/create-order/create.test.js\`

**Given** the API has no orders

**When** a client sends POST /orders with { "total": 19.9 }

**Then** the response is 201 with status "new", total 19.9 and an id

**And** a GET of /orders/ with that id returns the same order

### \`AC-02\` An invalid total is refused

- **Type:** \`integration\`
- **Tests:** \`tests/acceptance/create-order/invalid.test.js\`
- **Run:** \`node --test tests/acceptance/create-order/invalid.test.js\`

**Given** the API is running

**When** a client sends POST /orders with { "total": -5 }, with { "total": "abc" } and with a body that is not JSON

**Then** each response is 400 with { "error": "total must be a positive number" }

### \`AC-03\` The on-call engineer can follow requests in the log

- **Type:** \`manual\`

**Given** the API runs with npm start

**When** an order is created and then read

**Then** the console shows one line per request, such as "POST /orders 201", that the on-call engineer finds readable
`;

const CREATE_TESTS = {
  'tests/acceptance/create-order/create.test.js': `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from '../../helpers.js';

test('AC-01: a valid order is created and can be read back', async () => {
  const app = await startApp([]);
  try {
    const res = await fetch(\`\${app.url}/orders\`, { method: 'POST', body: JSON.stringify({ total: 19.9 }) });
    assert.equal(res.status, 201);
    const order = await res.json();
    assert.equal(order.status, 'new');
    assert.equal(order.total, 19.9);
    assert.ok(order.id, 'has an id');
    const back = await fetch(\`\${app.url}/orders/\${order.id}\`);
    assert.equal(back.status, 200);
    assert.deepEqual(await back.json(), order);
  } finally {
    await app.stop();
  }
});
`,
  'tests/acceptance/create-order/invalid.test.js': `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from '../../helpers.js';

test('AC-02: an invalid total is refused', async () => {
  const app = await startApp([]);
  try {
    for (const body of [JSON.stringify({ total: -5 }), JSON.stringify({ total: 'abc' }), 'not json']) {
      const res = await fetch(\`\${app.url}/orders\`, { method: 'POST', body });
      assert.equal(res.status, 400, body);
      assert.deepEqual(await res.json(), { error: 'total must be a positive number' }, body);
    }
  } finally {
    await app.stop();
  }
});
`,
};

const APP_V2 = `import { createServer } from 'node:http';

/** The orders API: an http.Server over an in-memory list of orders. */
export function createApp({ orders = [], log = console.log } = {}) {
  const byId = new Map(orders.map((o) => [o.id, o]));
  let next = 1;
  const newId = () => {
    while (byId.has(String(next))) next++;
    return String(next);
  };
  return createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
      log(\`\${req.method} \${req.url} \${status}\`);
    };
    const m = /^\\/orders\\/([^/]+)$/.exec(req.url);
    if (req.method === 'GET' && m) {
      const order = byId.get(decodeURIComponent(m[1]));
      return order ? send(200, order) : send(404, { error: 'order not found' });
    }
    if (req.method === 'POST' && req.url === '/orders') {
      let body;
      try {
        let raw = '';
        for await (const chunk of req) raw += chunk;
        body = JSON.parse(raw);
      } catch {
        body = null;
      }
      const total = body?.total;
      if (typeof total !== 'number' || !(total > 0)) return send(400, { error: 'total must be a positive number' });
      const order = { id: newId(), status: 'new', total };
      byId.set(order.id, order);
      return send(201, order);
    }
    send(404, { error: 'not found' });
  });
}
`;

// ── the run ──────────────────────────────────────────────────────────────────────────────────────────────────────────

try {
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Example Human');
  git('config', 'user.email', 'human@example.com');
  write('package.json', PACKAGE);
  write('.gitignore', 'node_modules/\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Empty Node project');

  step('1. Set up', 'An empty Node project (package.json only). The agent sets the workflow up.');
  acproof('agent', ['init']);
  const config = JSON.parse(readFileSync(join(dir, '.acproof/config.json'), 'utf8'));
  writes('agent', { '.acproof/config.json': `${json({ ...config, gates: ['node --test "tests/*.test.js"'], testRoots: ['tests'], regression: ['integration', 'unit'] })}\n` });
  sh('agent', 'git add -A && git commit -qm "Set up acproof" && git log --oneline -1');

  step('2. Plan', 'The agent writes PLAN.md from what the human asked for; acproof derives the build order.');
  writes('agent', { 'docs/features/PLAN.md': PLAN });
  acproof('agent', ['plan']);
  sh('agent', 'git add -A && git commit -qm "Plan: orders, create-order" && git log --oneline -1');
  acproof('agent', ['next']);

  /** tasks.md as the agent fills it: one task per AC. */
  const tasksFor = (id, tasks) =>
    `${readFileSync(join(dir, `docs/features/${id}/tasks.md`), 'utf8').replace(/<!--[\s\S]*-->\n/, '')}${tasks.map(([title, ac], i) => `- [ ] \`T-0${i + 1}\` ${title}\n  - **Covers:** \`${ac}\`\n`).join('')}`;

  const feature = ({ id, spec, tests, tasks, code, verdicts, signoff, did }) => {
    step(`${id}: spec`, `On the base branch: the spec, with its ACs, and one test per AC, written before the code.`);
    acproof('agent', ['new', id]);
    writes('agent', { [`docs/features/${id}/spec.md`]: spec, [`docs/features/${id}/tasks.md`]: tasksFor(id, tasks), 'tests/helpers.js': TEST_HELPER, ...tests });
    acproof('agent', ['lint', id]);

    step(`${id}: approve`, 'The human reads the spec and approves it. acproof runs every AC test: each must fail before the code exists. Then the spec and tests are locked.');
    acproof('human (in Claude Code: /acproof:approve)', ['approve', id]);

    step(`${id}: build`, 'The agent writes the code until the locked tests pass, then commits.');
    acproof('agent', ['start', id, '--build']);
    writes('agent', code);
    sh('agent', `git add -A && git commit -qm "${id}: implement" && git log --oneline -1`);
    acproof('agent', ['gates', id]);

    step(`${id}: verify`, 'acproof runs the gates and every AC test on this commit and writes the report. Exit 1: the evaluator has not judged yet.');
    acproof('agent', ['verify', id], { expect: 1 });
    acproof('evaluator (in Claude Code: the evaluator agent, after driving the API)', ['judge', id], { input: json({ verdicts }), expect: signoff ? 2 : 0 });
    if (signoff) {
      acproof('agent', ['status', id], { expect: 2 });
      acproof('human (in Claude Code: /acproof:signoff)', ['signoff', id, signoff.ac, '--note', signoff.note]);
    }
    acproof('agent', ['status', id]);
    const progress = `docs/features/${id}/progress.md`;
    writes('agent', {
      [`docs/features/${id}/tasks.md`]: readFileSync(join(dir, `docs/features/${id}/tasks.md`), 'utf8').replaceAll('- [ ] ', '- [x] '),
      [progress]: `${readFileSync(join(dir, progress), 'utf8').replace(/<!--[\s\S]*-->\n/, '')}## 2026-12-11 10:00\n\n- **Did:** ${did}\n- **State:** \`done\` every AC passed for this commit\n- **Next:** —\n- **Blocked on:** —\n- **Shortcuts:** —\n`,
    });
    acproof('agent', ['lint', id]);
    if (git('status', '--porcelain')) sh('agent', `git add -A && git commit -qm "${id}: verified" && git log --oneline -1`);

    step(`${id}: CI and merge`, 'CI runs acproof check on the PR; the human reviews and merges.');
    acproof('CI', ['check']);
    sh('human (on GitHub: merge the PR)', `git checkout -q main && git merge -q --no-ff feature/${id} -m "Merge feature/${id}" && git log --oneline -1`);
    acproof('agent', ['plan']);
  };

  feature({
    id: 'orders',
    spec: ORDERS_SPEC,
    tests: ORDERS_TESTS,
    tasks: [['Return a known order', 'AC-01'], ['Answer 404 for an unknown id', 'AC-02']],
    did: 'GET /orders/:id in src/app.js, src/server.js; verified, both ACs pass',
    code: { 'src/app.js': APP_V1, 'src/server.js': SERVER },
    verdicts: [
      { ac: 'AC-01', verdict: 'pass', reason: 'Started the server, GET /orders/1001 returned 200 with the order as JSON; the test asserts the full body.' },
      { ac: 'AC-02', verdict: 'pass', reason: 'GET /orders/9999 returned 404 with { "error": "order not found" }, the test checks status and body.' },
    ],
  });

  feature({
    id: 'create-order',
    spec: CREATE_SPEC,
    tests: CREATE_TESTS,
    tasks: [['Create an order', 'AC-01'], ['Refuse an invalid total', 'AC-02'], ['Log each request', 'AC-03']],
    did: 'POST /orders in src/app.js; verified, AC-03 signed off by the human',
    code: { 'src/app.js': APP_V2 },
    verdicts: [
      { ac: 'AC-01', verdict: 'pass', reason: 'POST /orders { "total": 19.9 } returned 201 with id "1"; GET /orders/1 returned the same order.' },
      { ac: 'AC-02', verdict: 'pass', reason: 'A negative total, a string total and a non-JSON body each returned 400 with the error from the contract.' },
      { ac: 'AC-03', verdict: 'needs-human', reason: 'The log lines are there ("POST /orders 201"); whether they are readable for on-call is a human judgement.' },
    ],
    signoff: { ac: 'AC-03', note: 'Ran npm start, created and read an order: two clear lines, POST /orders 201 and GET /orders/1 200.' },
  });

  step('Done', 'Both features are merged; the plan shows them done.');

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  spawnSync('sh', ['-c', `git archive main | tar -x -C "${OUT}"`], { cwd: dir });
  const header = `# Example run: ${NAME}

Written by \`node test/example/build.mjs\`: a small Node HTTP API built feature by feature with the workflow. Every
acproof output below is real. The script plays three roles, named above each command: the **agent** (its files are fixed
text in the script), the **human** (approve, sign-off, merge) and the **evaluator** (its verdicts are fixed text in
the script; in Claude Code the evaluator agent writes them after driving the API). The finished project is in
[orders-api/](orders-api/).
`;
  writeFileSync(join(HERE, 'RUN.md'), `${header}${log.join('')}`);
  console.log(`wrote ${OUT} and ${join(HERE, 'RUN.md')}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
  rmSync(claudeConfig, { recursive: true, force: true });
}
