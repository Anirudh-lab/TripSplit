// Pure helpers for the expense form: the starting draft, the live share preview and the request body.
import { computeShares, isActiveOn, toMinor } from '../../../../shared/logic.js';

export const SPLIT_TYPES = [
  ['equal', 'Equal'],
  ['exact', 'Exact'],
  ['shares', 'Shares'],
];

/** IDs of the members who were on the trip on `date` (the late-joiner / early-leaver default). */
export const activeOn = (trip, date) => trip.members.filter((m) => isActiveOn(m, date)).map((m) => m.id);

/** Keep a date inside the trip's dates. */
export const clampToTrip = (trip, d) => (d < trip.startDate ? trip.startDate : d > trip.endDate ? trip.endDate : d);

/** The form state for a new expense (dated `date`) or for editing `expense`. Amounts are shown in major units. */
export function initialDraft({ expense, trip, me, date }) {
  return {
    title: expense?.title || '',
    amount: expense ? (expense.amount / 100).toString() : '',
    category: expense?.category || 'food',
    date,
    paidBy: expense?.paidBy || me.id,
    splitType: expense?.splitType || 'equal',
    participants: expense?.participants || activeOn(trip, date),
    exact: Object.fromEntries(Object.entries(expense?.exact || {}).map(([k, v]) => [k, (v / 100).toString()])),
    shares: expense?.shares || {},
    fixed: expense?.fixed || false,
    notes: expense?.notes || '',
    stopId: expense?.stopId || '',
  };
}

/** Exact amounts in paise for the selected people (blank or invalid counts as 0). */
export const exactMinor = (f) => Object.fromEntries(f.participants.map((p) => [p, toMinor(f.exact[p] || 0) || 0]));

/** Share weights for the selected people (default 1). */
export const shareWeights = (f) => Object.fromEntries(f.participants.map((p) => [p, Number(f.shares[p] ?? 1)]));

/** Each person's share in paise, exactly as the server will compute it. */
export function previewShares(f, amount, memberOrder) {
  if (!(amount > 0)) return {};
  const draft = {
    amount,
    splitType: f.splitType,
    participants: f.participants,
    exact: exactMinor(f),
    shares: shareWeights(f),
  };
  return computeShares(draft, memberOrder);
}

/** The API request body for this draft. */
export function toRequestBody(f, amount) {
  return {
    title: f.title,
    amount,
    category: f.category,
    date: f.date,
    paidBy: f.paidBy,
    splitType: f.splitType,
    participants: f.participants,
    fixed: f.fixed,
    notes: f.notes,
    stopId: f.stopId || null,
    exact: f.splitType === 'exact' ? exactMinor(f) : undefined,
    shares: f.splitType === 'shares' ? shareWeights(f) : undefined,
  };
}
