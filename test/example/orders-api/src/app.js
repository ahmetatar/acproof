import { createServer } from 'node:http';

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
      log(`${req.method} ${req.url} ${status}`);
    };
    const m = /^\/orders\/([^/]+)$/.exec(req.url);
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
