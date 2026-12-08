// Starts a real TripSplit server on a free port with a throwaway SQLite file, for integration tests.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import net from 'node:net';

const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer().listen(0, () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

export async function startServer(env = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'tripsplit-test-'));
  const port = await freePort();
  const child = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT: String(port),
      SQLITE_FILE: path.join(dir, 'test.db'),
      DATABASE_URL: '',
      GEMINI_API_KEY: '',
      RATE_LIMIT_MULTIPLIER: '50',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/api/health')).ok) break;
    } catch {
      /* not up yet */
    }
    if (child.exitCode != null) throw new Error('server exited:\n' + log);
    await new Promise((r) => setTimeout(r, 100));
  }
  const api = async (p, { method = 'GET', token, body, headers = {} } = {}) => {
    const r = await fetch(base + '/api' + p, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: 'Bearer ' + token } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await r.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    return { status: r.status, data, headers: r.headers };
  };
  const stop = async () => {
    child.kill();
    await new Promise((r) => (child.exitCode != null ? r() : child.once('exit', r)));
    rmSync(dir, { recursive: true, force: true });
  };
  return { base, api, stop, log: () => log };
}
