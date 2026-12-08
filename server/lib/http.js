// Small HTTP helpers shared by every route: errors, async wrapper and input parsing.
import { toMinor } from '../../shared/logic.js';

/** An error with an HTTP status; `extra` is merged into the JSON error body. */
export class HttpError extends Error {
  constructor(status, msg, extra) {
    super(msg);
    this.status = status;
    this.extra = extra;
  }
}
export const bad = (msg) => new HttpError(400, msg);

/** Pass rejected promises from async route handlers to Express's error handler. */
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Trimmed string, at most `max` characters ('' for null/undefined). */
export const str = (v, max = 200) => (v == null ? '' : String(v).trim().slice(0, max));
export const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
export const isDT = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v);

/** Optional date or date-time: null when empty, 400 when malformed. */
export function optDT(v) {
  if (!v) return null;
  if (!isDT(v)) throw bad('Invalid date/time');
  return v.slice(0, 16);
}

/** The client's local wall-clock time ("YYYY-MM-DDTHH:mm") if it sent one, else server time. */
export function nowLocal(req) {
  const v = req.body?.nowLocal;
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)
    ? v.slice(0, 16)
    : new Date().toISOString().slice(0, 16);
}

/** Money over the API: integers are minor units (paise); strings are user-entered major units ("1,250.50"). */
export const money = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? v : NaN) : toMinor(v));
