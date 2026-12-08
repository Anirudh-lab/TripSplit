// Expenses (add, edit with version check, delete) and settlement payments (allowed after the trip closes).
import express from 'express';
import { validateExpense, formatMoney, dayOf } from '../../shared/logic.js';
import { HttpError, bad, money, str, isDT, nowLocal } from '../lib/http.js';
import { rid } from '../lib/ids.js';
import { isAdmin, checkRev } from '../lib/auth.js';
import { cap, log, readExpense, canEditExpense } from '../lib/trip.js';
import { makeAction } from '../lib/action.js';

export function expenseRoutes({ store }) {
  const router = express.Router();
  const action = makeAction(store);

  router.post(
    '/trips/:id/expenses',
    action(
      (trip, me, req) => {
        const e = readExpense(req.body || {}, trip);
        const errs = validateExpense(trip, e, { isAdmin: isAdmin(me) });
        if (errs.length) throw bad(errs.join('. '));
        Object.assign(e, { id: rid(9), createdBy: me.id, createdAt: new Date().toISOString(), rev: 1 });
        cap(trip.expenses, 'expenses');
        trip.expenses.push(e);
        log(
          trip,
          me,
          `${me.name} added ${e.fixed ? 'fixed cost' : 'expense'} "${e.title}" (${formatMoney(e.amount, trip.currency)})`,
        );
        return { id: e.id };
      },
      { open: true },
    ),
  );

  router.patch(
    '/trips/:id/expenses/:eid',
    action(
      (trip, me, req) => {
        const cur = trip.expenses.find((x) => x.id === req.params.eid);
        if (!cur) throw new HttpError(404, 'This expense was deleted by someone else');
        if (!canEditExpense(me, cur))
          throw new HttpError(403, 'Only the payer, the creator or the admin can edit this expense');
        checkRev(cur, req.body?.rev);
        const e = readExpense({ ...cur, ...req.body }, trip);
        // people the admin already explicitly included stay allowed when a member edits the expense,
        // but only while the date is unchanged; moving the date re-checks everyone against the late-joiner rule
        const errs = validateExpense(trip, e, {
          isAdmin: isAdmin(me),
          preapproved: e.date === cur.date ? cur.participants : [],
        });
        if (errs.length) throw bad(errs.join('. '));
        Object.assign(cur, e, { rev: (cur.rev || 1) + 1, updatedAt: new Date().toISOString(), updatedBy: me.id });
        log(trip, me, `${me.name} edited "${cur.title}"`);
      },
      { open: true },
    ),
  );

  router.delete(
    '/trips/:id/expenses/:eid',
    action(
      (trip, me, req) => {
        const e = trip.expenses.find((x) => x.id === req.params.eid);
        if (!e) throw new HttpError(404, 'This expense was already deleted');
        if (!canEditExpense(me, e))
          throw new HttpError(403, 'Only the payer, the creator or the admin can delete this expense');
        trip.expenses = trip.expenses.filter((x) => x.id !== e.id);
        log(trip, me, `${me.name} deleted "${e.title}" (${formatMoney(e.amount, trip.currency)})`);
      },
      { open: true },
    ),
  );

  // ---------- settlement payments (allowed after close too) ----------
  router.post(
    '/trips/:id/payments',
    action((trip, me, req) => {
      const b = req.body || {};
      const amount = money(b.amount);
      if (!Number.isInteger(amount) || amount <= 0) throw bad('Amount must be positive');
      const from = trip.members.find((m) => m.id === b.from),
        to = trip.members.find((m) => m.id === b.to);
      if (!from || !to || from.id === to.id) throw bad('Choose two different people');
      if (!isAdmin(me) && me.id !== from.id && me.id !== to.id)
        throw new HttpError(403, 'Only the people involved or the admin can record this payment');
      const p = {
        id: rid(9),
        from: from.id,
        to: to.id,
        amount,
        date: isDT(b.date) ? b.date.slice(0, 10) : dayOf(nowLocal(req)),
        note: str(b.note, 200),
        createdBy: me.id,
        createdAt: new Date().toISOString(),
      };
      cap(trip.payments, 'payments');
      trip.payments.push(p);
      log(trip, me, `${from.name} paid ${to.name} ${formatMoney(amount, trip.currency)} (recorded by ${me.name})`);
      return { id: p.id };
    }),
  );
  router.delete(
    '/trips/:id/payments/:pid',
    action((trip, me, req) => {
      const p = trip.payments.find((x) => x.id === req.params.pid);
      if (!p) throw new HttpError(404, 'Payment not found');
      if (!isAdmin(me) && p.createdBy !== me.id)
        throw new HttpError(403, 'Only the admin or whoever recorded it can undo this');
      trip.payments = trip.payments.filter((x) => x.id !== p.id);
      log(trip, me, `${me.name} undid a recorded payment of ${formatMoney(p.amount, trip.currency)}`);
    }),
  );

  return router;
}
