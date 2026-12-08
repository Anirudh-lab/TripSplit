// TripSplit core money + route logic.
// Pure, deterministic functions shared by the server (source of truth) and the client (previews).
// All money is handled as INTEGER minor units (e.g. paise) — never floats.

/** Currencies offered when creating a trip (ISO 4217 codes). */
export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'THB', 'JPY', 'AUD', 'CAD'];
export const CATEGORIES = ['stay', 'food', 'transport', 'activities', 'shopping', 'other'];
export const MODES = ['car', 'bus', 'train', 'flight', 'bike', 'walk'];
export const MODE_META = {
  car: { label: 'Car / Cab', icon: '🚗', kmh: 55, road: 1.25 },
  bus: { label: 'Bus', icon: '🚌', kmh: 45, road: 1.25 },
  train: { label: 'Train', icon: '🚆', kmh: 60, road: 1.2 },
  flight: { label: 'Flight', icon: '✈️', kmh: 650, road: 1.0, overheadH: 2.5 },
  bike: { label: 'Bike / Two-wheeler', icon: '🛵', kmh: 40, road: 1.25 },
  walk: { label: 'Walking', icon: '🚶', kmh: 4.5, road: 1.2 },
};
export const CATEGORY_META = {
  stay: { label: 'Stay', icon: '🏨', color: '#6366f1' },
  food: { label: 'Food', icon: '🍛', color: '#f97316' },
  transport: { label: 'Transport', icon: '🚕', color: '#0ea5e9' },
  activities: { label: 'Activities', icon: '🎟️', color: '#22c55e' },
  shopping: { label: 'Shopping', icon: '🛍️', color: '#ec4899' },
  other: { label: 'Other', icon: '📦', color: '#64748b' },
};

/** Parse a user-entered amount ("1,234.5") into integer minor units. Returns NaN if invalid. */
export function toMinor(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value * 100) : NaN;
  const s = String(value ?? '').replace(/[,\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return NaN;
  const [i, f = ''] = s.split('.');
  return parseInt(i, 10) * 100 + parseInt((f + '00').slice(0, 2), 10);
}

export function formatMoney(minor, currency = 'INR') {
  const v = (minor || 0) / 100;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
      minimumFractionDigits: v % 1 === 0 ? 0 : 2,
    }).format(v);
  } catch {
    return `${currency} ${v.toFixed(2)}`;
  }
}

/** YYYY-MM-DD part of a date or datetime string. */
export const dayOf = (s) => (s ? String(s).slice(0, 10) : '');

/**
 * Late-joiner / early-leaver rule (inclusive by day):
 * a member is active for an expense dated D iff joinDay <= D and (not left, or D <= leftDay).
 * They are included on the day they join and on the day they leave.
 */
export function isActiveOn(member, date) {
  const d = dayOf(date);
  if (!d) return true;
  if (member.joinedAt && dayOf(member.joinedAt) > d) return false;
  if (member.leftAt && d > dayOf(member.leftAt)) return false;
  return true;
}

export function eligibleMembers(trip, date) {
  return trip.members.filter((m) => isActiveOn(m, date));
}

/**
 * Compute each participant's share in minor units. Shares ALWAYS sum exactly to the total.
 * equal : floor division, leftover paise go one each to the first participants (stable member order)
 * exact : user-provided amounts, must sum to total
 * shares: weighted (e.g. 2 for a couple); largest-remainder method for leftover paise
 */
