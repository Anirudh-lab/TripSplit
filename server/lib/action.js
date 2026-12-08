// The read-modify-write wrapper used by every route that changes a trip.
import { mutate } from '../store.js';
import { broadcast } from '../realtime.js';
import { auth, requireAdmin, requireOpen } from './auth.js';
import { HttpError, wrap } from './http.js';
import { publicTrip } from './trip.js';

/**
 * Build route handlers that load the trip, authenticate, run `fn` (which mutates the trip),
 * persist it with a version check, notify other devices, and reply with the updated trip.
 */
export function makeAction(store) {
  return (fn, { admin = false, open = false } = {}) =>
    wrap(async (req, res) => {
      let meOut;
      const { trip, result } = await mutate(store, req.params.id, async (trip) => {
        const me = auth(trip, req);
        if (admin) requireAdmin(me);
        if (open) requireOpen(trip);
        meOut = me;
        return fn(trip, me, req);
      });
      broadcast(trip, meOut);
      res.json({
        trip: publicTrip(
          trip,
          trip.members.find((m) => m.id === meOut.id),
        ),
        result: result ?? null,
      });
    });
}

/** Load a trip and authenticate the caller, for read-only routes. */
export async function loadTrip(store, req, opts) {
  const trip = await store.get(req.params.id);
  if (!trip) throw new HttpError(404, 'Trip not found');
  return { trip, me: auth(trip, req, opts) };
}
