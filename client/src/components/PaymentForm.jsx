// Dialog to record a settlement payment between two members.
import { useState } from 'react';
import { useTrip, Modal, Button } from '../ui.jsx';
import { today } from '../api.js';
import { toMinor } from '../../../shared/logic.js';
export default function PaymentForm({ initial, onClose }) {
  const { trip, run } = useTrip();
  const [f, setF] = useState({
    from: initial.from,
    to: initial.to,
    amount: initial.amount ? (initial.amount / 100).toString() : '',
    date: today(),
    note: '',
  });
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
    <Modal
      title="Record a payment"
      onClose={onClose}
      footer={
        <Button className="btn primary block" busy={busy} onClick={save}>
          Save payment
        </Button>
      }
    >
      <div className="grid2">
        <label className="field">
          From
          <select className="input" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })}>
            {trip.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          To
          <select className="input" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })}>
            {trip.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Amount ({trip.currency})
          <input
            className="input"
            inputMode="decimal"
            value={f.amount}
            onChange={(e) => setF({ ...f, amount: e.target.value })}
          />
        </label>
        <label className="field">
          Date
          <input className="input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </label>
      </div>
      <label className="field">
        Note
        <input
          className="input"
          value={f.note}
          onChange={(e) => setF({ ...f, note: e.target.value })}
          placeholder="UPI / cash"
        />
      </label>
      {err && (
        <div className="error-text" role="alert">
          {err}
        </div>
      )}
    </Modal>
  );
}
