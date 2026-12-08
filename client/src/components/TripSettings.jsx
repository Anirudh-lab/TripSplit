// Admin card to edit the trip name, dates, currency and budget.
import { useState } from 'react';
import { useTrip, Button } from '../ui.jsx';
import { fmtDay } from '../api.js';

export default function TripSettings() {
  const { trip, run } = useTrip();
  const [f, setF] = useState({
    name: trip.name,
    startDate: trip.startDate,
    endDate: trip.endDate,
    currency: trip.currency,
    budget: trip.budget ? (trip.budget / 100).toString() : '',
  });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const save = async () => {
    setBusy(true);
    await run('PATCH', '', f, 'Trip settings saved');
    setBusy(false);
  };
  return (
    <div className="card">
      <div className="card-title">
        <h2>Trip settings</h2>
        <button className="btn sm ghost" onClick={() => setOpen(!open)}>
          {open ? 'Hide' : 'Edit'}
        </button>
      </div>
      {!open ? (
        <div className="muted small">
          {trip.currency} · {fmtDay(trip.startDate)} – {fmtDay(trip.endDate)}
          {trip.budget ? ` · budget ${(trip.budget / 100).toLocaleString('en-IN')}` : ''}
        </div>
      ) : (
        <div className="col" style={{ gap: 12 }}>
          <label className="field">
            Name
            <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </label>
          <div className="grid2">
            <label className="field">
              Start
              <input
                className="input"
                type="date"
                value={f.startDate}
                onChange={(e) => setF({ ...f, startDate: e.target.value })}
              />
            </label>
            <label className="field">
              End
              <input
                className="input"
                type="date"
                value={f.endDate}
                onChange={(e) => setF({ ...f, endDate: e.target.value })}
              />
            </label>
            <label className="field">
              Currency
              <select className="input" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
                {['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'THB', 'JPY', 'AUD', 'CAD'].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Budget
              <input
                className="input"
                inputMode="decimal"
                value={f.budget}
                onChange={(e) => setF({ ...f, budget: e.target.value })}
                placeholder="none"
              />
            </label>
          </div>
          <Button className="btn primary" busy={busy} onClick={save}>
            Save settings
          </Button>
        </div>
      )}
    </div>
  );
}
