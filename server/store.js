// Persistence: each trip is one JSON document with a version number (optimistic concurrency).
// Production: PostgreSQL via DATABASE_URL. Local dev: Node's built-in SQLite (file ./data/tripsplit.db).

import fs from 'node:fs';
import path from 'node:path';

export class Conflict extends Error {}

async function makePg(url) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({
    connectionString: url,
    ssl: /localhost|127\.0\.0\.1/.test(url) || process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: false },
    max: 5,
  });
  await pool.query(`CREATE TABLE IF NOT EXISTS trips (
    id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, data JSONB NOT NULL,
    version INTEGER NOT NULL DEFAULT 1, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  return {
    kind: 'postgres',
    async get(id) {
      const r = await pool.query('SELECT data, version FROM trips WHERE id=$1', [id]);
      return r.rows[0] ? { ...r.rows[0].data, version: r.rows[0].version } : null;
    },
    async getByCode(code) {
      const r = await pool.query('SELECT data, version FROM trips WHERE code=$1', [code]);
      return r.rows[0] ? { ...r.rows[0].data, version: r.rows[0].version } : null;
    },
    async create(trip) {
      const { version: _v, ...data } = trip;
      await pool.query('INSERT INTO trips (id, code, data, version) VALUES ($1,$2,$3,1)', [trip.id, trip.code, data]);
    },
    async save(trip, expectedVersion) {
      const { version: _v, ...data } = trip;
      const r = await pool.query(
        'UPDATE trips SET data=$1, version=version+1, updated_at=now() WHERE id=$2 AND version=$3',
        [data, trip.id, expectedVersion],
      );
      if (r.rowCount !== 1) throw new Conflict('version conflict');
    },
  };
}

async function makeSqlite(file) {
  const { DatabaseSync } = await import('node:sqlite');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS trips (id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, data TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  const parse = (r) => (r ? { ...JSON.parse(r.data), version: r.version } : null);
  const qGet = db.prepare('SELECT data, version FROM trips WHERE id=?');
  const qCode = db.prepare('SELECT data, version FROM trips WHERE code=?');
  const qIns = db.prepare('INSERT INTO trips (id, code, data, version) VALUES (?,?,?,1)');
  const qUpd = db.prepare(
    'UPDATE trips SET data=?, version=version+1, updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=?',
  );
  return {
    kind: 'sqlite',
    async get(id) {
      return parse(qGet.get(id));
    },
    async getByCode(code) {
      return parse(qCode.get(code));
    },
    async create(trip) {
      const { version: _v, ...d } = trip;
      qIns.run(trip.id, trip.code, JSON.stringify(d));
    },
    async save(trip, expectedVersion) {
      const { version: _v, ...d } = trip;
      const r = qUpd.run(JSON.stringify(d), trip.id, expectedVersion);
      if (r.changes !== 1) throw new Conflict('version conflict');
    },
  };
}

export async function createStore() {
  if (process.env.DATABASE_URL) return makePg(process.env.DATABASE_URL);
  return makeSqlite(process.env.SQLITE_FILE || path.resolve('data', 'tripsplit.db'));
}

/**
 * Serialised read-modify-write for one trip.
 * - an in-process queue per trip means concurrent requests never interleave on one server
 * - the version check (compare-and-swap) protects against other server instances; we retry on conflict
 */
const queues = new Map();
export function mutate(store, id, fn) {
  const prev = queues.get(id) || Promise.resolve();
  const run = prev
    .catch(() => {})
    .then(async () => {
      for (let attempt = 0; attempt < 5; attempt++) {
        const trip = await store.get(id);
        if (!trip) {
          const e = new Error('Trip not found');
          e.status = 404;
          throw e;
        }
        const v = trip.version;
        const result = await fn(trip);
        try {
          await store.save(trip, v);
          trip.version = v + 1;
          return { trip, result };
        } catch (e) {
          if (!(e instanceof Conflict)) throw e;
        }
      }
      const e = new Error('The trip is busy, please retry');
      e.status = 409;
      throw e;
    });
  queues.set(id, run);
  run
    .finally(() => {
      if (queues.get(id) === run) queues.delete(id);
    })
    .catch(() => {});
  return run;
}
