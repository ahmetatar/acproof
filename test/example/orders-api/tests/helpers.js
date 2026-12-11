import { createApp } from '../src/app.js';

/** Starts the app on a free port with the given orders; returns its base URL and a stop function. */
export async function startApp(orders = []) {
  const server = createApp({ orders, log: () => {} });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, stop: () => new Promise((r) => server.close(r)) };
}
