// Integration tests: every Section 5 edge case plus roles, validation and security, against a real running server.
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers/server.js';

let srv, api;
before(async () => {
  srv = await startServer();
  api = srv.api;
});
after(async () => {
  await srv?.stop();
});

const addDays = (d, n) => {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + n - 1);
  return x.toISOString().slice(0, 10);
};

/** Fresh copy of the Rajasthan demo trip with a token for every member. */
async function demo() {
  const r = await api('/demo', { method: 'POST' });
  assert.equal(r.status, 200);
  const id = r.data.trip.id,
    admin = r.data.token;
  const ids = Object.fromEntries(r.data.trip.members.map((m) => [m.name, m.id]));
  const tokens = { Aman: admin };
  for (const n of ['Riya', 'Karan', 'Neha'])
    tokens[n] = (await api(`/trips/${id}/members/${ids[n]}/link`, { token: admin })).data.token;
  const day = (n) => addDays(r.data.trip.startDate, n);
  const get = async (t = admin) => (await api(`/trips/${id}`, { token: t })).data.trip;
  const expense = (token, b) =>
    api(`/trips/${id}/expenses`, { method: 'POST', token, body: { category: 'food', splitType: 'equal', ...b } });
  return { id, admin, ids, tokens, day, get, expense, trip: r.data.trip };
}

