import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from '../../helpers.js';

test('AC-02: an unknown id is a 404', async () => {
  const app = await startApp([]);
  try {
    const res = await fetch(`${app.url}/orders/9999`);
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'order not found' });
  } finally {
    await app.stop();
  }
});