export function computeShares(expense, memberOrder = null) {
  const total = expense.amount;
  let ids = [...new Set(expense.participants || [])];
  if (memberOrder) ids.sort((a, b) => memberOrder.indexOf(a) - memberOrder.indexOf(b));
  const out = {};
  if (!ids.length) return out;
  if (expense.splitType === 'exact') {
    for (const id of ids) out[id] = Math.round(Number(expense.exact?.[id] || 0));
    return out;
  }
  if (expense.splitType === 'shares') {
    const w = ids.map((id) => Math.max(0, Number(expense.shares?.[id] ?? 1)));
    const W = w.reduce((a, b) => a + b, 0);
    if (W <= 0) return computeShares({ ...expense, splitType: 'equal' }, memberOrder);
    const raw = ids.map((id, i) => (total * w[i]) / W);
    const base = raw.map(Math.floor);
    let left = total - base.reduce((a, b) => a + b, 0);
    const order = raw.map((r, i) => [r - base[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let k = 0; k < left; k++) base[order[k % order.length][1]] += 1;
    ids.forEach((id, i) => (out[id] = base[i]));
    return out;
  }
  const n = ids.length;
  const base = Math.floor(total / n);
  const rem = total - base * n;
  ids.forEach((id, i) => (out[id] = base + (i < rem ? 1 : 0)));
  return out;
}

/** Validate an expense against a trip. Returns list of error strings (empty = ok). */
export function validateExpense(trip, e, { isAdmin = false, preapproved = [] } = {}) {
  const errs = [];
  const ids = new Set(trip.members.map((m) => m.id));
  if (!e.title || !String(e.title).trim()) errs.push('Title is required');
  if (!Number.isInteger(e.amount) || e.amount <= 0) errs.push('Amount must be a positive number');
  if (!CATEGORIES.includes(e.category)) errs.push('Invalid category');
  if (!/^\d{4}-\d{2}-\d{2}/.test(e.date || '')) errs.push('Date is required');
  if (!ids.has(e.paidBy)) errs.push('Payer must be a trip member');
  if (!Array.isArray(e.participants) || !e.participants.length) errs.push('Select at least one person to split with');
  for (const p of e.participants || []) if (!ids.has(p)) errs.push('Unknown participant');
  if (!['equal', 'exact', 'shares'].includes(e.splitType)) errs.push('Invalid split type');
  if (errs.length) return errs;
  if (e.splitType === 'exact') {
    const shares = computeShares(e);
    const sum = Object.values(shares).reduce((a, b) => a + b, 0);
    if (Object.values(shares).some((v) => !Number.isInteger(v) || v < 0))
      errs.push('Exact amounts must be non-negative');
    if (sum !== e.amount)
      errs.push(
        `Exact amounts add up to ${formatMoney(sum, trip.currency)} but the total is ${formatMoney(e.amount, trip.currency)}`,
      );
  }
  if (!isAdmin) {
    const inactive = e.participants
      .map((id) => trip.members.find((m) => m.id === id))
      .filter((m) => !isActiveOn(m, e.date) && !preapproved.includes(m.id));
    if (inactive.length)
      errs.push(
        `${inactive.map((m) => m.name).join(', ')} ${inactive.length > 1 ? 'were' : 'was'} not on the trip on ` +
          `${dayOf(e.date)} — only the Trip Admin can explicitly include them`,
      );
  }
  return errs;
}

/**
 * Net balances. Positive = is owed money, negative = owes money.
 * net = paid - consumed + settlementsSent - settlementsReceived
 * If asOf (YYYY-MM-DD) is given, only expenses/payments up to and including that day count.
 */
export function computeBalances(trip, asOf = null) {
  const order = trip.members.map((m) => m.id);
  const row = () => ({ paid: 0, consumed: 0, sent: 0, received: 0, net: 0 });
  const b = Object.fromEntries(order.map((id) => [id, row()]));
  for (const e of trip.expenses || []) {
    if (asOf && dayOf(e.date) > asOf) continue;
    if (b[e.paidBy]) b[e.paidBy].paid += e.amount;
    for (const [id, v] of Object.entries(computeShares(e, order))) if (b[id]) b[id].consumed += v;
  }
  for (const p of trip.payments || []) {
    if (asOf && dayOf(p.date) > asOf) continue;
    if (b[p.from]) b[p.from].sent += p.amount;
    if (b[p.to]) b[p.to].received += p.amount;
  }
  for (const id of order) {
    const r = b[id];
    r.net = r.paid - r.consumed + r.sent - r.received;
  }
  return b;
}

/**
 * Debt simplification with the provably MINIMUM number of transactions.
 * Minimum transfers = (#non-zero people) − (max #disjoint zero-sum groups).
 * We find the max zero-sum partition with a bitmask DP (exact for up to 18 people with non-zero balances),
 * then settle inside each group greedily (largest debtor ↔ largest creditor), which takes size−1 transfers.
 * Larger groups fall back to the greedy heuristic. Circular debts (A→B→C→A) vanish naturally because
 * only net balances are used.
 */
export function simplifyDebts(nets) {
  const people = Object.entries(nets)
    .filter(([, v]) => v !== 0)
    .map(([id, v]) => ({ id, v }));
  people.sort((a, b) => a.v - b.v || (a.id < b.id ? -1 : 1));
  const n = people.length;
  if (!n) return [];
  let groups;
  if (n <= 18) {
    const N = 1 << n;
    const sum = new Float64Array(N);
    const dp = new Int16Array(N).fill(-1);
    const parent = new Int8Array(N).fill(-1);
    dp[0] = 0;
    for (let mask = 1; mask < N; mask++) {
      const low = mask & -mask;
      const i = 31 - Math.clz32(low);
      sum[mask] = sum[mask ^ low] + people[i].v;
      let best = -1,
        bi = -1;
      for (let j = 0; j < n; j++) {
        if (!(mask & (1 << j))) continue;
        const prev = dp[mask ^ (1 << j)];
        if (prev > best) {
          best = prev;
          bi = j;
        }
      }
      dp[mask] = best + (sum[mask] === 0 ? 1 : 0);
      parent[mask] = bi;
    }
    // Reconstruct: walk the removal order; cut a group whenever the prefix sums to zero.
    const seq = [];
    let mask = N - 1;
    while (mask) {
      const j = parent[mask];
      seq.push(j);
      mask ^= 1 << j;
    }
    seq.reverse();
    groups = [];
    let cur = [],
      s = 0;
    for (const j of seq) {
      cur.push(people[j]);
      s += people[j].v;
      if (s === 0) {
        groups.push(cur);
        cur = [];
      }
    }
    if (cur.length) groups.push(cur);
  } else {
    groups = [people];
  }
  const tx = [];
  for (const g of groups) {
    const debt = g.filter((p) => p.v < 0).map((p) => ({ ...p, v: -p.v }));
    const cred = g.filter((p) => p.v > 0).map((p) => ({ ...p }));
    while (debt.length && cred.length) {
      debt.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1));
      cred.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1));
      const d = debt[0],
        c = cred[0];
      const amt = Math.min(d.v, c.v);
      tx.push({ from: d.id, to: c.id, amount: amt });
      d.v -= amt;
      c.v -= amt;
      if (!d.v) debt.shift();
      if (!c.v) cred.shift();
    }
  }
  return tx;
}

