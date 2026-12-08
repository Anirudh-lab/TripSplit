// The trip page: keeps the trip in sync and shows the header, the active tab and the add-expense button.
import { lazy, Suspense, useEffect, useState } from 'react';
import { tokenFor } from './api.js';
import { TripCtx, useToast, Skeleton } from './ui.jsx';
import { useTripSync } from './hooks/useTripSync.js';
import { TripHeader, BottomNav, TABS } from './components/TripHeader.jsx';
import { TripError, TripLoading } from './components/TripStatus.jsx';
import ExpensesTab from './tabs/ExpensesTab.jsx';
import ExpenseForm from './components/ExpenseForm.jsx';

// The map (Leaflet) and the charts (Chart.js) are the heaviest parts, so they load only when their tab is opened.
const PlanTab = lazy(() => import('./tabs/PlanTab.jsx'));
const BalancesTab = lazy(() => import('./tabs/BalancesTab.jsx'));
const SummaryTab = lazy(() => import('./tabs/SummaryTab.jsx'));
const PeopleTab = lazy(() => import('./tabs/PeopleTab.jsx'));
const TAB_VIEWS = {
  plan: PlanTab,
  expenses: ExpensesTab,
  balances: BalancesTab,
  summary: SummaryTab,
  people: PeopleTab,
};

const TabFallback = () => (
  <div className="stack">
    <Skeleton h={220} />
    <Skeleton h={80} />
    <Skeleton h={80} />
  </div>
);

function SkipLink() {
  const focusMain = (e) => {
    e.preventDefault();
    document.getElementById('main')?.focus();
  };
  return (
    <a className="skip-link" href="#main" onClick={focusMain}>
      Skip to content
    </a>
  );
}

export default function TripPage({ id, query }) {
  const toast = useToast();
  // A personal device link (?k=…) adopts that identity; it is saved after the first successful load.
  const [token] = useState(() => query.get('k') || tokenFor(id));
  const { trip, error, live, load, run } = useTripSync({ id, token, fromDeviceLink: !!query.get('k'), toast });
  const tabKey = 'tripsplit.tab.' + id;
  const [tab, setTab] = useState(() => query.get('tab') || sessionStorage.getItem(tabKey) || 'plan');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    sessionStorage.setItem(tabKey, tab);
    window.scrollTo(0, 0);
  }, [tab, tabKey]);

  if (error) return <TripError id={id} error={error} onRetry={load} />;
  if (!trip) return <TripLoading />;

  const me = trip.members.find((m) => m.id === trip.me.id);
  const isAdmin = trip.me.role === 'admin';
  const closed = trip.status === 'closed';
  const ctx = { trip, me, isAdmin, closed, run, token, reload: load, setTab, openAdd: () => setAdding(true) };
  const TabView = TAB_VIEWS[tab] || PlanTab;

  return (
    <TripCtx.Provider value={ctx}>
      <SkipLink />
      <TripHeader trip={trip} me={me} isAdmin={isAdmin} closed={closed} live={live} tab={tab} setTab={setTab} />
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
          <TabView />
        </Suspense>
      </main>
      {!closed && (
        <button className="fab" onClick={() => setAdding(true)} aria-label="Add expense" title="Add expense">
          ＋
        </button>
      )}
      <BottomNav tab={tab} setTab={setTab} />
      {adding && <ExpenseForm onClose={() => setAdding(false)} />}
    </TripCtx.Provider>
  );
}
