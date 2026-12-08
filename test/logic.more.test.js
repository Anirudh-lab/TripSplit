import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeShares,
  computeBalances,
  validateExpense,
  toMinor,
  formatMoney,
  analyze,
  countNaiveTransfers,
  routeLegs,
  haversineKm,
  estimateTravel,
  stayDuration,
  eligibleMembers,
  legKey,
} from '../shared/logic.js';
import { buildDemoTrip } from '../server/demo.js';

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const members = (...ids) => ids.map((id) => ({ id, name: id.toUpperCase(), joinedAt: '2026-01-01' }));

test('leftover paise go to people in member order, deterministically', () => {
  const s = computeShares({ amount: 100, splitType: 'equal', participants: ['c', 'a', 'b'] }, ['a', 'b', 'c']);
  assert.deepEqual(s, { a: 34, b: 33, c: 33 });
});

test('weighted shares: couple counts double, weight 0 pays nothing, all-zero falls back to equal', () => {
  const s = computeShares({
    amount: 30000,
    splitType: 'shares',
    participants: ['a', 'b', 'c'],
    shares: { a: 2, b: 1, c: 0 },
  });
  assert.deepEqual(s, { a: 20000, b: 10000, c: 0 });
  const z = computeShares({ amount: 101, splitType: 'shares', participants: ['a', 'b'], shares: { a: 0, b: 0 } });
  assert.equal(sum(z), 101);
});

test('duplicate participants are counted once', () => {
  assert.deepEqual(computeShares({ amount: 100, splitType: 'equal', participants: ['a', 'a', 'b'] }), { a: 50, b: 50 });
});

test('toMinor and formatMoney', () => {
  assert.equal(toMinor('1,000.01'), 100001);
  assert.equal(toMinor(' 12 '), 1200);
  assert.equal(toMinor(12.34), 1234);
  assert.ok(Number.isNaN(toMinor('-5')));
  assert.ok(Number.isNaN(toMinor('')));
  assert.ok(Number.isNaN(toMinor(Infinity)));
  assert.match(formatMoney(123450, 'INR'), /1,234\.50/);
  assert.match(formatMoney(100, 'XYZ1'), /XYZ1 1\.00/);
});

test('validateExpense reports every kind of bad input', () => {
  const trip = { currency: 'INR', members: members('a', 'b') };
  const ok = {
    title: 'T',
    amount: 100,
    category: 'food',
    date: '2026-01-02',
    paidBy: 'a',
    participants: ['a', 'b'],
    splitType: 'equal',
  };
  assert.deepEqual(validateExpense(trip, ok), []);
  const bad = (patch) => validateExpense(trip, { ...ok, ...patch });
  assert.ok(bad({ title: '  ' }).length);
  assert.ok(bad({ amount: 0 }).length);
  assert.ok(bad({ amount: 1.5 }).length);
  assert.ok(bad({ category: 'x' }).length);
  assert.ok(bad({ date: 'tomorrow' }).length);
  assert.ok(bad({ paidBy: 'z' }).length);
  assert.ok(bad({ participants: [] }).length);
  assert.ok(bad({ participants: ['a', 'z'] }).length);
  assert.ok(bad({ splitType: 'random' }).length);
  assert.ok(bad({ splitType: 'exact', exact: { a: -10, b: 110 } }).length);
});

test('preapproved people stay allowed for members (admin included them earlier)', () => {
  const trip = { currency: 'INR', members: [...members('a'), { id: 'n', name: 'Neha', joinedAt: '2026-01-04' }] };
  const e = {
    title: 'T',
    amount: 100,
    category: 'food',
    date: '2026-01-02',
    paidBy: 'a',
    participants: ['a', 'n'],
    splitType: 'equal',
  };
  assert.equal(validateExpense(trip, e).length, 1);
  assert.equal(validateExpense(trip, e, { preapproved: ['n'] }).length, 0);
});

test('eligibleMembers respects join and leave days', () => {
  const trip = {
    members: [
      { id: 'a', joinedAt: '2026-01-01' },
      { id: 'n', joinedAt: '2026-01-04T14:30' },
      { id: 'k', joinedAt: '2026-01-01', leftAt: '2026-01-03' },
    ],
  };
  assert.deepEqual(
    eligibleMembers(trip, '2026-01-02').map((m) => m.id),
    ['a', 'k'],
  );
  assert.deepEqual(
    eligibleMembers(trip, '2026-01-04').map((m) => m.id),
    ['a', 'n'],
  );
});

