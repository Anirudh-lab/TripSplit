// Summary tab: the end-of-trip analysis (live preview while the trip is open, final once the admin closes it).
import { useMemo } from 'react';
import { useTrip, Empty } from '../ui.jsx';
import { analyze, CATEGORIES } from '../../../shared/logic.js';
import SummaryStats from '../components/summary/SummaryStats.jsx';
import SettlementPlan from '../components/summary/SettlementPlan.jsx';
import CategoryChart from '../components/summary/CategoryChart.jsx';
import DailyChart from '../components/summary/DailyChart.jsx';
import PaidVsConsumed from '../components/summary/PaidVsConsumed.jsx';
import CategoryByPerson from '../components/summary/CategoryByPerson.jsx';

export default function SummaryTab() {
  const { trip, closed } = useTrip();
  const a = useMemo(() => analyze(trip), [trip]);
  const cats = CATEGORIES.filter((c) => a.byCategory[c] > 0);

  if (!trip.expenses.length) {
    return (
      <div className="card">
        <Empty icon="📊" title="No spending to analyse yet">
          Add expenses and the analysis — charts, per-person spend and the settlement plan — appears here.
        </Empty>
      </div>
    );
  }

  return (
    <div className="stack">
      {closed ? (
        <div className="banner done">
          ✅ Trip closed {trip.closedAt ? `on ${new Date(trip.closedAt).toLocaleDateString('en-IN')}` : ''}. This is the
          final analysis and settlement.
        </div>
      ) : (
        <div className="banner info" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <span>📈 Live preview — it becomes final when the admin closes the trip.</span>
        </div>
      )}

      <SummaryStats a={a} />
      <SettlementPlan a={a} />
      <div className="two-col">
        <CategoryChart a={a} cats={cats} />
        <DailyChart a={a} />
      </div>
      <PaidVsConsumed a={a} />
      <CategoryByPerson a={a} cats={cats} />
    </div>
  );
}
