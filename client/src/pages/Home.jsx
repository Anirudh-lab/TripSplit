// Home page: create a trip, open the demo, join by code, and trips saved on this device.
import { useState } from 'react';
import { useToast, Button } from '../ui.jsx';
import { api, savedTrips, rememberTrip, forgetTrip, today, localNow, fmtDay } from '../api.js';
import { MODE_META, MODES } from '../../../shared/logic.js';
import { go } from '../router.js';
import Brand from '../components/Brand.jsx';
const GITHUB_URL = import.meta.env.VITE_GITHUB_URL;

export default function Home() {
  const toast = useToast();
  const [mine, setMine] = useState(() => Object.entries(savedTrips()).sort((a, b) => b[1].at - a[1].at));
  const [showCreate, setShowCreate] = useState(false);
  const [code, setCode] = useState('');
  const [demoBusy, setDemoBusy] = useState(false);

  const demo = async () => {
    setDemoBusy(true);
    try {
      const r = await api('/demo', { method: 'POST' });
      rememberTrip(r.trip, r.token);
      go(`/t/${r.trip.id}`);
    } catch (e) {
      toast(e.message, 'error');
      setDemoBusy(false);
    }
  };
  const joinByCode = (e) => {
    e.preventDefault();
    const c = code
      .trim()
      .toUpperCase()
      .replace(/.*\/JOIN\//, '');
    if (c.length < 4) return toast('Enter the 6-character join code', 'error');
    go(`/join/${c}`);
  };

  return (
    <div>
      <header className="topbar">
        <div className="topbar-inner">
          <Brand />
          <div className="grow" />
          {GITHUB_URL && (
            <a className="btn sm ghost" href={GITHUB_URL} target="_blank" rel="noreferrer">
              GitHub
            </a>
          )}
        </div>
      </header>
      <main id="main">
        <section className="hero">
          <div className="container">
            <div className="pill blue" style={{ marginBottom: 12 }}>
              Multi-stop routes · Fair splits · Fewest payments
            </div>
            <h1>
              Plan the trip together.
              <br />
              <span className="grad">Settle up in seconds.</span>
            </h1>
            <p className="muted" style={{ maxWidth: 560, fontSize: '1.05rem' }}>
              Build a shared route with as many stops as you like, track every expense as you go — late joiners and
              early leavers handled automatically — and get a minimal "who pays whom" plan when the trip ends.
            </p>
            <div className="row wrap" style={{ gap: 10, marginTop: 20 }}>
              <button className="btn primary" onClick={() => setShowCreate(true)}>
                ＋ Create a trip
              </button>
              <Button className="btn accent" busy={demoBusy} onClick={demo}>
                ✨ Try the demo trip
              </Button>
            </div>
            <form onSubmit={joinByCode} className="row" style={{ marginTop: 16, maxWidth: 420 }}>
              <input
                className="input"
                placeholder="Have a join code? e.g. K7P2QX"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                aria-label="Join code"
              />
              <button className="btn ghost" type="submit">
                Join
              </button>
            </form>
          </div>
        </section>
        <div className="container stack">
          {showCreate && <CreateTrip onClose={() => setShowCreate(false)} />}
          {mine.length > 0 && (
            <div className="card">
              <div className="card-title">
                <h2>Your trips</h2>
                <span className="muted small">on this device</span>
              </div>
              <div className="list">
                {mine.map(([id, t]) => (
                  <div key={id} className="item">
                    <a href={`#/t/${id}`} className="grow" style={{ textDecoration: 'none', color: 'inherit' }}>
                      <div className="bold">{t.name}</div>
                      <div className="muted small">
                        {fmtDay(t.startDate)} – {fmtDay(t.endDate)} · you are {t.me}
                      </div>
                    </a>
                    <button
                      className="btn sm ghost"
                      onClick={() => {
                        if (confirm('Remove this trip from this device? (It stays on the server.)')) {
                          forgetTrip(id);
                          setMine((m) => m.filter((x) => x[0] !== id));
                        }
                      }}
                      aria-label="Forget trip"
                    >
                      ✕
                    </button>
                    <a className="btn sm primary" href={`#/t/${id}`}>
                      Open
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="feature-grid">
            {[
              [
                '🗺️',
                'Multi-stop routes',
                'Add, reorder or insert stops anywhere. Pick a travel mode per leg and see it on the map.',
              ],
              ['👥', 'Live collaboration', 'Invite by link, QR or code. Every change syncs instantly to everyone.'],
              ['🧾', 'Fair splitting', 'Equal, exact or weighted splits. Late joiners never pay for what they missed.'],
              [
                '🤝',
                'Minimal settlement',
                'Optimal debt simplification — the fewest possible payments, circular debts cancelled.',
              ],
            ].map(([e, t, d]) => (
              <div key={t} className="feature">
                <div className="e">{e}</div>
                <div className="bold" style={{ marginTop: 6 }}>
                  {t}
                </div>
                <div className="muted small">{d}</div>
              </div>
            ))}
          </div>
          <p className="center muted tiny" style={{ marginTop: 32 }}>
            Built for GDG IIT Patna × Hack2Skill · All money maths is deterministic code, never AI.
          </p>
        </div>
      </main>
    </div>
  );
}

function CreateTrip({ onClose }) {
  const toast = useToast();
  const t = today();
  const plus = (d, n) => {
    const x = new Date(d + 'T00:00:00Z');
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  };
  const [f, setF] = useState({
    name: '',
    adminName: '',
    origin: '',
    destination: '',
    startDate: t,
    endDate: plus(t, 4),
    currency: 'INR',
    budget: '',
    mode: 'train',
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (!f.adminName.trim()) return setErr('Please enter your name');
    setBusy(true);
    try {
      const r = await api('/trips', { method: 'POST', body: { ...f, nowLocal: localNow() } });
      rememberTrip(r.trip, r.token);
      toast('Trip created — invite your friends!', 'success');
      go(`/t/${r.trip.id}?tab=people`);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };
  return (
    <form className="card stack" onSubmit={submit}>
      <div className="card-title" style={{ marginBottom: 0 }}>
        <h2>Create a trip</h2>
        <button type="button" className="btn icon ghost" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <div className="grid2">
        <label className="field">
          Trip name
          <input
            className="input"
            required
            value={f.name}
            onChange={set('name')}
            placeholder="Rajasthan Trip"
            autoFocus
          />
        </label>
        <label className="field">
          Your name
          <input className="input" required value={f.adminName} onChange={set('adminName')} placeholder="Aman" />
        </label>
        <label className="field">
          Origin
          <input className="input" required value={f.origin} onChange={set('origin')} placeholder="Delhi" />
        </label>
        <label className="field">
          Destination
          <input className="input" required value={f.destination} onChange={set('destination')} placeholder="Udaipur" />
        </label>
        <label className="field">
          Start date
          <input className="input" type="date" required value={f.startDate} onChange={set('startDate')} />
        </label>
        <label className="field">
          End date
          <input className="input" type="date" required min={f.startDate} value={f.endDate} onChange={set('endDate')} />
        </label>
        <label className="field">
          Base currency
          <select className="input" value={f.currency} onChange={set('currency')}>
            {['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'THB', 'JPY', 'AUD', 'CAD'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Budget (optional)
          <input className="input" inputMode="decimal" value={f.budget} onChange={set('budget')} placeholder="45000" />
        </label>
      </div>
      <label className="field">
        How are you travelling from origin to destination?
        <select className="input" value={f.mode} onChange={set('mode')}>
          {MODES.map((m) => (
            <option key={m} value={m}>
              {MODE_META[m].icon} {MODE_META[m].label}
            </option>
          ))}
        </select>
      </label>
      <div className="hint">
        You'll be the Trip Admin. You can add stops in between, then invite friends with a link or code.
      </div>
      {err && (
        <div className="error-text" role="alert">
          {err}
        </div>
      )}
      <Button className="btn primary block" busy={busy} type="submit">
        Create trip
      </Button>
    </form>
  );
}
