import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from '../../helpers.js';

test('AC-01: a valid order is created and can be read back', async () => {
  const app = await startApp([]);
  try {
    const res = await fetch(`${app.url}/orders`, { method: 'POST', body: JSON.stringify({ total: 19.9 }) });
    assert.equal(res.status, 201);
    const order = await res.json();
    assert.equal(order.status, 'new');
    assert.equal(order.total, 19.9);
    assert.ok(order.id, 'has an id');
    const back = await fetch(`${app.url}/orders/${order.id}`);
    assert.equal(back.status, 200);
    assert.deepEqual(await back.json(), order);
  } finally {
    await app.stop();
  }
});
