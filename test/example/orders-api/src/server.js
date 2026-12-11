import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);
createApp({ orders: [{ id: '1001', status: 'shipped', total: 42.5 }] }).listen(port, () => {
  console.log(`orders-api on http://localhost:${port}`);
});
