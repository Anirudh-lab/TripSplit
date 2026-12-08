// Invite page: shows the trip and lets a new person join with their name (their join time is recorded).
import { useEffect, useState } from 'react';
import { useToast, Button, Spinner } from '../ui.jsx';
import { api, savedTrips, rememberTrip, today, localNow, fmtDay } from '../api.js';
import { go } from '../router.js';
import Brand from '../components/Brand.jsx';
export default function JoinPage({ code }) {
  const toast = useToast();
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api(`/join/${code}`)
      .then((i) => {
        if (savedTrips()[i.id]?.token) {
          go(`/t/${i.id}`);
          return;
        }
        setInfo(i);
      })
      .catch((e) => setErr(e.message));
  }, [code]);
  const join = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api(`/join/${code}`, { method: 'POST', body: { name, nowLocal: localNow() } });
      rememberTrip(r.trip, r.token);
      toast(`Welcome aboard, ${r.trip.me.name}!`, 'success');
      go(`/t/${r.trip.id}`);
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  };
  return (
    <div>
      <header className="topbar">
        <div className="topbar-inner">
          <Brand />
        </div>
      </header>
      <main className="container" id="main" style={{ maxWidth: 480, paddingTop: 40 }}>
        {err ? (
          <div className="card center stack">
            <div style={{ fontSize: 40 }}>🔍</div>
            <h2>{err}</h2>
            <p className="muted">Check the code with whoever invited you.</p>
            <a className="btn primary" href="#/">
              Go home
            </a>
          </div>
        ) : !info ? (
          <div className="card center">
            <Spinner dark />
          </div>
        ) : (
          <form className="card stack" onSubmit={join}>
            <div className="pill orange">You're invited</div>
            <h1>{info.name}</h1>
            <div className="muted">
              {fmtDay(info.startDate)} – {fmtDay(info.endDate)} · {info.memberCount} traveller
              {info.memberCount !== 1 ? 's' : ''} · admin {info.admin}
            </div>
            <div className="small bold">{info.route.join(' → ')}</div>
            {info.status === 'closed' ? (
              <div className="banner warn">This trip has been closed.</div>
            ) : (
              <>
                <label className="field">
                  Your name
                  <input
                    className="input"
                    required
                    autoFocus
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Neha"
                  />
                </label>
                <div className="hint">
                  Your join date is recorded as today ({fmtDay(today())}). You won't be charged for expenses before it
                  unless the admin explicitly includes you.
                </div>
                <Button className="btn primary block" busy={busy} type="submit">
                  Join trip
                </Button>
              </>
            )}
          </form>
        )}
      </main>
    </div>
  );
}
