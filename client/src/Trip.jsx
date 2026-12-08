import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { api, tokenFor, rememberTrip, forgetTrip, fmtDay, today, dayNumber } from './api.js';
import { TripCtx, useToast, Skeleton, Avatar } from './ui.jsx';
import { go } from './router.js';
import Brand from './components/Brand.jsx';
import ExpensesTab from './tabs/ExpensesTab.jsx';
import ExpenseForm from './components/ExpenseForm.jsx';
// The map (Leaflet) and the charts (Chart.js) are the heaviest parts, so they load only when their tab is opened.
const PlanTab = lazy(() => import('./tabs/PlanTab.jsx'));
const BalancesTab = lazy(() => import('./tabs/BalancesTab.jsx'));
const SummaryTab = lazy(() => import('./tabs/SummaryTab.jsx'));
const PeopleTab = lazy(() => import('./tabs/PeopleTab.jsx'));
const TabFallback = () => (
  <div className="stack">
    <Skeleton h={220} />
    <Skeleton h={80} />
    <Skeleton h={80} />
  </div>
);

const TABS = [
  ['plan', '🗺️', 'Route'],
  ['expenses', '🧾', 'Expenses'],
  ['balances', '⚖️', 'Balances'],
  ['summary', '📊', 'Summary'],
  ['people', '👥', 'People'],
];

