// Headline numbers: total, average per person, biggest expense and priciest day.
import { useTrip, Money } from '../../ui.jsx';
import { fmtDay, dayNumber } from '../../api.js';

export default function SummaryStats({ a }) {
  const { trip } = useTrip();
  const n = trip.members.length;
  const top = [...trip.expenses].sort((x, y) => y.amount - x.amount)[0];
  const busiest = [...a.byDay].sort((x, y) => y.amount - x.amount)[0];
  return (
    <div className="stats">
      <div className="stat">
        <div className="k">Total trip cost</div>
        <div className="v">
          <Money v={a.total} />
        </div>
      </div>
      <div className="stat">
        <div className="k">Average / person</div>
        <div className="v">
          <Money v={Math.round(a.total / Math.max(1, n))} />
        </div>
      </div>
      <div className="stat">
        <div className="k">Biggest expense</div>
        <div className="v" style={{ fontSize: '1rem' }}>
          {top ? (
            <>
              {top.title}
              <div className="muted small">
                <Money v={top.amount} />
              </div>
            </>
          ) : (
            '—'
          )}
        </div>
      </div>
      <div className="stat">
        <div className="k">Priciest day</div>
        <div className="v" style={{ fontSize: '1rem' }}>
          {busiest?.amount ? (
            <>
              Day {dayNumber(trip, busiest.day)}
              <div className="muted small">
                <Money v={busiest.amount} /> · {fmtDay(busiest.day)}
              </div>
            </>
          ) : (
            '—'
          )}
        </div>
      </div>
    </div>
  );
}
