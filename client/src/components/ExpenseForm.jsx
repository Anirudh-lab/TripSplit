// Add / edit expense sheet: amount, split type, late-joiner-aware participant picker and a live preview of each share.
import { useMemo, useState } from 'react';
import { useTrip, Modal, Button } from '../ui.jsx';
import { today, fmtDay } from '../api.js';
import { CATEGORIES, CATEGORY_META, isActiveOn, toMinor, formatMoney } from '../../../shared/logic.js';
import {
  activeOn,
  clampToTrip,
  exactMinor,
  initialDraft,
  previewShares,
  toRequestBody,
} from './expense/expenseDraft.js';
import SplitTypePicker from './expense/SplitTypePicker.jsx';
import ParticipantPicker from './expense/ParticipantPicker.jsx';
import SplitPreview from './expense/SplitPreview.jsx';
export default function ExpenseForm({ expense, onClose }) {
  const { trip, me, isAdmin, closed, run } = useTrip();
  const order = useMemo(() => trip.members.map((m) => m.id), [trip.members]);
  const canEdit = !closed && (!expense || isAdmin || expense.createdBy === me.id || expense.paidBy === me.id);
  const initialDate = expense?.date || clampToTrip(trip, today());
  const [f, setF] = useState(() => initialDraft({ expense, trip, me, date: initialDate }));
  const [touched, setTouched] = useState(!!expense);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  const amount = toMinor(f.amount);
  const preview = useMemo(() => previewShares(f, amount, order), [f, amount, order]);
  const exactSum = Object.values(exactMinor(f)).reduce((a, b) => a + b, 0);

  const onDate = (date) => {
    // re-apply the late-joiner default unless the user already hand-picked people
    if (!touched) set({ date, participants: activeOn(trip, date) });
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
    const body = toRequestBody(f, amount);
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
              <SplitTypePicker value={f.splitType} onChange={(splitType) => set({ splitType })} />
            </div>
            <ParticipantPicker members={trip.members} participants={f.participants} date={f.date} onToggle={toggle} />
          </div>

          {f.participants.length > 0 && amount > 0 && (
            <SplitPreview trip={trip} f={f} set={set} amount={amount} preview={preview} exactSum={exactSum} />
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