test('balances at any point in time, including settlement payments', () => {
  const trip = {
    members: members('a', 'b'),
    expenses: [
      { amount: 1000, paidBy: 'a', participants: ['a', 'b'], splitType: 'equal', date: '2026-01-01' },
      { amount: 600, paidBy: 'b', participants: ['a', 'b'], splitType: 'equal', date: '2026-01-03' },
    ],
    payments: [{ from: 'b', to: 'a', amount: 200, date: '2026-01-04' }],
  };
  assert.equal(computeBalances(trip, '2026-01-01').a.net, 500);
  assert.equal(computeBalances(trip, '2026-01-03').a.net, 200);
  const now = computeBalances(trip);
  assert.equal(now.a.net, 0);
  assert.equal(now.b.net, 0);
  assert.equal(now.b.sent, 200);
});

test('analysis: categories and people add up to the total; day series covers the whole trip', () => {
  const t = buildDemoTrip({
    rid: (() => {
      let i = 0;
      return () => 'id' + i++;
    })(),
    joinCode: () => 'ABCDEF',
    colors: Array(10).fill('#000'),
  });
  const a = analyze(t);
  assert.equal(sum(a.byCategory), a.total);
  assert.equal(
    Object.values(a.balances).reduce((s, b) => s + b.consumed, 0),
    a.total,
  );
  assert.equal(
    Object.values(a.balances).reduce((s, b) => s + b.paid, 0),
    a.total,
  );
  assert.equal(
    Object.values(a.balances).reduce((s, b) => s + b.net, 0),
    0,
  );
  assert.equal(a.byDay.length, 6);
  assert.equal(
    a.byDay.reduce((s, d) => s + d.amount, 0),
    a.total,
  );
  for (const [id, cats] of Object.entries(a.byPersonCategory)) assert.equal(sum(cats), a.balances[id].consumed);
  assert.ok(a.settlement.length <= a.naiveTransfers);
});

test('demo scenario: Neha (joins Day 4) pays nothing toward the Day 1 hotel or Day 2 dinner', () => {
  const t = buildDemoTrip({
    rid: (() => {
      let i = 0;
      return () => 'id' + i++;
    })(),
    joinCode: () => 'ABCDEF',
    colors: Array(10).fill('#000'),
  });
  const neha = t.members.find((m) => m.name === 'Neha');
  for (const e of t.expenses.filter((x) => x.date < neha.joinedAt.slice(0, 10)))
    assert.ok(!e.participants.includes(neha.id), e.title);
  const shares = (title) =>
    computeShares(
      t.expenses.find((e) => e.title === title),
      t.members.map((m) => m.id),
    );
  assert.equal(shares('Scooter rental in Pushkar')[neha.id], 30000);
  assert.equal(sum(shares('Lunch at Pushkar lake café')), 173000);
  for (const e of t.expenses) assert.deepEqual(validateExpense(t, e), [], e.title);
});

test('naive transfer count counts each owing pair once', () => {
  const trip = {
    members: members('a', 'b', 'c'),
    expenses: [
      { amount: 300, paidBy: 'a', participants: ['a', 'b', 'c'], splitType: 'equal' },
      { amount: 300, paidBy: 'b', participants: ['a', 'b', 'c'], splitType: 'equal' },
    ],
  };
  assert.equal(countNaiveTransfers(trip), 2); // a↔b cancel; c owes a and b
});

test('route legs, distances and travel estimates', () => {
  const delhi = { id: 'd', name: 'Delhi', lat: 28.6139, lng: 77.209 };
  const jaipur = { id: 'j', name: 'Jaipur', lat: 26.9124, lng: 75.7873 };
  const nowhere = { id: 'x', name: 'Unknown', lat: null, lng: null };
  const km = haversineKm(delhi, jaipur);
  assert.ok(km > 220 && km < 250, String(km));
  const legs = routeLegs({
    stops: [delhi, jaipur, nowhere],
    legs: { [legKey('d', 'j')]: { mode: 'train', notes: 'Shatabdi' } },
  });
  assert.equal(legs.length, 2);
  assert.equal(legs[0].mode, 'train');
  assert.equal(legs[0].notes, 'Shatabdi');
  assert.equal(legs[1].mode, 'car', 'unset legs default to car');
  assert.equal(legs[1].estimate, null, 'no estimate without coordinates');
  assert.ok(estimateTravel(1000, 'flight').hours < estimateTravel(1000, 'train').hours);
  assert.ok(estimateTravel(5, 'walk').hours > estimateTravel(5, 'bike').hours);
});

test('stay duration', () => {
  assert.equal(stayDuration({ arrival: '2026-01-01T10:00', departure: '2026-01-01T14:30' }), '4.5 h');
  assert.equal(stayDuration({ arrival: '2026-01-01T10:00', departure: '2026-01-03T13:00' }), '2 days 3 h');
  assert.equal(stayDuration({ arrival: '2026-01-02T10:00', departure: '2026-01-01T10:00' }), null);
  assert.equal(stayDuration({ arrival: null, departure: '2026-01-01T10:00' }), null);
});
