import { useMemo, useState } from 'react';
import { useTrip, Money, Avatar, Empty, Modal, Button } from '../ui.jsx';
import { today, fmtDay, dayNumber } from '../api.js';
import { computeBalances, simplifyDebts, toMinor, formatMoney } from '../../../shared/logic.js';

export default function BalancesTab() {
  const { trip, me, isAdmin, run } = useTrip();
  const days = useMemo(() => {
    const out = [];
    const d = new Date(trip.startDate + 'T00:00:00Z');
    const end = new Date(trip.endDate + 'T00:00:00Z');
    while (d <= end && out.length < 400) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
    return out;
  }, [trip.startDate, trip.endDate]);
  const [idx, setIdx] = useState(days.length); // days.length = "now / everything"
  const asOf = idx >= days.length ? null : days[idx];
  const bal = useMemo(() => computeBalances(trip, asOf), [trip, asOf]);
  const max = Math.max(1, ...Object.values(bal).map((b) => Math.abs(b.net)));
  const settle = useMemo(() => simplifyDebts(Object.fromEntries(Object.entries(bal).map(([k, v]) => [k, v.net]))), [bal]);
  const [pay, setPay] = useState(null);
  const m = (id) => trip.members.find((x) => x.id === id);
  const mine = bal[me.id];
  const allSettled = trip.expenses.length > 0 && settle.length === 0 && !asOf;

  return (
    <div className="two-col">
      <div className="stack" style={{ marginTop: 0 }}>
        <div className="card" style={{ background: 'linear-gradient(135deg, var(--primary), #6d28d9)', color: '#fff', border: 'none' }}>
          <div className="small" style={{ opacity: 0.85 }}>{asOf ? `Your balance at end of Day ${dayNumber(trip, asOf)}` : 'Your balance right now'}</div>
          <div style={{ fontSize: '2rem', fontWeight: 800 }} className="num">
            {mine.net === 0 ? 'All square ✨' : mine.net > 0 ? <>You are owed {formatMoney(mine.net, trip.currency)}</> : <>You owe {formatMoney(-mine.net, trip.currency)}</>}
          </div>
          <div className="small" style={{ opacity: 0.85 }}>Paid {formatMoney(mine.paid, trip.currency)} · your share {formatMoney(mine.consumed, trip.currency)}{mine.sent || mine.received ? ` · settled ${formatMoney(mine.sent - mine.received, trip.currency)}` : ''}</div>
        </div>

        <div className="card">
          <div className="card-title"><h2>Running balances</h2><span className="pill">{asOf ? `as of ${fmtDay(asOf)}` : 'live'}</span></div>
          <div className="small muted" style={{ marginBottom: 4 }}>Time travel: see who owed whom at any point in the trip</div>
          <input type="range" min={0} max={days.length} value={idx} onChange={(e) => setIdx(+e.target.value)} aria-label="Show balances as of day" aria-valuetext={asOf ? `End of Day ${idx + 1}, ${fmtDay(asOf)}` : 'Now, all expenses'} />
          <div className="row between tiny muted"><span>Day 1</span><span className="bold" style={{ color: 'var(--primary)' }}>{asOf ? `Day ${idx + 1} · ${fmtDay(asOf)}` : 'Now (all expenses)'}</span><span>Now</span></div>
          <div style={{ marginTop: 12 }}>
            {trip.members.map((mm) => {
              const b = bal[mm.id];
              const w = (Math.abs(b.net) / max) * 50;
              return (
                <div key={mm.id} className="bal-row">
                  <span className="row ellipsis" style={{ gap: 6 }}><Avatar member={mm} size="sm" /><span className="small bold ellipsis">{mm.name}{mm.id === me.id ? ' (you)' : ''}</span></span>
                  <div className="bal-track" aria-hidden="true" title={`${mm.name}: ${formatMoney(b.net, trip.currency)}`}>
                    <div className="mid" />
                    <div className="bar" style={{ left: b.net >= 0 ? '50%' : `${50 - w}%`, width: `${w}%`, background: b.net >= 0 ? 'var(--green)' : 'var(--red)' }} />
                  </div>
                  <span className="small bold" style={{ textAlign: 'right' }}><Money v={b.net} signed /></span>
                </div>
              );
            })}
          </div>
          <div className="hint" style={{ marginTop: 8 }}>Green = is owed money · Red = owes money. Net = paid − share of expenses (± recorded settlements).</div>
        </div>
      </div>

      <div className="stack" style={{ marginTop: 0 }}>
        <div className="card">
          <div className="card-title"><h2>Settle up</h2>{settle.length > 0 && <span className="pill blue">{settle.length} payment{settle.length > 1 ? 's' : ''}</span>}</div>
          {asOf && <div className="banner info small" style={{ marginBottom: 10 }}>Showing what the settlement would have been at the end of Day {idx + 1}.</div>}
          {!trip.expenses.length ? <Empty icon="⚖️" title="Nothing to settle yet">Balances appear as soon as expenses are added.</Empty>
            : allSettled ? <Empty icon="🎉" title="Everyone is settled up!">No payments needed.</Empty>
            : (
              <div className="col" style={{ gap: 8 }}>
                {settle.map((t, i) => {
                  const involved = t.from === me.id || t.to === me.id;
                  return (
                    <div key={i} className="settle" style={involved ? { background: 'var(--primary-soft)' } : undefined}>
                      <Avatar member={m(t.from)} size="sm" />
                      <span className="grow small"><b>{m(t.from)?.name}</b> <span className="arrow">pays</span> <b>{m(t.to)?.name}</b></span>
                      <span className="bold"><Money v={t.amount} /></span>
                      {!asOf && (isAdmin || involved) && <button className="btn sm success" onClick={() => setPay(t)}>Mark paid</button>}
                    </div>
                  );
                })}
                <div className="hint">Debts are simplified to the minimum possible number of payments.</div>
              </div>
            )}
        </div>

        <div className="card">
          <div className="card-title"><h2>Recorded payments</h2><button className="btn sm ghost" onClick={() => setPay({ from: me.id, to: trip.members.find((x) => x.id !== me.id)?.id, amount: 0 })}>＋ Record</button></div>
          {!trip.payments.length ? <div className="muted small">No settlement payments recorded yet. Tap "Mark paid" when someone pays back.</div> : (
            <div className="list">
              {[...trip.payments].reverse().map((p) => (
                <div key={p.id} className="item">
                  <span className="grow small"><b>{m(p.from)?.name}</b> paid <b>{m(p.to)?.name}</b> · {fmtDay(p.date)}{p.note ? ` · ${p.note}` : ''}</span>
                  <span className="bold"><Money v={p.amount} /></span>
                  {(isAdmin || p.createdBy === me.id) && <button className="btn sm ghost" onClick={() => confirm('Undo this payment?') && run('DELETE', `/payments/${p.id}`, null, 'Payment removed')}>Undo</button>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {pay && <PaymentForm initial={pay} onClose={() => setPay(null)} />}
    </div>
  );
}

function PaymentForm({ initial, onClose }) {
  const { trip, run } = useTrip();
  const [f, setF] = useState({ from: initial.from, to: initial.to, amount: initial.amount ? (initial.amount / 100).toString() : '', date: today(), note: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    const amount = toMinor(f.amount);
    if (!(amount > 0)) return setErr('Enter a valid amount');
    if (f.from === f.to) return setErr('Choose two different people');
    setBusy(true);
    const ok = await run('POST', '/payments', { ...f, amount }, 'Payment recorded');
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal title="Record a payment" onClose={onClose} footer={<Button className="btn primary block" busy={busy} onClick={save}>Save payment</Button>}>
      <div className="grid2">
        <label className="field">From<select className="input" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })}>{trip.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label className="field">To<select className="input" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })}>{trip.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label className="field">Amount ({trip.currency})<input className="input" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
        <label className="field">Date<input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
      </div>
      <label className="field">Note<input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="UPI / cash" /></label>
      {err && <div className="error-text" role="alert">{err}</div>}
    </Modal>
  );
}
