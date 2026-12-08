// Authentication and authorisation for trip members.
import crypto from 'node:crypto';
import { HttpError } from './http.js';

const sameToken = (a, b) => {
  const x = Buffer.from(String(a)),
    y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Tokens travel in the Authorization header. Only the event stream (EventSource can't set headers) may use ?token=. */
export function auth(trip, req, { allowQuery = false } = {}) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : allowQuery ? req.query.token : null;
  const me = token && trip.members.find((m) => sameToken(m.token, token));
  if (!me) throw new HttpError(401, 'You are not a member of this trip. Ask for the invite link.');
  return me;
}
export const isAdmin = (m) => m.role === 'admin';
export function requireAdmin(me) {
  if (!isAdmin(me)) throw new HttpError(403, 'Only the Trip Admin can do this');
}
export function requireOpen(trip) {
  if (trip.status === 'closed')
    throw new HttpError(423, 'This trip is closed. The admin can reopen it to make changes.');
}
export function checkRev(entity, rev) {
  if (rev != null && entity.rev != null && Number(rev) !== entity.rev)
    throw new HttpError(
      409,
      'Someone else changed this just now — reloaded the latest version, please review and save again.',
      { current: entity },
    );
}
