// Building blocks for the trip document: members, activity log, stops, legs, expenses and size limits.
import { legKey } from '../../shared/logic.js';
import { bad, money, optDT, str, isDT } from './http.js';
import { COLORS, rid } from './ids.js';
import { isAdmin } from './auth.js';

// Size caps keep each trip document small and fast to load, and stop abuse.
export const LIMITS = { members: 50, stops: 60, expenses: 3000, payments: 2000 };
export function cap(list, key) {
  if (list.length >= LIMITS[key]) throw bad(`This trip has reached the limit of ${LIMITS[key]} ${key}`);
}

export function newMember(name, role, joinedAt, trip) {
  return {
    id: rid(8),
    name: str(name, 40) || 'Traveller',
    role,
    joinedAt,
    leftAt: null,
    token: rid(24),
    color: COLORS[(trip?.members?.length || 0) % COLORS.length],
    createdAt: new Date().toISOString(),
  };
}
export function log(trip, who, text) {
  trip.activity = trip.activity || [];
  trip.activity.unshift({ id: rid(6), at: new Date().toISOString(), who: who?.id || null, text });
  trip.activity.length = Math.min(trip.activity.length, 300);
}
/** The trip as sent to a browser: member tokens removed, plus who "me" is. */
export function publicTrip(trip, me) {
  const { members, ...rest } = trip;
  return {
    ...rest,
    members: members.map(({ token: _token, ...m }) => m),
    me: me ? { id: me.id, role: me.role, name: me.name } : null,
  };
}

export function mkStop(s) {
  return {
    id: rid(8),
    name: str(s.name, 80),
    lat: Number.isFinite(+s.lat) && s.lat !== null && s.lat !== '' ? +s.lat : null,
    lng: Number.isFinite(+s.lng) && s.lng !== null && s.lng !== '' ? +s.lng : null,
    arrival: s.arrival ? optDT(s.arrival) : null,
    departure: s.departure ? optDT(s.departure) : null,
    notes: str(s.notes, 1000),
    rev: 1,
  };
}
export function validateStopTimes(s) {
  if (s.arrival && s.departure && s.departure < s.arrival) throw bad('Departure must be after arrival');
}

/** After removal/reorder, keep modes for legs that still exist; new adjacencies default to car. */
export function rebuildLegs(trip) {
  const legs = {};
  for (let i = 0; i < trip.stops.length - 1; i++) {
    const k = legKey(trip.stops[i].id, trip.stops[i + 1].id);
    legs[k] = trip.legs[k] || trip.legs[legKey(trip.stops[i + 1].id, trip.stops[i].id)] || { mode: 'car' };
  }
  trip.legs = legs;
}

/** Parse and normalise an expense from a request body (validation happens in shared/logic.js). */
export function readExpense(b, trip) {
  const amount = money(b.amount);
  const e = {
    title: str(b.title, 80),
    amount,
    category: b.category,
    date: isDT(b.date) ? b.date.slice(0, 10) : '',
    paidBy: b.paidBy,
    splitType: b.splitType || 'equal',
    participants: Array.isArray(b.participants) ? [...new Set(b.participants)] : [],
    exact: null,
    shares: null,
    fixed: !!b.fixed,
    notes: str(b.notes, 500),
    stopId: trip.stops.some((s) => s.id === b.stopId) ? b.stopId : null,
  };
  if (e.splitType === 'exact') {
    e.exact = {};
    for (const p of e.participants) {
      const v = money(b.exact?.[p] ?? 0);
      if (Number.isNaN(v)) throw bad('Invalid exact amount');
      e.exact[p] = v;
    }
  }
  if (e.splitType === 'shares') {
    e.shares = {};
    for (const p of e.participants) {
      const v = Number(b.shares?.[p] ?? 1);
      if (!(v >= 0) || v > 100) throw bad('Invalid share weight');
      e.shares[p] = v;
    }
  }
  return e;
}
export const canEditExpense = (me, e) => isAdmin(me) || e.createdBy === me.id || e.paidBy === me.id;
