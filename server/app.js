// Builds the Express app: security headers, compression, rate limits, the API routes and the built client.
import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import { rateLimit } from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORY_META, MODE_META } from '../shared/logic.js';
import { RATE_LIMITS } from './config.js';
import { tripRoutes } from './routes/trips.js';
import { memberRoutes } from './routes/members.js';
import { stopRoutes } from './routes/stops.js';
import { expenseRoutes } from './routes/expenses.js';
import { exportRoutes } from './routes/export.js';
import { placeRoutes } from './routes/places.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Per-IP rate limiter with a JSON error. RATE_LIMIT_MULTIPLIER scales every limit (tests, private deployments). */
function limiter([windowMin, limit], message) {
  const scale = Number(process.env.RATE_LIMIT_MULTIPLIER || 1);
  return rateLimit({
    windowMs: windowMin * 60_000,
    limit: limit * scale,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ error: message }),
  });
}

export function createApp(store) {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers with a strict Content-Security-Policy (no inline scripts, no framing).
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          // React and Leaflet position elements with inline style attributes
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org', 'https://upload.wikimedia.org'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );

  // Compress responses, except the live event stream, which must flush immediately.
  app.use(compression({ filter: (req, res) => !req.path.endsWith('/events') && compression.filter(req, res) }));

  app.use('/api', limiter(RATE_LIMITS.api, 'Too many requests — please slow down and try again in a few minutes.'));
  const limits = {
    create: limiter(RATE_LIMITS.create, 'Too many new trips from this network — please try again later.'),
    join: limiter(RATE_LIMITS.join, 'Too many join attempts — please try again later.'),
    geocode: limiter(RATE_LIMITS.geocode, 'Place search is busy — please wait a moment.'),
  };
  app.use(express.json({ limit: '200kb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true, db: store.kind }));
  app.get('/api/meta', (req, res) =>
    res.json({ categories: CATEGORY_META, modes: MODE_META, ai: !!process.env.GEMINI_API_KEY }),
  );
  const ctx = { store, limits };
  for (const routes of [tripRoutes, memberRoutes, stopRoutes, expenseRoutes, exportRoutes, placeRoutes])
    app.use('/api', routes(ctx));

  // The built React app: hashed assets are cached for a year, index.html always revalidates.
  const dist = path.resolve(__dirname, '..', 'client', 'dist');
  if (fs.existsSync(dist)) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get(/^(?!\/api\/).*/, (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, _next) => {
    const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
    if (status >= 500) console.error(err);
    res.status(status).json({
      error: status >= 500 ? 'Something went wrong on our side. Please try again.' : err.message,
      ...(err.extra || {}),
    });
  });
  return app;
}
