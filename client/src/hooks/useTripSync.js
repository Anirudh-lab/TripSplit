// Keeps one trip in sync with the server: initial load, live updates, fallbacks and mutations.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, rememberTrip } from '../api.js';

const RECONNECT_MS = 4000;
const POLL_MS = 30000;

/**
 * Live trip data for this device.
 * - Server-Sent Events push "a new version exists"; the hook then reloads the trip.
 * - Bursts of updates are coalesced: at most one request in flight, plus one follow-up.
 * - Polling (only while the live connection is down) and reloading when the tab becomes visible are fallbacks.
 * Returns the trip, an error (401/404/network), whether live sync is connected, `load` and `run` (for changes).
 */
export function useTripSync({ id, token, fromDeviceLink, toast }) {
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState(null);
  const [live, setLive] = useState(false);
  const versionRef = useRef(0);
  const inflight = useRef(null);
  const again = useRef(false);
  const hasTrip = useRef(false);

  /** Accept a trip from the server unless it is older than what we already show. */
  const apply = useCallback((t) => {
    if (!t || t.version < versionRef.current) return;
    versionRef.current = t.version;
    hasTrip.current = true;
    setTrip(t);
  }, []);

  const fetchTrip = useCallback(async () => {
    try {
      const r = await api(`/trips/${id}`, { token });
      apply(r.trip);
      rememberTrip(r.trip, token);
      // A personal device link carries the token in the URL; drop it once the identity is saved.
      if (fromDeviceLink) history.replaceState(null, '', `#/t/${id}`);
      setError(null);
    } catch (e) {
      // Keep showing the last good copy on a network blip; access errors always win.
      if (e.status === 401 || e.status === 404 || !hasTrip.current) setError(e);
    }
  }, [id, token, apply, fromDeviceLink]);

  const load = useCallback(async () => {
    if (!token) {
      setError({ status: 401, message: 'You are not a member of this trip on this device.' });
      return;
    }
    if (inflight.current) {
      again.current = true;
      return inflight.current;
    }
    inflight.current = fetchTrip();
    try {
      await inflight.current;
    } finally {
      inflight.current = null;
    }
    if (again.current) {
      again.current = false;
      load();
    }
  }, [token, fetchTrip]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!token) return undefined;
    let es;
    let retry;
    let closed = false;
    let isLive = false;
    const connect = () => {
      es = new EventSource(`/api/trips/${id}/events?token=${encodeURIComponent(token)}`);
      es.addEventListener('hello', (ev) => {
        const wasDown = !isLive;
        isLive = true;
        setLive(true);
        if (wasDown && JSON.parse(ev.data).version > versionRef.current) load(); // catch up after a reconnect
      });
      es.addEventListener('update', (ev) => {
        if (JSON.parse(ev.data).version > versionRef.current) load();
      });
      es.onerror = () => {
        isLive = false;
        setLive(false);
        es.close();
        if (!closed) retry = setTimeout(connect, RECONNECT_MS);
      };
    };
    connect();
    const poll = setInterval(() => {
      if (!isLive) load();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      closed = true;
      es?.close();
      clearTimeout(retry);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [id, token, load]);

  /** Send a change. Returns the server's result (or true), or null after showing the error. */
  const run = useCallback(
    async (method, path, body, success) => {
      try {
        const r = await api(`/trips/${id}${path}`, { method, body: body || {}, token });
        apply(r.trip);
        if (success) toast(success, 'success');
        return r.result ?? true;
      } catch (e) {
        toast(e.message, 'error', 5000);
        // Someone else changed or removed it, or the trip closed: show the latest version.
        if (e.status === 409 || e.status === 404 || e.status === 423) load();
        return null;
      }
    },
    [id, token, apply, load, toast],
  );

  return { trip, error, live, load, run };
}
