import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from '../../helpers.js';

test('AC-02: an invalid total is refused', async () => {
  const app = await startApp([]);
  try {
    for (const body of [JSON.stringify({ total: -5 }), JSON.stringify({ total: 'abc' }), 'not json']) {
      const res = await fetch(`${app.url}/orders`, { method: 'POST', body });
      assert.equal(res.status, 400, body);
      assert.deepEqual(await res.json(), { error: 'total must be a positive number' }, body);
    }
  } finally {
    await app.stop();
  }
});
