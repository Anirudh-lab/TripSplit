// Real-time updates with Server-Sent Events: one open response per connected device.
import { SSE_PING_MS } from './config.js';
const listeners = new Map(); // tripId -> Set(res)

/** Tell every device watching this trip that a new version exists. */
export function broadcast(trip, by) {
  const set = listeners.get(trip.id);
  if (!set) return;
  const msg = `event: update\ndata: ${JSON.stringify({ version: trip.version, by: by?.name || null })}\n\n`;
  for (const res of set) res.write(msg);
}

/** Keep this response open as an event stream for the trip until the client disconnects. */
export function subscribe(trip, req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`event: hello\ndata: ${JSON.stringify({ version: trip.version })}\n\n`);
  if (!listeners.has(trip.id)) listeners.set(trip.id, new Set());
  listeners.get(trip.id).add(res);
  req.on('close', () => {
    const s = listeners.get(trip.id);
    s?.delete(res);
    if (s && !s.size) listeners.delete(trip.id);
  });
}

/** End every stream (used on shutdown). */
export function closeAll() {
  for (const set of listeners.values()) for (const res of set) res.end();
}

// A comment line every 25 s keeps proxies from closing idle streams.
setInterval(() => {
  for (const set of listeners.values()) for (const res of set) res.write(': ping\n\n');
}, SSE_PING_MS).unref();
