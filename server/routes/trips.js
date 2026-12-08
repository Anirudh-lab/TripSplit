// Trips: create, demo, join by code, read, live events, settings, close/reopen.
import express from 'express';
import { MODES, dayOf, legKey, toMinor } from '../../shared/logic.js';
import { mutate } from '../store.js';
import { buildDemoTrip } from '../demo.js';
import { HttpError, bad, wrap, str, isDate, nowLocal } from '../lib/http.js';
import { rid, joinCode, COLORS } from '../lib/ids.js';
import { isAdmin } from '../lib/auth.js';
import { cap, newMember, log, publicTrip, mkStop } from '../lib/trip.js';
import { makeAction, loadTrip } from '../lib/action.js';
import { broadcast, subscribe } from '../realtime.js';
import { geocode } from '../services/geocode.js';

export function tripRoutes({ store, limits }) {
  const router = express.Router();
  const action = makeAction(store);

  router.post(
    '/trips',
    limits.create,
    wrap(async (req, res) => {
      const b = req.body || {};
      const name = str(b.name, 80);
      if (!name) throw bad('Trip name is required');
      if (!str(b.origin) || !str(b.destination)) throw bad('Origin and destination are required');
      if (!isDate(b.startDate) || !isDate(b.endDate)) throw bad('Start and end dates are required');
      if (b.endDate < b.startDate) throw bad('End date must be on or after the start date');
      const currency = /^[A-Z]{3}$/.test(b.currency || '') ? b.currency : 'INR';
      const trip = {
        id: rid(10),
        code: joinCode(),
        name,
        currency,
        startDate: b.startDate,
        endDate: b.endDate,
        status: 'active',
        createdAt: new Date().toISOString(),
        closedAt: null,
        budget: b.budget ? toMinor(b.budget) || null : null,
        members: [],
        stops: [],
        legs: {},
        expenses: [],
        payments: [],
        activity: [],
      };
      const admin = newMember(b.adminName, 'admin', `${b.startDate}T00:00`, trip);
      trip.members.push(admin);
      const [o, d] = await Promise.all([
        geocode(b.origin, 1).catch(() => []),
        geocode(b.destination, 1).catch(() => []),
      ]);
      trip.stops.push(
        mkStop({ name: b.origin, lat: o[0]?.lat, lng: o[0]?.lng, arrival: null, departure: `${b.startDate}T09:00` }),
      );
      trip.stops.push(mkStop({ name: b.destination, lat: d[0]?.lat, lng: d[0]?.lng, arrival: `${b.endDate}T18:00` }));
      trip.legs[legKey(trip.stops[0].id, trip.stops[1].id)] = { mode: MODES.includes(b.mode) ? b.mode : 'train' };
      log(trip, admin, `${admin.name} created the trip`);
      await store.create(trip);
      res.json({ trip: publicTrip(trip, admin), token: admin.token });
    }),
  );

  router.post(
    '/demo',
    limits.create,
    wrap(async (req, res) => {
      const trip = buildDemoTrip({ rid, joinCode, colors: COLORS });
      await store.create(trip);
      const admin = trip.members[0];
      res.json({ trip: publicTrip(trip, admin), token: admin.token });
    }),
  );

  router.get(
    '/join/:code',
    limits.join,
    wrap(async (req, res) => {
      const trip = await store.getByCode(String(req.params.code).toUpperCase());
      if (!trip) throw new HttpError(404, 'No trip found for this code');
      res.json({
        id: trip.id,
        name: trip.name,
        startDate: trip.startDate,
        endDate: trip.endDate,
        status: trip.status,
        memberCount: trip.members.length,
        route: trip.stops.map((s) => s.name),
        admin: trip.members.find(isAdmin)?.name,
      });
    }),
  );

  router.post(
    '/join/:code',
    limits.join,
    wrap(async (req, res) => {
      const found = await store.getByCode(String(req.params.code).toUpperCase());
      if (!found) throw new HttpError(404, 'No trip found for this code');
      const name = str(req.body?.name, 40);
      if (!name) throw bad('Please enter your name');
      let member;
      const { trip } = await mutate(store, found.id, (trip) => {
        if (trip.status === 'closed') throw new HttpError(423, 'This trip is already closed');
        if (trip.members.some((m) => m.name.toLowerCase() === name.toLowerCase() && !m.leftAt))
          throw new HttpError(
            409,
            `Someone named "${name}" is already on this trip. ` +
              'Use a different name, or ask them/the admin for their personal device link.',
          );
        let joined = nowLocal(req);
        // Joining before the trip starts counts as being there from day 1.
        if (dayOf(joined) < trip.startDate) joined = `${trip.startDate}T00:00`;
        cap(trip.members, 'members');
        member = newMember(name, 'member', joined, trip);
        trip.members.push(member);
        log(trip, member, `${member.name} joined the trip (counted from ${dayOf(joined)})`);
      });
      broadcast(trip, member);
      res.json({ trip: publicTrip(trip, member), token: member.token });
    }),
  );

  router.get(
    '/trips/:id',
    wrap(async (req, res) => {
      const { trip, me } = await loadTrip(store, req);
      res.json({ trip: publicTrip(trip, me) });
    }),
  );

  router.get(
    '/trips/:id/events',
    wrap(async (req, res) => {
      const { trip } = await loadTrip(store, req, { allowQuery: true });
      subscribe(trip, req, res);
    }),
  );

  router.patch(
    '/trips/:id',
    action(
      (trip, me, req) => {
        const b = req.body || {};
        if (b.name != null) {
          const n = str(b.name, 80);
          if (!n) throw bad('Trip name is required');
          trip.name = n;
        }
        if (b.startDate != null) {
          if (!isDate(b.startDate)) throw bad('Invalid start date');
          trip.startDate = b.startDate;
        }
        if (b.endDate != null) {
          if (!isDate(b.endDate)) throw bad('Invalid end date');
          trip.endDate = b.endDate;
        }
        if (trip.endDate < trip.startDate) throw bad('End date must be on or after the start date');
        if (b.currency != null) {
          if (!/^[A-Z]{3}$/.test(b.currency)) throw bad('Invalid currency');
          trip.currency = b.currency;
        }
        if (b.budget !== undefined) trip.budget = b.budget ? toMinor(b.budget) || null : null;
        log(trip, me, `${me.name} updated trip settings`);
      },
      { admin: true },
    ),
  );

  router.post(
    '/trips/:id/close',
    action(
      (trip, me) => {
        trip.status = 'closed';
        trip.closedAt = new Date().toISOString();
        log(trip, me, `${me.name} closed the trip — final settlement generated`);
      },
      { admin: true },
    ),
  );
  router.post(
    '/trips/:id/reopen',
    action(
      (trip, me) => {
        trip.status = 'active';
        trip.closedAt = null;
        log(trip, me, `${me.name} reopened the trip`);
      },
      { admin: true },
    ),
  );
  router.post(
    '/trips/:id/regenerate-code',
    action(
      (trip, me) => {
        trip.code = joinCode();
        log(trip, me, `${me.name} generated a new invite code`);
      },
      { admin: true },
    ),
  );

  return router;
}
