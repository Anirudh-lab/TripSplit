// TripSplit server entry point: connect to the database, start the HTTP server, shut down cleanly.
import { createStore } from './store.js';
import { createApp } from './app.js';
import { closeAll } from './realtime.js';

const PORT = process.env.PORT || 3000;
const store = await createStore();
const server = createApp(store).listen(PORT, () =>
  console.log(`TripSplit running on http://localhost:${PORT} (db: ${store.kind})`),
);

// Graceful shutdown (hosts send SIGTERM on redeploy): stop accepting work, end live streams, then exit.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    closeAll();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