export default function TripPage({ id, query }) {
  const toast = useToast();
  const [token] = useState(() => {
    const k = query.get('k');
    if (k) return k; // personal device link: adopt that identity (saved after the first successful load)
    return tokenFor(id);
  });
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState(null);
  const [live, setLive] = useState(false);
  const [tab, setTab] = useState(() => query.get('tab') || sessionStorage.getItem('tripsplit.tab.' + id) || 'plan');
  const [adding, setAdding] = useState(false);
  const versionRef = useRef(0);
  const inflight = useRef(null);
  const again = useRef(false);

  const apply = useCallback((t) => {
    if (!t) return;
    if (t.version < versionRef.current) return; // ignore stale responses
    versionRef.current = t.version;
    setTrip(t);
  }, []);

  // Bursts of live updates are coalesced: at most one request in flight, plus one follow-up.
  const load = useCallback(async () => {
    if (!token) {
      setError({ status: 401, message: 'You are not a member of this trip on this device.' });
      return;
    }
    if (inflight.current) {
      again.current = true;
      return inflight.current;
    }
    inflight.current = fetchTrip();
    try {
      await inflight.current;
    } finally {
      inflight.current = null;
    }
    if (again.current) {
      again.current = false;
      load();
    }
  }, [id, token]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchTrip = async () => {
    try {
      const r = await api(`/trips/${id}`, { token });
      apply(r.trip);
      rememberTrip(r.trip, token);
      if (query.get('k')) {
        history.replaceState(null, '', `#/t/${id}`);
      }
      setError(null);
    } catch (e) {
      if (e.status === 401 || e.status === 404) setError(e);
      else if (!trip) setError(e);
    }
  };

  useEffect(() => {
    load();
  }, [load]);

  // Real-time sync: Server-Sent Events; polling + focus refresh as fallback.
  useEffect(() => {
    if (!token) return;
    let es,
      retry,
      closed = false,
      isLive = false;
    const connect = () => {
      es = new EventSource(`/api/trips/${id}/events?token=${encodeURIComponent(token)}`);
      es.addEventListener('hello', (ev) => {
        const wasDown = !isLive;
        isLive = true;
        setLive(true);
        if (wasDown && JSON.parse(ev.data).version > versionRef.current) load(); // catch up after a reconnect
      });
      es.addEventListener('update', (ev) => {
        const d = JSON.parse(ev.data);
        if (d.version > versionRef.current) load();
      });
      es.onerror = () => {
        isLive = false;
        setLive(false);
        es.close();
        if (!closed) retry = setTimeout(connect, 4000);
      };
    };
    connect();
    // Polling is only a fallback for when the live connection is down.
    const poll = setInterval(() => {
      if (!isLive) load();
    }, 30000);
    const vis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', vis);
    return () => {
      closed = true;
      es?.close();
      clearTimeout(retry);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [id, token, load]);

  useEffect(() => {
    sessionStorage.setItem('tripsplit.tab.' + id, tab);
    window.scrollTo(0, 0);
  }, [tab, id]);

  /** Run a mutation: returns the result or null; handles toasts and conflict reloads. */
  const run = useCallback(
    async (method, path, body, success) => {
      try {
        const r = await api(`/trips/${id}${path}`, { method, body: body || {}, token });
        apply(r.trip);
        if (success) toast(success, 'success');
        return r.result ?? true;
      } catch (e) {
        toast(e.message, 'error', 5000);
        if (e.status === 409 || e.status === 404 || e.status === 423) load();
        return null;
      }
    },
    [id, token, apply, load, toast],
  );

  if (error) {
    return (
      <div>
        <header className="topbar">
          <div className="topbar-inner">
            <Brand />
          </div>
        </header>
        <main className="container" style={{ maxWidth: 480, paddingTop: 40 }}>
          <div className="card center stack">
            <div style={{ fontSize: 40 }}>{error.status === 404 ? '🧭' : '🔒'}</div>
            <h2>
              {error.status === 404
                ? 'Trip not found'
                : error.status === 401
                  ? 'Not a member yet'
                  : 'Could not load the trip'}
            </h2>
            <p className="muted">
              {error.status === 401
                ? 'Open the invite link (or enter the join code) to join this trip, or use your personal device link from the trip admin.'
                : error.message}
            </p>
            <div className="row" style={{ justifyContent: 'center' }}>
              {error.status !== 401 && error.status !== 404 && (
                <button className="btn" onClick={load}>
                  Retry
                </button>
              )}
              {error.status === 401 && tokenFor(id) && (
                <button
                  className="btn ghost"
                  onClick={() => {
                    forgetTrip(id);
                    go('/');
                  }}
                >
                  Forget trip
                </button>
              )}
              <a className="btn primary" href="#/">
                Home
              </a>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!trip) {
    return (
      <div>
        <header className="topbar">
          <div className="topbar-inner">
            <Brand />
          </div>
        </header>
        <main className="container stack">
          <Skeleton h={34} w="60%" />
          <Skeleton h={300} />
          <Skeleton h={80} />
          <Skeleton h={80} />
        </main>
      </div>
    );
  }

  const me = trip.members.find((m) => m.id === trip.me.id);
  const isAdmin = trip.me.role === 'admin';
  const closed = trip.status === 'closed';
  const t = today();
  const dayN = t >= trip.startDate && t <= trip.endDate ? dayNumber(trip, t) : null;
  const totalDays = dayNumber(trip, trip.endDate);
  const ctx = { trip, me, isAdmin, closed, run, token, reload: load, setTab, openAdd: () => setAdding(true) };

  return (
    <TripCtx.Provider value={ctx}>
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="logo" href="#/" aria-label="Home" style={{ textDecoration: 'none' }}>
            🧭
          </a>
          <div className="trip-head">
            <div className="t ellipsis">{trip.name}</div>
            <div className="muted tiny row" style={{ gap: 6 }}>
              <span
                className={`live-dot ${live ? 'on' : ''}`}
                title={live ? 'Live — changes sync instantly' : 'Reconnecting…'}
                aria-hidden="true"
              />
              <span className="sr-only" role="status">
                {live ? 'Live sync on' : 'Reconnecting'}
              </span>
              <span className="ellipsis">
                {fmtDay(trip.startDate, { day: 'numeric', month: 'short' })} –{' '}
                {fmtDay(trip.endDate, { day: 'numeric', month: 'short' })}
                {dayN ? ` · Day ${dayN} of ${totalDays}` : ''}
              </span>
            </div>
          </div>
          {closed ? (
            <span className="pill green">Closed</span>
          ) : isAdmin ? (
            <span className="pill blue">Admin</span>
          ) : null}
          <button
            className="btn icon ghost"
            onClick={() => setTab('people')}
            title={`You are ${me?.name}`}
            aria-label={`You are ${me?.name}. Open people and settings`}
            style={{ border: 'none' }}
          >
            <Avatar member={me} />
          </button>
        </div>
        <nav className="tabs" aria-label="Trip sections">
          {TABS.map(([k, , label]) => (
            <button
              key={k}
              aria-current={tab === k ? 'page' : undefined}
              className={tab === k ? 'on' : ''}
              onClick={() => setTab(k)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main className="container page" id="main" tabIndex={-1}>
        <h1 className="sr-only">
          {trip.name}: {TABS.find(([k]) => k === tab)?.[2]}
        </h1>
        {closed && tab !== 'summary' && (
          <div className="banner done" style={{ marginBottom: 12 }}>
            ✅ This trip is closed.{' '}
            <button className="link-btn" onClick={() => setTab('summary')}>
              See the final settlement →
            </button>
          </div>
        )}
        <Suspense fallback={<TabFallback />}>
          {tab === 'plan' && <PlanTab />}
          {tab === 'expenses' && <ExpensesTab />}
          {tab === 'balances' && <BalancesTab />}
          {tab === 'summary' && <SummaryTab />}
          {tab === 'people' && <PeopleTab />}
        </Suspense>
      </main>
      {!closed && (
        <button className="fab" onClick={() => setAdding(true)} aria-label="Add expense" title="Add expense">
          ＋
        </button>
      )}
      <nav className="bottom-nav" aria-label="Trip sections">
        {TABS.map(([k, i, label]) => (
          <button
            key={k}
            className={tab === k ? 'on' : ''}
            aria-current={tab === k ? 'page' : undefined}
            onClick={() => setTab(k)}
          >
            <span className="i" aria-hidden="true">
              {i}
            </span>
            {label}
          </button>
        ))}
      </nav>
      {adding && <ExpenseForm onClose={() => setAdding(false)} />}
    </TripCtx.Provider>
  );
}
