import { describe, it, expect } from 'vitest';
import { activeOn, clampToTrip, initialDraft, previewShares, toRequestBody } from './expenseDraft.js';

const trip = {
  startDate: '2026-01-01',
  endDate: '2026-01-06',
  members: [
    { id: 'a', joinedAt: '2026-01-01T00:00' },
    { id: 'b', joinedAt: '2026-01-01T00:00', leftAt: '2026-01-03' },
    { id: 'n', joinedAt: '2026-01-04T14:30' },
  ],
};
const me = { id: 'a' };

describe('expense draft helpers', () => {
  it('pre-selects only people on the trip that day', () => {
    expect(activeOn(trip, '2026-01-02')).toEqual(['a', 'b']);
    expect(activeOn(trip, '2026-01-05')).toEqual(['a', 'n']);
  });

  it('keeps new expense dates inside the trip', () => {
    expect(clampToTrip(trip, '2025-12-25')).toBe('2026-01-01');
    expect(clampToTrip(trip, '2026-01-03')).toBe('2026-01-03');
    expect(clampToTrip(trip, '2026-02-01')).toBe('2026-01-06');
  });

  it('starts a new draft with the payer as me and the late-joiner default', () => {
    const f = initialDraft({ trip, me, date: '2026-01-02' });
    expect(f).toMatchObject({ paidBy: 'a', splitType: 'equal', participants: ['a', 'b'], amount: '' });
  });

  it('turns an existing expense back into editable major units', () => {
    const expense = {
      title: 'Lunch',
      amount: 173000,
      splitType: 'exact',
      exact: { a: 45000 },
      participants: ['a'],
      date: '2026-01-04',
    };
    const f = initialDraft({ expense, trip, me, date: expense.date });
    expect(f.amount).toBe('1730');
    expect(f.exact).toEqual({ a: '450' });
  });

  it('previews shares that always add up to the total', () => {
    const f = { ...initialDraft({ trip, me, date: '2026-01-02' }), participants: ['a', 'b', 'n'] };
    const shares = previewShares(f, 100, ['a', 'b', 'n']);
    expect(Object.values(shares).reduce((x, y) => x + y, 0)).toBe(100);
    expect(previewShares(f, 0, ['a'])).toEqual({});
  });

  it('sends exact amounts or share weights only for the chosen split type', () => {
    const base = { ...initialDraft({ trip, me, date: '2026-01-02' }), title: 'Taxi', exact: { a: '30.5', b: 'x' } };
    expect(toRequestBody({ ...base, splitType: 'exact' }, 3050).exact).toEqual({ a: 3050, b: 0 });
    expect(toRequestBody({ ...base, splitType: 'equal' }, 3050).exact).toBeUndefined();
    expect(toRequestBody({ ...base, splitType: 'shares', shares: { a: 2 } }, 3050).shares).toEqual({ a: 2, b: 1 });
    expect(toRequestBody(base, 3050).stopId).toBeNull();
  });
});
