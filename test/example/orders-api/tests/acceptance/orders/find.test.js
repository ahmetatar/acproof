import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from '../../helpers.js';

test('AC-01: staff get an order by its id', async () => {
  const app = await startApp([{ id: '1001', status: 'shipped', total: 42.5 }]);
  try {
    const res = await fetch(`${app.url}/orders/1001`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /application\/json/);
    assert.deepEqual(await res.json(), { id: '1001', status: 'shipped', total: 42.5 });
  } finally {
    await app.stop();
  }
});
