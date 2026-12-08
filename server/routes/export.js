// CSV export of expenses, per-person shares, balances and the settlement (opens in Excel / Google Sheets).
import express from 'express';
import { computeShares, analyze } from '../../shared/logic.js';
import { wrap } from '../lib/http.js';
import { loadTrip } from '../lib/action.js';

export function exportRoutes({ store }) {
  const router = express.Router();

  router.get(
    '/trips/:id/export.csv',
    wrap(async (req, res) => {
      const { trip } = await loadTrip(store, req);
      const name = (id) => trip.members.find((m) => m.id === id)?.name || '?';
      const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const order = trip.members.map((m) => m.id);
      const rows = [
        [
          'Date',
          'Title',
          'Category',
          'Amount',
          'Paid by',
          'Split',
          'Fixed cost',
          ...trip.members.map((m) => `Share: ${m.name}`),
        ],
      ];
      for (const e of [...trip.expenses].sort((a, b) => a.date.localeCompare(b.date))) {
        const sh = computeShares(e, order);
        rows.push([
          e.date,
          e.title,
          e.category,
          (e.amount / 100).toFixed(2),
          name(e.paidBy),
          e.splitType,
          e.fixed ? 'yes' : '',
          ...order.map((id) => (sh[id] ? (sh[id] / 100).toFixed(2) : '')),
        ]);
      }
      const a = analyze(trip);
      rows.push([], ['Person', 'Paid', 'Consumed', 'Settled out', 'Settled in', 'Net']);
      for (const m of trip.members) {
        const b = a.balances[m.id];
        rows.push([m.name, b.paid / 100, b.consumed / 100, b.sent / 100, b.received / 100, b.net / 100]);
      }
      rows.push([], ['Settlement: from', 'to', 'amount']);
      for (const t of a.settlement) rows.push([name(t.from), name(t.to), (t.amount / 100).toFixed(2)]);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${trip.name.replace(/[^\w-]+/g, '_')}.csv"`);
      res.send('﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n'));
    }),
  );

  return router;
}
