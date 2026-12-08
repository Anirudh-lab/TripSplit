import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeShares,
  simplifyDebts,
  computeBalances,
  isActiveOn,
  validateExpense,
  toMinor,
  analyze,
} from '../shared/logic.js';

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('equal split always sums exactly to the total', () => {
  for (const total of [1, 100, 1000, 1001, 999999, 33333]) {
    for (let n = 1; n <= 7; n++) {
      const participants = Array.from({ length: n }, (_, i) => 'p' + i);
      const s = computeShares({ amount: total, splitType: 'equal', participants });
      assert.equal(sum(s), total);
      assert.ok(Math.max(...Object.values(s)) - Math.min(...Object.values(s)) <= 1);
    }
  }
});

test('weighted shares sum exactly', () => {
  const s = computeShares({
    amount: 1000,
    splitType: 'shares',
    participants: ['a', 'b', 'c'],
    shares: { a: 1, b: 1, c: 1 },
  });
  assert.equal(sum(s), 1000);
  const s2 = computeShares({ amount: 1001, splitType: 'shares', participants: ['a', 'b'], shares: { a: 2, b: 1 } });
  assert.equal(sum(s2), 1001);
  assert.equal(s2.a, 667);
});

test('toMinor parses safely', () => {
  assert.equal(toMinor('1,234.5'), 123450);
  assert.equal(toMinor('0.1'), 10);
  assert.ok(Number.isNaN(toMinor('abc')));
  assert.ok(Number.isNaN(toMinor('1.234')));
});

test('late joiner / early leaver eligibility is inclusive by day', () => {
  const m = { joinedAt: '2026-01-04T15:00', leftAt: '2026-01-06' };
  assert.equal(isActiveOn(m, '2026-01-02'), false);
  assert.equal(isActiveOn(m, '2026-01-04'), true);
  assert.equal(isActiveOn(m, '2026-01-06'), true);
  assert.equal(isActiveOn(m, '2026-01-07'), false);
});

test('non-admin cannot include an inactive member; admin can', () => {
  const trip = {
    currency: 'INR',
    members: [
      { id: 'a', name: 'A', joinedAt: '2026-01-01' },
      { id: 'n', name: 'Neha', joinedAt: '2026-01-04' },
    ],
  };
  const e = {
    title: 'Dinner',
    amount: 1000,
    category: 'food',
    date: '2026-01-02',
    paidBy: 'a',
    participants: ['a', 'n'],
    splitType: 'equal',
  };
  assert.equal(validateExpense(trip, e).length, 1);
  assert.equal(validateExpense(trip, e, { isAdmin: true }).length, 0);
});

test('exact split must match total', () => {
  const trip = {
    currency: 'INR',
    members: [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ],
  };
  const e = {
    title: 'x',
    amount: 1000,
    category: 'food',
    date: '2026-01-02',
    paidBy: 'a',
    participants: ['a', 'b'],
    splitType: 'exact',
    exact: { a: 400, b: 500 },
  };
  assert.equal(validateExpense(trip, e).length, 1);
  e.exact.b = 600;
  assert.equal(validateExpense(trip, e).length, 0);
});

test('circular debts collapse to zero transactions', () => {
  assert.deepEqual(simplifyDebts({ a: 0, b: 0, c: 0 }), []);
  const trip = {
    members: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    expenses: [
      { amount: 200, paidBy: 'a', participants: ['b'], splitType: 'equal', date: '2026-01-01' },
      { amount: 200, paidBy: 'b', participants: ['c'], splitType: 'equal', date: '2026-01-01' },
      { amount: 200, paidBy: 'c', participants: ['a'], splitType: 'equal', date: '2026-01-01' },
    ],
  };
  const nets = Object.fromEntries(Object.entries(computeBalances(trip)).map(([k, v]) => [k, v.net]));
  assert.deepEqual(simplifyDebts(nets), []);
});

test('settlement uses minimum transactions (zero-sum subgroups found)', () => {
  // two independent pairs: greedy (largest-first) would use 3 transfers, optimum is 2
  const nets = { a: -500, b: 500, c: -300, d: 300, e: 0 };
  const tx = simplifyDebts(nets);
  assert.equal(tx.length, 2);
  const nets2 = { a: 600, b: 400, c: -500, d: -300, e: -200 };
  const tx2 = simplifyDebts(nets2);
  // {a,c,... } a:600 = c500+? ... groups: {b:400,d:-300? no} -> check settles correctly
  const bal = { ...nets2 };
  for (const t of tx2) {
    bal[t.from] += t.amount;
    bal[t.to] -= t.amount;
  }
  assert.ok(Object.values(bal).every((v) => v === 0));
  assert.ok(tx2.length <= 4);
  const nets3 = { a: 7, b: 3, c: -5, d: -5 };
  assert.equal(simplifyDebts(nets3).length, 3);
});

test('sample Rajasthan scenario: Neha not charged for Day 2 dinner or hotel', () => {
  const trip = {
    startDate: '2026-01-01',
    endDate: '2026-01-06',
    currency: 'INR',
    members: [
      { id: 'aman', joinedAt: '2026-01-01' },
      { id: 'riya', joinedAt: '2026-01-01' },
      { id: 'karan', joinedAt: '2026-01-01' },
      { id: 'neha', joinedAt: '2026-01-04' },
    ],
    expenses: [
      {
        amount: 900000,
        paidBy: 'aman',
        participants: ['aman', 'riya', 'karan'],
        splitType: 'equal',
        date: '2026-01-01',
        category: 'stay',
      },
      {
        amount: 240000,
        paidBy: 'riya',
        participants: ['aman', 'riya', 'karan'],
        splitType: 'equal',
        date: '2026-01-02',
        category: 'food',
      },
      {
        amount: 120000,
        paidBy: 'karan',
        participants: ['aman', 'riya', 'karan', 'neha'],
        splitType: 'equal',
        date: '2026-01-04',
        category: 'transport',
      },
    ],
  };
  const a = analyze(trip);
  assert.equal(a.balances.neha.consumed, 30000);
  assert.equal(a.total, 1260000);
  const total = Object.values(a.balances).reduce((s, r) => s + r.net, 0);
  assert.equal(total, 0);
  const bal = Object.fromEntries(Object.entries(a.balances).map(([k, v]) => [k, v.net]));
  for (const t of a.settlement) {
    bal[t.from] += t.amount;
    bal[t.to] -= t.amount;
  }
  assert.ok(Object.values(bal).every((v) => v === 0));
  assert.ok(a.settlement.length <= 3);
});

// Small seeded PRNG so the fuzz test is reproducible.
const rng = (seed) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;

test('fuzz: settlement always clears all balances and never exceeds n-1', () => {
  const random = rng(42);
  for (let k = 0; k < 300; k++) {
    const n = 2 + Math.floor(random() * 9);
    const nets = {};
    let s = 0;
    for (let i = 0; i < n - 1; i++) {
      const v = Math.floor(random() * 2001) - 1000;
      nets['p' + i] = v;
      s += v;
    }
    nets['p' + (n - 1)] = -s;
    const tx = simplifyDebts(nets);
    const nz = Object.values(nets).filter((v) => v).length;
    assert.ok(tx.length <= Math.max(0, nz - 1));
    for (const t of tx) {
      assert.ok(t.amount > 0);
      nets[t.from] += t.amount;
      nets[t.to] -= t.amount;
    }
    assert.ok(Object.values(nets).every((v) => v === 0));
  }
});