describe('trip and group management', () => {
  test('create a trip with name, route ends, dates and currency; creator is admin', async () => {
    const r = await api('/trips', {
      method: 'POST',
      body: {
        name: 'Goa',
        adminName: 'Asha',
        origin: 'Mumbai',
        destination: 'Goa',
        startDate: '2026-12-20',
        endDate: '2026-12-24',
        currency: 'INR',
        mode: 'flight',
      },
    });
    assert.equal(r.status, 200);
    const t = r.data.trip;
    assert.deepEqual(
      t.stops.map((s) => s.name),
      ['Mumbai', 'Goa'],
    );
    assert.equal(Object.values(t.legs)[0].mode, 'flight');
    assert.equal(t.me.role, 'admin');
    assert.match(t.code, /^[A-Z2-9]{6}$/);
    assert.ok(
      t.members.every((m) => !('token' in m)),
      'tokens are never sent to clients',
    );
  });

  test('rejects invalid trips', async () => {
    assert.equal(
      (
        await api('/trips', {
          method: 'POST',
          body: { name: '', origin: 'a', destination: 'b', startDate: '2026-01-02', endDate: '2026-01-01' },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await api('/trips', {
          method: 'POST',
          body: { name: 'x', origin: 'a', destination: 'b', startDate: '2026-01-05', endDate: '2026-01-01' },
        })
      ).status,
      400,
    );
  });

  test('join by code records the join time; duplicate active names are refused', async () => {
    const d = await demo();
    const info = await api(`/join/${d.trip.code.toLowerCase()}`);
    assert.equal(info.status, 200);
    const r = await api(`/join/${d.trip.code}`, {
      method: 'POST',
      body: { name: 'Zoya', nowLocal: `${d.day(5)}T10:15` },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.trip.members.find((m) => m.name === 'Zoya').joinedAt, `${d.day(5)}T10:15`);
    assert.equal(r.data.trip.me.role, 'member');
    assert.equal((await api(`/join/${d.trip.code}`, { method: 'POST', body: { name: 'zoya' } })).status, 409);
    assert.equal((await api('/join/NOPE99')).status, 404);
  });

  test('roles: members cannot manage the trip; admins can', async () => {
    const d = await demo();
    const riya = d.tokens.Riya;
    assert.equal(
      (await api(`/trips/${d.id}`, { method: 'PATCH', token: riya, body: { name: 'Hijacked' } })).status,
      403,
    );
    assert.equal((await api(`/trips/${d.id}/close`, { method: 'POST', token: riya })).status, 403);
    assert.equal(
      (
        await api(`/trips/${d.id}/members/${d.ids.Karan}/leave`, {
          method: 'POST',
          token: riya,
          body: { leftAt: d.day(5) },
        })
      ).status,
      403,
    );
    assert.equal((await api(`/trips/${d.id}/members/${d.ids.Karan}/link`, { token: riya })).status, 403);
    assert.equal(
      (await api(`/trips/${d.id}/members/${d.ids.Riya}`, { method: 'PATCH', token: d.admin, body: { role: 'admin' } }))
        .status,
      200,
    );
    assert.equal(
      (await api(`/trips/${d.id}/members/${d.ids.Aman}`, { method: 'PATCH', token: d.admin, body: { role: 'member' } }))
        .status,
      200,
      'another admin exists now',
    );
    assert.equal(
      (await api(`/trips/${d.id}/members/${d.ids.Riya}`, { method: 'PATCH', token: riya, body: { role: 'member' } }))
        .status,
      400,
      'last admin cannot be demoted',
    );
  });

  test('changes by one member are visible to the others', async () => {
    const d = await demo();
    await d.expense(d.tokens.Riya, {
      title: 'Chai',
      amount: 6000,
      date: d.day(4),
      paidBy: d.ids.Riya,
      participants: [d.ids.Riya, d.ids.Neha],
    });
    const seenByNeha = await d.get(d.tokens.Neha);
    assert.ok(seenByNeha.expenses.some((e) => e.title === 'Chai'));
  });
});

describe('route planning', () => {
  test('insert a stop in the middle; both new legs inherit the old mode', async () => {
    const d = await demo();
    const [a, b] = d.trip.stops;
    await api(`/trips/${d.id}/legs/${a.id}/${b.id}`, { method: 'PUT', token: d.admin, body: { mode: 'bus' } });
    const r = await api(`/trips/${d.id}/stops`, {
      method: 'POST',
      token: d.tokens.Neha,
      body: { name: 'Neemrana', lat: 27.98, lng: 76.38, afterId: a.id },
    });
    assert.equal(r.status, 200);
    const t = r.data.trip;
    assert.deepEqual(
      t.stops.slice(0, 3).map((s) => s.name),
      ['Delhi', 'Neemrana', 'Jaipur'],
    );
    assert.equal(t.legs[`${a.id}>${r.data.result.id}`].mode, 'bus');
    assert.equal(t.legs[`${r.data.result.id}>${b.id}`].mode, 'bus');
    assert.equal(t.legs[`${a.id}>${b.id}`], undefined, 'old leg removed');
  });

  test('afterId wins over a stale index when two people edit at once', async () => {
    const d = await demo();
    const [delhi, jaipur] = d.trip.stops;
    // someone else inserts at the front first, so index 1 no longer means "after Delhi"
    await api(`/trips/${d.id}/stops`, {
      method: 'POST',
      token: d.admin,
      body: { name: 'Gurugram', lat: 28.46, lng: 77.03, index: 1 },
    });
    const r = await api(`/trips/${d.id}/stops`, {
      method: 'POST',
      token: d.tokens.Riya,
      body: { name: 'Shahpura', lat: 27.39, lng: 75.96, index: 1, afterId: jaipur.id },
    });
    const names = r.data.trip.stops.map((s) => s.name);
    assert.equal(names[names.indexOf('Jaipur') + 1], 'Shahpura');
    assert.equal(names[0], delhi.name);
  });

  test('every travel mode can be set per leg; invalid modes are rejected', async () => {
    const d = await demo();
    const [a, b] = d.trip.stops;
    for (const mode of ['car', 'bus', 'train', 'flight', 'bike', 'walk']) {
      const r = await api(`/trips/${d.id}/legs/${a.id}/${b.id}`, {
        method: 'PUT',
        token: d.tokens.Karan,
        body: { mode },
      });
      assert.equal(r.data.trip.legs[`${a.id}>${b.id}`].mode, mode);
    }
    assert.equal(
      (await api(`/trips/${d.id}/legs/${a.id}/${b.id}`, { method: 'PUT', token: d.admin, body: { mode: 'teleport' } }))
        .status,
      400,
    );
    assert.equal(
      (await api(`/trips/${d.id}/legs/${b.id}/${a.id}`, { method: 'PUT', token: d.admin, body: { mode: 'car' } }))
        .status,
      409,
      'not a consecutive pair',
    );
  });

  test('reorder and remove stops keep legs consistent', async () => {
    const d = await demo();
    const s = d.trip.stops;
    let r = await api(`/trips/${d.id}/stops/${s[3].id}/move`, { method: 'POST', token: d.admin, body: { toIndex: 1 } });
    const t = r.data.trip;
    assert.equal(t.stops[1].name, s[3].name);
    assert.equal(Object.keys(t.legs).length, t.stops.length - 1);
    for (let i = 0; i < t.stops.length - 1; i++) assert.ok(t.legs[`${t.stops[i].id}>${t.stops[i + 1].id}`]);
    r = await api(`/trips/${d.id}/stops/${s[2].id}`, { method: 'DELETE', token: d.admin });
    assert.equal(r.data.trip.stops.length, s.length - 1);
    assert.equal(Object.keys(r.data.trip.legs).length, s.length - 2);
  });

  test('stop times are validated and stay duration data is kept', async () => {
    const d = await demo();
    const s = d.trip.stops[1];
    assert.equal(
      (
        await api(`/trips/${d.id}/stops/${s.id}`, {
          method: 'PATCH',
          token: d.admin,
          body: { arrival: '2026-01-02T10:00', departure: '2026-01-01T10:00' },
        })
      ).status,
      400,
    );
    const r = await api(`/trips/${d.id}/stops/${s.id}`, {
      method: 'PATCH',
      token: d.admin,
      body: { notes: 'Hotel Pearl Palace', rev: s.rev },
    });
    assert.equal(r.data.trip.stops[1].notes, 'Hotel Pearl Palace');
  });
});

describe('expenses and the Section 5 edge cases', () => {
  test('person joins mid-trip: not charged earlier unless the admin includes them', async () => {
    const d = await demo();
    const t = await d.get();
    for (const e of t.expenses.filter((x) => x.date < d.day(4)))
      assert.ok(!e.participants.includes(d.ids.Neha), e.title);
    const body = {
      title: 'Late dinner',
      amount: 90000,
      date: d.day(2),
      paidBy: d.ids.Riya,
      participants: [d.ids.Riya, d.ids.Neha],
    };
    assert.equal((await d.expense(d.tokens.Riya, body)).status, 400);
    assert.equal((await d.expense(d.admin, body)).status, 200);
  });

  test('a member cannot move an expense to before a late joiner arrived', async () => {
    const d = await demo();
    const r = await d.expense(d.tokens.Riya, {
      title: 'Snacks',
      amount: 40000,
      date: d.day(4),
      paidBy: d.ids.Riya,
      participants: [d.ids.Riya, d.ids.Neha],
    });
    const moved = await api(`/trips/${d.id}/expenses/${r.data.result.id}`, {
      method: 'PATCH',
      token: d.tokens.Riya,
      body: { date: d.day(2) },
    });
    assert.equal(moved.status, 400);
  });

  test('person leaves early: removed from later splits, cannot be charged again, fixed costs flagged', async () => {
    const d = await demo();
    const r = await api(`/trips/${d.id}/members/${d.ids.Karan}/leave`, {
      method: 'POST',
      token: d.admin,
      body: { leftAt: d.day(3) },
    });
    assert.equal(r.status, 200);
    assert.ok(r.data.result.adjusted.includes('Scooter rental in Pushkar'));
    assert.ok(r.data.result.needsReview.some((x) => x.includes('fixed cost')));
    const scooter = r.data.trip.expenses.find((e) => e.title === 'Scooter rental in Pushkar');
    assert.ok(!scooter.participants.includes(d.ids.Karan));
    assert.equal(
      (
        await d.expense(d.tokens.Riya, {
          title: 'Ice cream',
          amount: 30000,
          date: d.day(5),
          paidBy: d.ids.Riya,
          participants: [d.ids.Riya, d.ids.Karan],
        })
      ).status,
      400,
    );
  });

  test('split among only some people affects only them; payer is not owed their own share', async () => {
    const d = await demo();
    const before = await d.get();
    await d.expense(d.tokens.Riya, {
      title: 'Spa',
      amount: 300000,
      date: d.day(4),
      paidBy: d.ids.Riya,
      participants: [d.ids.Riya, d.ids.Neha],
    });
    const after = await d.get();
    const { computeBalances } = await import('../shared/logic.js');
    const b0 = computeBalances(before),
      b1 = computeBalances(after);
    assert.equal(b1[d.ids.Aman].net, b0[d.ids.Aman].net);
    assert.equal(b1[d.ids.Karan].net, b0[d.ids.Karan].net);
    assert.equal(b1[d.ids.Riya].net - b0[d.ids.Riya].net, 150000, 'Riya is owed only Neha’s half');
    assert.equal(b1[d.ids.Neha].net - b0[d.ids.Neha].net, -150000);
  });

  test('amounts that do not divide evenly still add up exactly', async () => {
    const d = await demo();
    const r = await d.expense(d.tokens.Riya, {
      title: 'Odd',
      amount: '1000.01',
      date: d.day(4),
      paidBy: d.ids.Riya,
      participants: [d.ids.Aman, d.ids.Riya, d.ids.Karan],
    });
    assert.equal(r.status, 200);
    const { computeShares } = await import('../shared/logic.js');
    const e = r.data.trip.expenses.find((x) => x.title === 'Odd');
    const shares = Object.values(computeShares(e));
    assert.equal(
      shares.reduce((a, b) => a + b, 0),
      100001,
    );
    assert.deepEqual(shares.sort(), [33333, 33334, 33334]);
  });

  test('exact splits must add up; bad input is rejected', async () => {
    const d = await demo();
    const base = { title: 'x', date: d.day(4), paidBy: d.ids.Riya, participants: [d.ids.Riya, d.ids.Aman] };
    assert.equal(
      (
        await d.expense(d.tokens.Riya, {
          ...base,
          amount: 1000,
          splitType: 'exact',
          exact: { [d.ids.Riya]: 500, [d.ids.Aman]: 400 },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await d.expense(d.tokens.Riya, {
          ...base,
          amount: 1000,
          splitType: 'exact',
          exact: { [d.ids.Riya]: 600, [d.ids.Aman]: 400 },
        })
      ).status,
      200,
    );
    assert.equal((await d.expense(d.tokens.Riya, { ...base, amount: -5 })).status, 400);
    assert.equal((await d.expense(d.tokens.Riya, { ...base, amount: 100, category: 'bribes' })).status, 400);
    assert.equal((await d.expense(d.tokens.Riya, { ...base, amount: 100, participants: [] })).status, 400);
    assert.equal((await d.expense(d.tokens.Riya, { ...base, amount: 100, paidBy: 'nobody' })).status, 400);
  });

  test('circular debts are simplified away in the settlement', async () => {
    const r = await api('/trips', {
      method: 'POST',
      body: {
        name: 'Loop',
        adminName: 'A',
        origin: 'X',
        destination: 'Y',
        startDate: '2026-01-01',
        endDate: '2026-01-02',
      },
    });
    const id = r.data.trip.id,
      ta = r.data.token,
      a = r.data.trip.me.id;
    const code = r.data.trip.code;
    const jb = await api(`/join/${code}`, { method: 'POST', body: { name: 'B', nowLocal: '2026-01-01T09:00' } });
    const jc = await api(`/join/${code}`, { method: 'POST', body: { name: 'C', nowLocal: '2026-01-01T09:00' } });
    const b = jb.data.trip.me.id,
      c = jc.data.trip.me.id;
    const ex = (token, paidBy, who) =>
      api(`/trips/${id}/expenses`, {
        method: 'POST',
        token,
        body: {
          title: 't',
          amount: 50000,
          category: 'food',
          date: '2026-01-01',
          paidBy,
          participants: [who],
          splitType: 'equal',
        },
      });
    await ex(ta, a, b);
    await ex(jb.data.token, b, c);
    await ex(jc.data.token, c, a); // A→B→C→A
    const { analyze } = await import('../shared/logic.js');
    const t = (await api(`/trips/${id}`, { token: ta })).data.trip;
    assert.deepEqual(analyze(t).settlement, []);
  });

  test('two people editing at the same time: nothing is lost, stale edits are refused', async () => {
    const d = await demo();
    const n0 = (await d.get()).expenses.length;
    await Promise.all(
      Array.from({ length: 24 }, (_, i) =>
        d.expense(i % 2 ? d.admin : d.tokens.Riya, {
          title: 'c' + i,
          amount: 100 + i,
          date: d.day(4),
          paidBy: d.ids.Riya,
          participants: [d.ids.Aman, d.ids.Riya],
        }),
      ),
    );
    const t = await d.get();
    assert.equal(t.expenses.length - n0, 24);
    const e = t.expenses.find((x) => x.title === 'c0');
    assert.equal(
      (
        await api(`/trips/${d.id}/expenses/${e.id}`, {
          method: 'PATCH',
          token: d.admin,
          body: { title: 'by Aman', rev: e.rev },
        })
      ).status,
      200,
    );
    const stale = await api(`/trips/${d.id}/expenses/${e.id}`, {
      method: 'PATCH',
      token: d.tokens.Riya,
      body: { title: 'by Riya', rev: e.rev },
    });
    assert.equal(stale.status, 409);
    assert.equal((await d.get()).expenses.find((x) => x.id === e.id).title, 'by Aman');
  });

  test('only the payer, creator or admin can edit or delete an expense', async () => {
    const d = await demo();
    const e = (await d.get()).expenses.find((x) => x.paidBy === d.ids.Karan);
    assert.equal(
      (await api(`/trips/${d.id}/expenses/${e.id}`, { method: 'DELETE', token: d.tokens.Neha })).status,
      403,
    );
    assert.equal(
      (await api(`/trips/${d.id}/expenses/${e.id}`, { method: 'DELETE', token: d.tokens.Karan })).status,
      200,
    );
  });
});

describe('closing and settling', () => {
  test('closing locks the trip; payments can still be recorded and change balances', async () => {
    const d = await demo();
    assert.equal((await api(`/trips/${d.id}/close`, { method: 'POST', token: d.admin })).data.trip.status, 'closed');
    assert.equal(
      (
        await d.expense(d.admin, {
          title: 'late',
          amount: 100,
          date: d.day(5),
          paidBy: d.ids.Aman,
          participants: [d.ids.Aman],
        })
      ).status,
      423,
    );
    assert.equal(
      (await api(`/trips/${d.id}/stops`, { method: 'POST', token: d.admin, body: { name: 'Mount Abu' } })).status,
      423,
    );
    assert.equal(
      (
        await api(`/trips/${d.id}/members/${d.ids.Karan}/leave`, {
          method: 'POST',
          token: d.tokens.Karan,
          body: { leftAt: d.day(1) },
        })
      ).status,
      423,
    );
    assert.equal(
      (
        await api(`/trips/${d.id}/members/${d.ids.Neha}`, {
          method: 'PATCH',
          token: d.admin,
          body: { joinedAt: d.day(1) },
        })
      ).status,
      423,
    );
    assert.equal((await api(`/join/${(await d.get()).code}`, { method: 'POST', body: { name: 'Late' } })).status, 423);

    const { analyze } = await import('../shared/logic.js');
    const plan = analyze(await d.get()).settlement;
    assert.ok(plan.length >= 1);
    for (const t of plan) {
      const payer = Object.keys(d.ids).find((n) => d.ids[n] === t.from);
      assert.equal(
        (
          await api(`/trips/${d.id}/payments`, {
            method: 'POST',
            token: d.tokens[payer],
            body: { from: t.from, to: t.to, amount: t.amount },
          })
        ).status,
        200,
      );
    }
    const done = analyze(await d.get());
    assert.deepEqual(done.settlement, [], 'everyone settled after paying the plan');
    assert.ok(Object.values(done.balances).every((b) => b.net === 0));
  });

  test('CSV export needs the member header and contains the settlement', async () => {
    const d = await demo();
    assert.equal((await api(`/trips/${d.id}/export.csv`)).status, 401);
    const r = await api(`/trips/${d.id}/export.csv`, { token: d.tokens.Neha });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/csv/);
    assert.match(r.data, /Settlement: from/);
  });
});

describe('security', () => {
  test('requests without a valid member token are refused', async () => {
    const d = await demo();
    assert.equal((await api(`/trips/${d.id}`)).status, 401);
    assert.equal((await api(`/trips/${d.id}`, { token: 'x'.repeat(24) })).status, 401);
    // tokens are accepted in the URL only for the live event stream
    assert.equal((await api(`/trips/${d.id}?token=${d.admin}`)).status, 401);
    assert.equal((await api(`/trips/${d.id}/export.csv?token=${d.admin}`)).status, 401);
  });

  test('security headers are set', async () => {
    const r = await api('/health');
    assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
    assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(r.headers.get('x-powered-by'), null);
  });

  test('malformed JSON and oversized bodies get clean errors', async () => {
    const r = await fetch(srv.base + '/api/trips', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad',
    });
    assert.equal(r.status, 400);
    const big = await api('/trips', { method: 'POST', body: { name: 'x'.repeat(300_000) } });
    assert.equal(big.status, 413);
  });

  test('unknown API routes return JSON 404', async () => {
    const r = await api('/nope');
    assert.equal(r.status, 404);
    assert.equal(r.data.error, 'Not found');
  });
});

describe('real-time sync', () => {
  test('other members receive a live update event when something changes', async () => {
    const d = await demo();
    const ctl = new AbortController();
    const res = await fetch(`${srv.base}/api/trips/${d.id}/events?token=${d.tokens.Neha}`, { signal: ctl.signal });
    assert.equal(res.headers.get('content-type'), 'text/event-stream');
    const reader = res.body.getReader();
    const seen = (async () => {
      let buf = '';
      while (!buf.includes('event: update')) buf += new TextDecoder().decode((await reader.read()).value);
      return buf;
    })();
    await d.expense(d.tokens.Riya, {
      title: 'Live',
      amount: 1000,
      date: d.day(4),
      paidBy: d.ids.Riya,
      participants: [d.ids.Riya],
    });
    const buf = await Promise.race([seen, new Promise((_, rej) => setTimeout(() => rej(new Error('no event')), 3000))]);
    assert.match(buf, /event: update/);
    ctl.abort();
  });
});

describe('rate limiting', () => {
  test('trip creation is rate limited per IP', async () => {
    const s = await startServer({ RATE_LIMIT_MULTIPLIER: '0.1' }); // 4 new trips per 15 minutes
    try {
      const codes = [];
      for (let i = 0; i < 6; i++) codes.push((await s.api('/demo', { method: 'POST' })).status);
      assert.deepEqual(codes.slice(0, 4), [200, 200, 200, 200]);
      assert.equal(codes[5], 429);
    } finally {
      await s.stop();
    }
  });
});
