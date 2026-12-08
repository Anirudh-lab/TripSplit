// Add / edit expense sheet: amount, split type, late-joiner-aware participant picker and a live preview of each share.
import { useMemo, useState } from 'react';
import { useTrip, Modal, Button, Money, Avatar } from '../ui.jsx';
import { today, fmtDay } from '../api.js';
import { CATEGORIES, CATEGORY_META, computeShares, isActiveOn, toMinor, formatMoney } from '../../../shared/logic.js';
export default function ExpenseForm({ expense, onClose }) {
  const { trip, me, isAdmin, closed, run } = useTrip();
  const order = useMemo(() => trip.members.map((m) => m.id), [trip.members]);
  const canEdit = !closed && (!expense || isAdmin || expense.createdBy === me.id || expense.paidBy === me.id);
  const clampDay = (d) => (d < trip.startDate ? trip.startDate : d > trip.endDate ? trip.endDate : d);
  const initialDate = expense?.date || clampDay(today());
  const [f, setF] = useState(() => ({
    title: expense?.title || '',
    amount: expense ? (expense.amount / 100).toString() : '',
    category: expense?.category || 'food',
    date: initialDate,
    paidBy: expense?.paidBy || me.id,
    splitType: expense?.splitType || 'equal',
    participants: expense?.participants || trip.members.filter((m) => isActiveOn(m, initialDate)).map((m) => m.id),
    exact: Object.fromEntries(Object.entries(expense?.exact || {}).map(([k, v]) => [k, (v / 100).toString()])),
    shares: expense?.shares || {},
    fixed: expense?.fixed || false,
    notes: expense?.notes || '',
    stopId: expense?.stopId || '',
  }));
  const [touched, setTouched] = useState(!!expense);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  const amount = toMinor(f.amount);
  const preview = useMemo(() => {
    if (!(amount > 0)) return {};
    return computeShares(
      {
        amount,
        splitType: f.splitType,
        participants: f.participants,
        exact: Object.fromEntries(f.participants.map((p) => [p, toMinor(f.exact[p] || 0) || 0])),
        shares: Object.fromEntries(f.participants.map((p) => [p, Number(f.shares[p] ?? 1)])),
      },
      order,
    );
  }, [amount, f, order]);
  const exactSum = f.participants.reduce((a, p) => a + (toMinor(f.exact[p] || 0) || 0), 0);

  const onDate = (date) => {
    // re-apply the late-joiner default unless the user already hand-picked people
    if (!touched) set({ date, participants: trip.members.filter((m) => isActiveOn(m, date)).map((m) => m.id) });
    else set({ date });
  };
  const toggle = (m) => {
    if (!canEdit) return;
    const active = isActiveOn(m, f.date);
    const on = f.participants.includes(m.id);
    if (!on && !active && !isAdmin && !(expense && f.date === expense.date && expense.participants.includes(m.id))) {
      setErr(`${m.name} wasn't on the trip on ${fmtDay(f.date)}. Only the Trip Admin can explicitly include them.`);
      return;
    }
    setErr('');
    setTouched(true);
    set({
      participants: on
        ? f.participants.filter((x) => x !== m.id)
        : order.filter((id) => id === m.id || f.participants.includes(id)),
    });
  };

  const save = async (e) => {
    e?.preventDefault();
    setErr('');
    if (!f.title.trim()) return setErr('Give the expense a title');
    if (!(amount > 0)) return setErr('Enter a valid amount (up to 2 decimals)');
    if (!f.participants.length) return setErr('Select at least one person');
    if (f.splitType === 'exact' && exactSum !== amount)
      return setErr(
        `Exact amounts add up to ${formatMoney(exactSum, trip.currency)}, not ${formatMoney(amount, trip.currency)}`,
      );
    const body = {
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
      exact:
        f.splitType === 'exact'
          ? Object.fromEntries(f.participants.map((p) => [p, toMinor(f.exact[p] || 0) || 0]))
          : undefined,
      shares:
        f.splitType === 'shares'
          ? Object.fromEntries(f.participants.map((p) => [p, Number(f.shares[p] ?? 1)]))
          : undefined,
    };
    setBusy(true);
    const ok = expense
      ? await run('PATCH', `/expenses/${expense.id}`, { ...body, rev: expense.rev }, 'Expense updated')
      : await run('POST', '/expenses', body, `Added ${f.title}`);
    setBusy(false);
    if (ok) onClose();
  };
  const del = async () => {
    if (!confirm(`Delete "${expense.title}"?`)) return;
    setBusy(true);
    const ok = await run('DELETE', `/expenses/${expense.id}`, null, 'Expense deleted');
    setBusy(false);
    if (ok) onClose();
  };
  const autoTitle = (c) => {
    if (!f.title || Object.values(CATEGORY_META).some((m) => m.label === f.title))
      set({ category: c, title: CATEGORY_META[c].label });
    else set({ category: c });
  };
  const offTripIncluded = f.participants
    .map((id) => trip.members.find((m) => m.id === id))
    .filter((m) => m && !isActiveOn(m, f.date));

  return (
    <Modal
      title={expense ? (canEdit ? 'Edit expense' : 'Expense details') : 'Add expense'}
      onClose={onClose}
      footer={
        canEdit ? (
          <>
            {expense && (
              <button className="btn danger" onClick={del} disabled={busy}>
                Delete
              </button>
            )}
            <Button className="btn primary grow" busy={busy} onClick={save}>
              {expense ? 'Save changes' : 'Add expense'}
            </Button>
          </>
        ) : (
          <button className="btn block" onClick={onClose}>
            Close
          </button>
        )
      }
    >
      <form onSubmit={save} className="col" style={{ gap: 14 }}>
        <fieldset
          disabled={!canEdit}
          style={{ border: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div className="amount-wrap">
            <div className="muted tiny bold">AMOUNT ({trip.currency})</div>
            <input
              className="amount-input num"
              inputMode="decimal"
              placeholder="0"
              value={f.amount}
              onChange={(e) => set({ amount: e.target.value })}
              autoFocus={!expense}
              aria-label="Amount"
            />
          </div>
          <input
            className="input"
            placeholder="What was it for? e.g. Dinner at Chokhi Dhani"
            value={f.title}
            onChange={(e) => set({ title: e.target.value })}
            aria-label="Title"
          />
          <div className="chips" role="group" aria-label="Category">
            {CATEGORIES.map((c) => (
              <button
                type="button"
                key={c}
                className={`chip ${f.category === c ? 'on' : ''}`}
                aria-pressed={f.category === c}
                onClick={() => autoTitle(c)}
              >
                {CATEGORY_META[c].icon} {CATEGORY_META[c].label}
              </button>
            ))}
          </div>
          <div className="grid2">
            <label className="field">
              Date
              <input className="input" type="date" value={f.date} onChange={(e) => onDate(e.target.value)} required />
            </label>
            <label className="field">
              Paid by
              <select className="input" value={f.paidBy} onChange={(e) => set({ paidBy: e.target.value })}>
                {trip.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id === me.id ? `${m.name} (you)` : m.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div>
            <div className="row between" style={{ marginBottom: 8 }}>
              <span className="bold small" id="split-among">
                Split among
              </span>
              <div className="seg" role="radiogroup" aria-label="Split type">
                {[
                  ['equal', 'Equal'],
                  ['exact', 'Exact'],
                  ['shares', 'Shares'],
                ].map(([k, l]) => (
                  <button
                    type="button"
                    key={k}
                    role="radio"
                    aria-checked={f.splitType === k}
                    className={f.splitType === k ? 'on' : ''}
                    onClick={() => set({ splitType: k })}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div className="chips" role="group" aria-labelledby="split-among">
              {trip.members.map((m) => {
                const active = isActiveOn(m, f.date);
                const on = f.participants.includes(m.id);
                return (
                  <button
                    type="button"
                    key={m.id}
                    className={`chip ${on ? 'on' : ''} ${active ? '' : 'off-trip'}`}
                    aria-pressed={on}
                    onClick={() => toggle(m)}
                    title={active ? '' : `${m.name} was not on the trip on this date`}
                  >
                    <span aria-hidden="true">{on ? '✓' : '＋'}</span> {m.name}
                    {!active && (
                      <span className="tiny">
                        {m.leftAt && f.date > m.leftAt.slice(0, 10) ? ' (left)' : ' (not joined)'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {offTripIncluded.length > 0 && (
              <div className="banner warn small" style={{ marginTop: 8 }} role="status">
                ⚠️ {offTripIncluded.map((m) => m.name).join(', ')} {offTripIncluded.length > 1 ? "weren't" : "wasn't"}{' '}
                on the trip on this date — included explicitly by the admin.
              </div>
            )}
          </div>

          {f.participants.length > 0 && amount > 0 && (
            <div className="card flat" style={{ background: 'var(--surface-2)', border: 'none', padding: 12 }}>
              {f.participants.map((id) => {
                const m = trip.members.find((x) => x.id === id);
                return (
                  <div key={id} className="row between" style={{ padding: '4px 0' }}>
                    <span className="row">
                      <Avatar member={m} size="sm" /> <span className="small bold">{m.name}</span>
                      {id === f.paidBy && <span className="pill green">paid</span>}
                    </span>
                    {f.splitType === 'exact' ? (
                      <input
                        className="input num"
                        style={{ width: 120, minHeight: 36, padding: '6px 10px', textAlign: 'right' }}
                        inputMode="decimal"
                        placeholder="0"
                        value={f.exact[id] || ''}
                        onChange={(e) => set({ exact: { ...f.exact, [id]: e.target.value } })}
                        aria-label={`Exact amount for ${m.name}`}
                      />
                    ) : f.splitType === 'shares' ? (
                      <span className="row">
                        <input
                          className="input num"
                          style={{ width: 64, minHeight: 36, padding: '6px 8px', textAlign: 'center' }}
                          inputMode="decimal"
                          value={f.shares[id] ?? 1}
                          onChange={(e) => set({ shares: { ...f.shares, [id]: e.target.value } })}
                          aria-label={`Shares for ${m.name}`}
                        />
                        <span className="small num" style={{ width: 90, textAlign: 'right' }}>
                          <Money v={preview[id] || 0} />
                        </span>
                      </span>
                    ) : (
                      <span className="small bold">
                        <Money v={preview[id] || 0} />
                      </span>
                    )}
                  </div>
                );
              })}
              {f.splitType === 'exact' && (
                <div
                  className={`small bold ${exactSum === amount ? 'pos' : 'neg'}`}
                  style={{ textAlign: 'right', marginTop: 6 }}
                  aria-live="polite"
                >
                  {exactSum === amount
                    ? '✓ Adds up'
                    : `${formatMoney(amount - exactSum, trip.currency)} left to assign`}
                </div>
              )}
              {f.splitType === 'equal' && amount % f.participants.length !== 0 && (
                <div className="hint" style={{ marginTop: 6 }}>
                  Doesn't divide evenly — the extra paise go to the first {amount % f.participants.length} person(s) so
                  the total matches exactly.
                </div>
              )}
            </div>
          )}

          <label className="row small bold" style={{ gap: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={f.fixed} onChange={(e) => set({ fixed: e.target.checked })} />
            📌 Fixed / pre-booked cost (hotel, tickets, rental) — split among exactly the people listed
          </label>
          <div className="grid2">
            <label className="field">
              At stop (optional)
              <select className="input" value={f.stopId} onChange={(e) => set({ stopId: e.target.value })}>
                <option value="">—</option>
                {trip.stops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Notes
              <input
                className="input"
                value={f.notes}
                onChange={(e) => set({ notes: e.target.value })}
                placeholder="Optional"
              />
            </label>
          </div>
          {expense && (
            <div className="hint">
              Added by {trip.members.find((m) => m.id === expense.createdBy)?.name || '—'}
              {expense.updatedAt ? ` · edited ${new Date(expense.updatedAt).toLocaleString('en-IN')}` : ''}
            </div>
          )}
          {!canEdit && !closed && (
            <div className="hint">Only the payer, whoever added it, or the admin can change this expense.</div>
          )}
        </fieldset>
        {err && (
          <div className="error-text" role="alert">
            {err}
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
