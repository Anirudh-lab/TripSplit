// Place search for the stop form, and "Explore" suggestions for a stop.
import express from 'express';
import { HttpError, wrap } from '../lib/http.js';
import { loadTrip } from '../lib/action.js';
import { geocode } from '../services/geocode.js';
import { getInsights } from '../services/insights.js';

export function placeRoutes({ store, limits }) {
  const router = express.Router();

  router.get(
    '/geocode',
    limits.geocode,
    wrap(async (req, res) => {
      try {
        res.json({ results: await geocode(req.query.q) });
      } catch {
        res.json({ results: [], error: 'Place search is unavailable right now — you can still add the stop by name.' });
      }
    }),
  );

  router.get(
    '/trips/:id/stops/:sid/insights',
    wrap(async (req, res) => {
      const { trip } = await loadTrip(store, req);
      const stop = trip.stops.find((x) => x.id === req.params.sid);
      if (!stop) throw new HttpError(404, 'Stop not found');
      res.json(await getInsights(stop.name));
    }),
  );

  return router;
}
