// End-to-end check of the Section 5 edge cases against a running server.
// Usage: node scripts/e2e.mjs [baseUrl]   (default http://localhost:3000)
const B = (process.argv[2] || 'http://localhost:3000') + '/api';
let failed = 0;
const check = (label, ok, extra = '') => {
  console.log(`${ok ? '✔' : '✖'} ${label}${extra ? ' — ' + extra : ''}`);
  if (!ok) failed++;
};
const j = async (p, o = {}) => {
  const r = await fetch(B + p, {
    method: o.m || 'GET',
    headers: { 'content-type': 'application/json', ...(o.t ? { authorization: 'Bearer ' + o.t } : {}) },
    body: o.b ? JSON.stringify(o.b) : undefined,
  });
  return { s: r.status, d: await r.json() };
};

const demo = (await j('/demo', { m: 'POST' })).d;
const id = demo.trip.id,
  admin = demo.token;
const mem = Object.fromEntries(demo.trip.members.map((m) => [m.name, m.id]));
const riya = (await j(`/trips/${id}/members/${mem.Riya}/link`, { t: admin })).d.token;
const addDays = (d, n) => {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + n - 1);
  return x.toISOString().slice(0, 10);
};
const day = (n) => addDays(demo.trip.startDate, n);

// realtime listener as Riya
let events = 0;
const ctl = new AbortController();
fetch(`${B}/trips/${id}/events?token=${riya}`, { signal: ctl.signal })
  .then(async (r) => {
    for await (const c of r.body) events += (new TextDecoder().decode(c).match(/event: update/g) || []).length;
  })
  .catch(() => {});
await new Promise((r) => setTimeout(r, 300));

const exp = (t, b) => j(`/trips/${id}/expenses`, { m: 'POST', t, b: { category: 'food', splitType: 'equal', ...b } });

let r = await exp(riya, {
  title: 'x',
  amount: 900,
  date: day(2),
  paidBy: mem.Riya,
  participants: [mem.Riya, mem.Neha],
});
check('Member cannot charge a late joiner for an earlier day', r.s === 400, r.d.error);
r = await exp(admin, { title: 'x', amount: 900, date: day(2), paidBy: mem.Riya, participants: [mem.Riya, mem.Neha] });
check('Admin can explicitly include a late joiner', r.s === 200);
r = await exp(riya, {
  title: 'moved',
  amount: 900,
  date: day(4),
  paidBy: mem.Riya,
  participants: [mem.Riya, mem.Neha],
});
r = await j(`/trips/${id}/expenses/${r.d.result.id}`, { m: 'PATCH', t: riya, b: { date: day(2) } });
check('Member cannot backdate an expense to before a late joiner arrived', r.s === 400, r.d.error);

let t = (await j(`/trips/${id}`, { t: admin })).d.trip;
const before = t.expenses.length;
await Promise.all(
  Array.from({ length: 20 }, (_, i) =>
    exp(i % 2 ? admin : riya, {
      title: 'c' + i,
      amount: 100 + i,
      category: 'other',
      date: day(4),
      paidBy: i % 2 ? mem.Aman : mem.Riya,
      participants: [mem.Aman, mem.Riya],
    }),
  ),
);
t = (await j(`/trips/${id}`, { t: admin })).d.trip;
check(
  '20 simultaneous writes from 2 users — none lost',
  t.expenses.length - before === 20,
  `${t.expenses.length - before}/20`,
);

const e = t.expenses.find((x) => x.title === 'c0');
await j(`/trips/${id}/expenses/${e.id}`, { m: 'PATCH', t: admin, b: { title: 'edited by Aman', rev: e.rev } });
r = await j(`/trips/${id}/expenses/${e.id}`, { m: 'PATCH', t: riya, b: { title: 'edited by Riya', rev: e.rev } });
check('Stale concurrent edit is rejected, not silently overwritten', r.s === 409, r.d.error);

const s = t.stops;
r = await j(`/trips/${id}/legs/${s[0].id}/${s[1].id}`, { m: 'PUT', t: riya, b: { mode: 'flight' } });
check('Travel mode change is saved for that leg', r.d.trip.legs[`${s[0].id}>${s[1].id}`].mode === 'flight');
r = await j(`/trips/${id}/stops`, { m: 'POST', t: riya, b: { name: 'Agra', lat: 27.17, lng: 78.0, afterId: s[0].id } });
const names = r.d.trip.stops.map((x) => x.name);
check('Stop inserted between two existing stops', names[1] === 'Agra' && names[2] === 'Jaipur', names.join(' > '));
check('New legs inherit the old leg mode', r.d.trip.legs[`${s[0].id}>${r.d.result.id}`].mode === 'flight');

r = await j(`/trips/${id}/members/${mem.Karan}/leave`, { m: 'POST', t: admin, b: { leftAt: day(3) } });
check('Early leaver removed from later equal splits', r.d.result.adjusted.length > 0, r.d.result.adjusted.join(', '));
check(
  'Later fixed costs flagged for review',
  r.d.result.needsReview.some((x) => x.includes('fixed cost')),
  r.d.result.needsReview.join(', '),
);
r = await exp(riya, { title: 'y', amount: 900, date: day(5), paidBy: mem.Riya, participants: [mem.Riya, mem.Karan] });
check('Early leaver cannot be charged for later expenses', r.s === 400);

r = await exp(riya, {
  title: 'z',
  amount: 1000,
  date: day(5),
  paidBy: mem.Riya,
  participants: [mem.Riya, mem.Aman],
  splitType: 'exact',
  exact: { [mem.Riya]: 500, [mem.Aman]: 400 },
});
check('Exact split must add up to the total', r.s === 400, r.d.error);

r = await j(`/trips/${id}/close`, { m: 'POST', t: riya });
check('Member cannot close the trip', r.s === 403);
r = await j(`/trips/${id}/close`, { m: 'POST', t: admin });
check('Admin closes the trip', r.d.trip.status === 'closed');
r = await exp(admin, { title: 'late', amount: 100, date: day(5), paidBy: mem.Aman, participants: [mem.Aman] });
check('No expense edits after close', r.s === 423);
r = await j(`/trips/${id}/members/${mem.Aman}/leave`, { m: 'POST', t: admin, b: { leftAt: day(1) } });
check('No leave-date changes after close', r.s === 423);
r = await j(`/trips/${id}/members/${mem.Neha}`, { m: 'PATCH', t: admin, b: { joinedAt: day(1) } });
check('No join-date changes after close', r.s === 423);

await new Promise((res) => setTimeout(res, 500));
check('Realtime updates pushed to other members', events > 20, `${events} SSE events`);
ctl.abort();
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