/** End-of-trip analysis. */
export function analyze(trip) {
  const order = trip.members.map((m) => m.id);
  const balances = computeBalances(trip);
  const total = (trip.expenses || []).reduce((a, e) => a + e.amount, 0);
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  const byDay = {};
  const byPersonCategory = Object.fromEntries(
    order.map((id) => [id, Object.fromEntries(CATEGORIES.map((c) => [c, 0]))]),
  );
  for (const e of trip.expenses || []) {
    byCategory[e.category] = (byCategory[e.category] || 0) + e.amount;
    const d = dayOf(e.date);
    byDay[d] = (byDay[d] || 0) + e.amount;
    for (const [id, v] of Object.entries(computeShares(e, order)))
      if (byPersonCategory[id]) byPersonCategory[id][e.category] += v;
  }
  // fill missing days across the trip range for a continuous trend line
  const days = Object.keys(byDay).sort();
  const start = [trip.startDate, days[0]].filter(Boolean).sort()[0];
  const end = [trip.endDate, days[days.length - 1]].filter(Boolean).sort().reverse()[0];
  const series = [];
  if (start && end) {
    let cur = new Date(start + 'T00:00:00Z');
    const last = new Date(end + 'T00:00:00Z');
    let guard = 0;
    while (cur <= last && guard++ < 400) {
      const k = cur.toISOString().slice(0, 10);
      series.push({ day: k, amount: byDay[k] || 0 });
      cur = new Date(cur.getTime() + 86400000);
    }
  }
  const nets = Object.fromEntries(order.map((id) => [id, balances[id].net]));
  const settlement = simplifyDebts(nets);
  const naiveTransfers = countNaiveTransfers(trip, order);
  return { total, byCategory, byDay: series, balances, byPersonCategory, settlement, naiveTransfers };
}

/** How many payments would be needed without simplification (every pairwise debt paid directly). */
export function countNaiveTransfers(trip, order = trip.members.map((m) => m.id)) {
  const pair = {};
  for (const e of trip.expenses || []) {
    for (const [id, v] of Object.entries(computeShares(e, order))) {
      if (id === e.paidBy || !v) continue;
      const k = id < e.paidBy ? `${id}|${e.paidBy}` : `${e.paidBy}|${id}`;
      pair[k] = (pair[k] || 0) + (id < e.paidBy ? v : -v);
    }
  }
  return Object.values(pair).filter((v) => v !== 0).length;
}

// ---------- route helpers ----------
export const legKey = (a, b) => `${a}>${b}`;

/** Consecutive legs with their mode (inherits a sensible default if unset). */
export function routeLegs(trip) {
  const s = trip.stops || [];
  const legs = [];
  for (let i = 0; i < s.length - 1; i++) {
    const k = legKey(s[i].id, s[i + 1].id);
    const leg = trip.legs?.[k] || {};
    const km = s[i].lat != null && s[i + 1].lat != null ? haversineKm(s[i], s[i + 1]) : null;
    const mode = leg.mode || 'car';
    legs.push({
      key: k,
      from: s[i],
      to: s[i + 1],
      mode,
      notes: leg.notes || '',
      km,
      estimate: km != null ? estimateTravel(km, mode) : null,
    });
  }
  return legs;
}

export function haversineKm(a, b) {
  const R = 6371,
    toR = (x) => (x * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat),
    dLng = toR(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function estimateTravel(km, mode) {
  const m = MODE_META[mode] || MODE_META.car;
  const dist = km * m.road;
  const hours = dist / m.kmh + (m.overheadH || 0);
  return { km: Math.round(dist), hours: Math.round(hours * 10) / 10 };
}

export function stayDuration(stop) {
  if (!stop.arrival || !stop.departure) return null;
  const ms = new Date(stop.departure) - new Date(stop.arrival);
  if (!(ms > 0)) return null;
  const h = ms / 3600000;
  if (h < 24) return `${Math.round(h * 10) / 10} h`;
  const d = Math.floor(h / 24),
    rh = Math.round(h - d * 24);
  return `${d} day${d > 1 ? 's' : ''}${rh ? ` ${rh} h` : ''}`;
}
