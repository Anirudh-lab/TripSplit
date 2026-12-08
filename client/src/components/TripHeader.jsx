// Trip header (name, dates, live status, role) with the tab bar, plus the bottom tab bar used on phones.
import { fmtDay, today, dayNumber } from '../api.js';
import { Avatar } from '../ui.jsx';

export const TABS = [
  ['plan', '🗺️', 'Route'],
  ['expenses', '🧾', 'Expenses'],
  ['balances', '⚖️', 'Balances'],
  ['summary', '📊', 'Summary'],
  ['people', '👥', 'People'],
];

const shortDay = (d) => fmtDay(d, { day: 'numeric', month: 'short' });

export function TripHeader({ trip, me, isAdmin, closed, live, tab, setTab }) {
  const t = today();
  const dayN = t >= trip.startDate && t <= trip.endDate ? dayNumber(trip, t) : null;
  const totalDays = dayNumber(trip, trip.endDate);
  return (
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
              {shortDay(trip.startDate)} – {shortDay(trip.endDate)}
              {dayN ? ` · Day ${dayN} of ${totalDays}` : ''}
            </span>
          </div>
        </div>
        {closed && <span className="pill green">Closed</span>}
        {!closed && isAdmin && <span className="pill blue">Admin</span>}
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
        {TABS.map(([key, , label]) => (
          <button
            key={key}
            aria-current={tab === key ? 'page' : undefined}
            className={tab === key ? 'on' : ''}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </nav>
    </header>
  );
}

export function BottomNav({ tab, setTab }) {
  return (
    <nav className="bottom-nav" aria-label="Trip sections">
      {TABS.map(([key, icon, label]) => (
        <button
          key={key}
          className={tab === key ? 'on' : ''}
          aria-current={tab === key ? 'page' : undefined}
          onClick={() => setTab(key)}
        >
          <span className="i" aria-hidden="true">
            {icon}
          </span>
          {label}
        </button>
      ))}
    </nav>
  );
}
