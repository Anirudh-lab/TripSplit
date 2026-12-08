// The settlement must use the provably minimum number of payments.
// We compare it with a brute-force search on small random groups.
import test from 'node:test';
import assert from 'node:assert/strict';
import { simplifyDebts } from '../shared/logic.js';

const rng = (seed) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;

/** Brute force: min payments = (#non-zero people) − (max number of disjoint zero-sum groups). */
function bruteMinPayments(values) {
  const v = values.filter((x) => x !== 0);
  const n = v.length;
  const memo = new Map();
  const best = (mask) => {
    if (!mask) return 0;
    if (memo.has(mask)) return memo.get(mask);
    const low = mask & -mask;
    let out = -Infinity;
    // enumerate submasks containing the lowest member that sum to zero
    for (let sub = mask; sub; sub = (sub - 1) & mask) {
      if (!(sub & low)) continue;
      let s = 0;
      for (let i = 0; i < n; i++) if (sub & (1 << i)) s += v[i];
      if (s === 0) out = Math.max(out, 1 + best(mask ^ sub));
    }
    memo.set(mask, out);
    return out;
  };
  return n - best((1 << n) - 1);
}

const apply = (nets, tx) => {
  const b = { ...nets };
  for (const t of tx) {
    b[t.from] += t.amount;
    b[t.to] -= t.amount;
  }
  return b;
};

test('matches the brute-force minimum on 400 random groups', () => {
  const random = rng(7);
  for (let k = 0; k < 400; k++) {
    const n = 2 + Math.floor(random() * 7);
    const nets = {};
    let s = 0;
    // small values make zero-sum subgroups common, which is the hard case for greedy methods
    for (let i = 0; i < n - 1; i++) {
      const v = Math.floor(random() * 9) - 4;
      nets['p' + i] = v * 100;
      s += v * 100;
    }
    nets['p' + (n - 1)] = -s;
    const tx = simplifyDebts(nets);
    assert.equal(tx.length, bruteMinPayments(Object.values(nets)), JSON.stringify(nets));
    assert.ok(Object.values(apply(nets, tx)).every((x) => x === 0));
  }
});

test('payments are positive, never to oneself, and only from debtors to creditors', () => {
  const nets = { a: -1250, b: 700, c: 300, d: 250, e: 0 };
  for (const t of simplifyDebts(nets)) {
    assert.ok(t.amount > 0 && Number.isInteger(t.amount));
    assert.notEqual(t.from, t.to);
    assert.ok(nets[t.from] < 0 && nets[t.to] > 0);
  }
});

test('deterministic: same balances give the same plan regardless of key order', () => {
  const a = simplifyDebts({ a: -300, b: -200, c: 250, d: 250 });
  const b = simplifyDebts({ d: 250, c: 250, b: -200, a: -300 });
  assert.deepEqual(a, b);
});

test('handles large groups (falls back beyond 18 people) and still clears everything', () => {
  const nets = {};
  let s = 0;
  for (let i = 0; i < 24; i++) {
    const v = (i % 2 ? 1 : -1) * (100 + i * 37);
    nets['p' + i] = v;
    s += v;
  }
  nets.last = -s;
  const tx = simplifyDebts(nets);
  assert.ok(tx.length <= 24);
  assert.ok(Object.values(apply(nets, tx)).every((x) => x === 0));
});

test('nothing owed means no payments', () => {
  assert.deepEqual(simplifyDebts({}), []);
  assert.deepEqual(simplifyDebts({ a: 0, b: 0 }), []);
});
