// Members: add, edit, roles, leave/rejoin (with the early-leaver re-split), remove, personal device links.
import express from 'express';
import { dayOf } from '../../shared/logic.js';
import { HttpError, bad, wrap, str, optDT, nowLocal } from '../lib/http.js';
import { isAdmin, requireAdmin, requireOpen } from '../lib/auth.js';
import { cap, newMember, log } from '../lib/trip.js';
import { makeAction, loadTrip } from '../lib/action.js';

export function memberRoutes({ store }) {
  const router = express.Router();
  const action = makeAction(store);

  router.post(
    '/trips/:id/members',
    action(
      (trip, me, req) => {
        const name = str(req.body?.name, 40);
        if (!name) throw bad('Name is required');
        if (trip.members.some((m) => m.name.toLowerCase() === name.toLowerCase()))
          throw bad(`"${name}" is already on this trip`);
        const joinedAt = optDT(req.body?.joinedAt) || nowLocal(req);
        cap(trip.members, 'members');
        const m = newMember(name, 'member', joinedAt, trip);
        trip.members.push(m);
        log(trip, me, `${me.name} added ${m.name} (joined ${dayOf(joinedAt)})`);
        return { id: m.id };
      },
      { admin: true, open: true },
    ),
  );

  router.patch(
    '/trips/:id/members/:mid',
    action((trip, me, req) => {
      const m = trip.members.find((x) => x.id === req.params.mid);
      if (!m) throw new HttpError(404, 'Member not found');
      const b = req.body || {};
      const self = m.id === me.id;
      if (!self && !isAdmin(me)) throw new HttpError(403, 'Only the Trip Admin can edit other members');
      const changes = [];
      if (b.name != null) {
        const n = str(b.name, 40);
        if (!n) throw bad('Name is required');
        m.name = n;
        changes.push('name');
      }
      if (b.role != null) {
        requireAdmin(me);
        if (!['admin', 'member'].includes(b.role)) throw bad('Invalid role');
        if (m.role === 'admin' && b.role === 'member' && trip.members.filter(isAdmin).length === 1)
          throw bad('A trip needs at least one admin');
        m.role = b.role;
        changes.push(`role → ${b.role}`);
      }
      if (b.joinedAt !== undefined) {
        requireAdmin(me);
        requireOpen(trip);
        m.joinedAt = optDT(b.joinedAt) || `${trip.startDate}T00:00`;
        changes.push(`joined → ${dayOf(m.joinedAt)}`);
      }
      log(trip, me, `${me.name} updated ${m.name} (${changes.join(', ') || 'no changes'})`);
    }),
  );

  // Mark as left from a date: they stop being charged for later expenses.
  router.post(
    '/trips/:id/members/:mid/leave',
    action(
      (trip, me, req) => {
        const m = trip.members.find((x) => x.id === req.params.mid);
        if (!m) throw new HttpError(404, 'Member not found');
        if (m.id !== me.id && !isAdmin(me))
          throw new HttpError(403, 'Only the Trip Admin can mark someone else as left');
        const leftAt = optDT(req.body?.leftAt) || nowLocal(req);
        if (dayOf(leftAt) < dayOf(m.joinedAt)) throw bad('Leave date is before their join date');
        m.leftAt = leftAt;
        // Remove them from later equal/weighted expenses. Fixed, pre-booked costs and exact splits are left as entered but flagged for review.
        const adjusted = [],
          needsReview = [];
        for (const e of trip.expenses) {
          if (dayOf(e.date) <= dayOf(leftAt) || !e.participants.includes(m.id)) continue;
          if (e.fixed) {
            needsReview.push(`${e.title} (fixed cost)`);
            continue;
          }
          if (e.splitType === 'exact') {
            needsReview.push(e.title);
            continue;
          }
          if (e.participants.length === 1) {
            needsReview.push(e.title);
            continue;
          }
          e.participants = e.participants.filter((p) => p !== m.id);
          e.rev = (e.rev || 1) + 1;
          adjusted.push(e.title);
        }
        log(
          trip,
          me,
          `${m.name} marked as left on ${dayOf(leftAt)}${adjusted.length ? ` — removed from ${adjusted.length} later expense(s)` : ''}${needsReview.length ? ` — please review: ${needsReview.join(', ')}` : ''}`,
        );
        return { adjusted, needsReview };
      },
      { open: true },
    ),
  );
  router.post(
    '/trips/:id/members/:mid/rejoin',
    action(
      (trip, me, req) => {
        const m = trip.members.find((x) => x.id === req.params.mid);
        if (!m) throw new HttpError(404, 'Member not found');
        if (m.id !== me.id && !isAdmin(me)) throw new HttpError(403, 'Only the Trip Admin can do this');
        m.leftAt = null;
        log(trip, me, `${m.name} is active on the trip again`);
      },
      { open: true },
    ),
  );
  router.delete(
    '/trips/:id/members/:mid',
    action(
      (trip, me, req) => {
        const m = trip.members.find((x) => x.id === req.params.mid);
        if (!m) throw new HttpError(404, 'Member not found');
        if (m.id === me.id) throw bad('You cannot remove yourself — mark yourself as left instead');
        const used =
          trip.expenses.some((e) => e.paidBy === m.id || e.participants.includes(m.id)) ||
          trip.payments.some((p) => p.from === m.id || p.to === m.id);
        if (used) throw bad(`${m.name} is part of expenses — mark them as left instead of removing`);
        trip.members = trip.members.filter((x) => x.id !== m.id);
        log(trip, me, `${me.name} removed ${m.name}`);
      },
      { admin: true, open: true },
    ),
  );

  // Personal device link (lets a member — or an admin-added friend — open the trip on their own phone)
  router.get(
    '/trips/:id/members/:mid/link',
    wrap(async (req, res) => {
      const { trip, me } = await loadTrip(store, req);
      const m = trip.members.find((x) => x.id === req.params.mid);
      if (!m) throw new HttpError(404, 'Member not found');
      if (m.id !== me.id && !isAdmin(me)) throw new HttpError(403, "Only the Trip Admin can get someone else's link");
      res.json({ token: m.token });
    }),
  );

  return router;
}
