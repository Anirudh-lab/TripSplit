// Full-page states for a trip that cannot be shown yet: an error (not a member, not found, offline) or loading.
import { tokenFor, forgetTrip } from '../api.js';
import { Skeleton } from '../ui.jsx';
import { go } from '../router.js';
import Brand from './Brand.jsx';

function Shell({ children, narrow }) {
  return (
    <div>
      <header className="topbar">
        <div className="topbar-inner">
          <Brand />
        </div>
      </header>
      {narrow ? (
        <main className="container" style={{ maxWidth: 480, paddingTop: 40 }}>
          {children}
        </main>
      ) : (
        <main className="container stack">{children}</main>
      )}
    </div>
  );
}

const TITLES = { 404: 'Trip not found', 401: 'Not a member yet' };
const NOT_MEMBER_HELP =
  'Open the invite link (or enter the join code) to join this trip, or use your personal device link from the trip admin.';

export function TripError({ id, error, onRetry }) {
  const { status } = error;
  return (
    <Shell narrow>
      <div className="card center stack">
        <div style={{ fontSize: 40 }} aria-hidden="true">
          {status === 404 ? '🧭' : '🔒'}
        </div>
        <h2>{TITLES[status] || 'Could not load the trip'}</h2>
        <p className="muted">{status === 401 ? NOT_MEMBER_HELP : error.message}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          {status !== 401 && status !== 404 && (
            <button className="btn" onClick={onRetry}>
              Retry
            </button>
          )}
          {status === 401 && tokenFor(id) && (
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
    </Shell>
  );
}

export function TripLoading() {
  return (
    <Shell>
      <Skeleton h={34} w="60%" />
      <Skeleton h={300} />
      <Skeleton h={80} />
      <Skeleton h={80} />
    </Shell>
  );
}
