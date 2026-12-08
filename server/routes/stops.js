// The route: add (including in the middle), edit, remove and reorder stops; set the travel mode of each leg.
import express from 'express';
import { MODES, MODE_META, legKey } from '../../shared/logic.js';
import { HttpError, bad, wrap, str, optDT } from '../lib/http.js';
import { checkRev } from '../lib/auth.js';
import { cap, log, mkStop, validateStopTimes, rebuildLegs } from '../lib/trip.js';
import { makeAction } from '../lib/action.js';
import { geocode } from '../services/geocode.js';

export function stopRoutes({ store }) {
  const router = express.Router();
  const action = makeAction(store);

  router.post(
    '/trips/:id/stops',
    wrap(async (req, res, next) => {
      // geocode outside the trip lock so a slow geocoder never blocks other edits
      const b = req.body || {};
      if (!str(b.name)) throw bad('Stop name is required');
      if (b.lat == null || b.lng == null) {
        const g = await geocode(b.name, 1).catch(() => []);
        if (g[0]) {
          b.lat = g[0].lat;
          b.lng = g[0].lng;
        }
      }
      next();
    }),
    action(
      (trip, me, req) => {
        const b = req.body || {};
        cap(trip.stops, 'stops');
        const stop = mkStop(b);
        validateStopTimes(stop);
        let idx = Number.isInteger(b.index) ? b.index : trip.stops.length;
        // `afterId` is more robust than an index when several people edit at once
        if (b.afterId) {
          const i = trip.stops.findIndex((s) => s.id === b.afterId);
          if (i >= 0) idx = i + 1;
        }
        idx = Math.max(0, Math.min(trip.stops.length, idx));
        const prev = trip.stops[idx - 1],
          next = trip.stops[idx];
        const inherited = prev && next ? trip.legs[legKey(prev.id, next.id)]?.mode : null;
        trip.stops.splice(idx, 0, stop);
        if (prev && next) delete trip.legs[legKey(prev.id, next.id)];
        if (prev)
          trip.legs[legKey(prev.id, stop.id)] = { mode: MODES.includes(b.modeIn) ? b.modeIn : inherited || 'car' };
        if (next)
          trip.legs[legKey(stop.id, next.id)] = { mode: MODES.includes(b.modeOut) ? b.modeOut : inherited || 'car' };
        log(
          trip,
          me,
          `${me.name} added stop ${stop.name}${prev && next ? ` between ${prev.name} and ${next.name}` : ''}`,
        );
        return { id: stop.id };
      },
      { open: true },
    ),
  );

  router.patch(
    '/trips/:id/stops/:sid',
    wrap(async (req, res, next) => {
      // renamed without picking a search result: try to locate it on the map
      const b = req.body || {};
      if (b.name && (b.lat == null || b.lng == null)) {
        const g = await geocode(b.name, 1).catch(() => []);
        if (g[0]) {
          b.lat = g[0].lat;
          b.lng = g[0].lng;
        } else {
          delete b.lat;
          delete b.lng;
        }
      }
      next();
    }),
    action(
      (trip, me, req) => {
        const s = trip.stops.find((x) => x.id === req.params.sid);
        if (!s) throw new HttpError(404, 'This stop was removed by someone else');
        const b = req.body || {};
        checkRev(s, b.rev);
        if (b.name != null) {
          const n = str(b.name, 80);
          if (!n) throw bad('Stop name is required');
          if (n !== s.name && b.lat === undefined) {
            s.lat = null;
            s.lng = null;
          }
          s.name = n;
        }
        if (b.lat !== undefined) {
          s.lat = b.lat == null ? null : +b.lat;
          s.lng = b.lng == null ? null : +b.lng;
        }
        if (b.arrival !== undefined) s.arrival = optDT(b.arrival);
        if (b.departure !== undefined) s.departure = optDT(b.departure);
        if (b.notes !== undefined) s.notes = str(b.notes, 1000);
        validateStopTimes(s);
        s.rev = (s.rev || 1) + 1;
        log(trip, me, `${me.name} edited stop ${s.name}`);
      },
      { open: true },
    ),
  );

  router.delete(
    '/trips/:id/stops/:sid',
    action(
      (trip, me, req) => {
        const i = trip.stops.findIndex((x) => x.id === req.params.sid);
        if (i < 0) throw new HttpError(404, 'This stop was already removed');
        if (trip.stops.length <= 2) throw bad('A route needs at least an origin and a destination');
        const [s] = trip.stops.splice(i, 1);
        rebuildLegs(trip);
        log(trip, me, `${me.name} removed stop ${s.name}`);
      },
      { open: true },
    ),
  );

  router.post(
    '/trips/:id/stops/:sid/move',
    action(
      (trip, me, req) => {
        const i = trip.stops.findIndex((x) => x.id === req.params.sid);
        if (i < 0) throw new HttpError(404, 'This stop was removed by someone else');
        let to = Number(req.body?.toIndex);
        if (!Number.isInteger(to)) throw bad('Invalid position');
        to = Math.max(0, Math.min(trip.stops.length - 1, to));
        const [s] = trip.stops.splice(i, 1);
        trip.stops.splice(to, 0, s);
        rebuildLegs(trip);
        log(trip, me, `${me.name} moved ${s.name} to position ${to + 1}`);
      },
      { open: true },
    ),
  );

  router.put(
    '/trips/:id/legs/:from/:to',
    action(
      (trip, me, req) => {
        const { from, to } = req.params;
        const i = trip.stops.findIndex((s) => s.id === from);
        if (i < 0 || trip.stops[i + 1]?.id !== to)
          throw new HttpError(409, 'The route changed while you were editing — please try again');
        const b = req.body || {};
        const k = legKey(from, to);
        const leg = trip.legs[k] || { mode: 'car' };
        if (b.mode != null) {
          if (!MODES.includes(b.mode)) throw bad('Invalid travel mode');
          leg.mode = b.mode;
        }
        if (b.notes != null) leg.notes = str(b.notes, 300);
        trip.legs[k] = leg;
        log(
          trip,
          me,
          `${me.name} set ${trip.stops[i].name} → ${trip.stops[i + 1].name} to ${MODE_META[leg.mode].label}`,
        );
      },
      { open: true },
    ),
  );

  return router;
}
