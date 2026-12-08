// What each person paid versus their share of the expenses, as a chart and a table with net balances.
import { Bar } from 'react-chartjs-2';
import { useTrip, Money, Avatar } from '../../ui.jsx';
import { dayNumber } from '../../api.js';
import { formatMoney } from '../../../../shared/logic.js';
import './chartSetup.js';

export default function PaidVsConsumed({ a }) {
  const { trip } = useTrip();
  const money = (v) => formatMoney(v, trip.currency);
  const describe = (m) =>
    `${m.name} paid ${money(a.balances[m.id].paid)}, consumed ${money(a.balances[m.id].consumed)}`;
  const description = trip.members.map(describe).join('; ');
  return (
    <div className="card">
      <div className="card-title">
        <h2>Paid vs. consumed</h2>
      </div>
      <div className="chart-box">
        <Bar
          role="img"
          aria-label={`Paid versus consumed: ${description}`}
          data={{
            labels: trip.members.map((m) => m.name),
            datasets: [
              {
                label: 'Paid',
                data: trip.members.map((m) => a.balances[m.id].paid / 100),
                backgroundColor: '#10b981',
                borderRadius: 6,
                maxBarThickness: 32,
              },
              {
                label: 'Consumed (share)',
                data: trip.members.map((m) => a.balances[m.id].consumed / 100),
                backgroundColor: '#f97316',
                borderRadius: 6,
                maxBarThickness: 32,
              },
            ],
          }}
          options={{
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8 } },
              tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${money(Math.round(c.raw * 100))}` } },
            },
            scales: { y: { beginAtZero: true, grid: { color: '#eef0f6' } }, x: { grid: { display: false } } },
          }}
        />
      </div>
      <div
        className="table-wrap"
        style={{ marginTop: 16 }}
        tabIndex={0}
        role="region"
        aria-label="Paid versus consumed table"
      >
        <table className="tbl">
          <thead>
            <tr>
              <th>Person</th>
              <th className="r">Paid</th>
              <th className="r">Consumed</th>
              <th className="r hide-sm">Settled</th>
              <th className="r">Net</th>
            </tr>
          </thead>
          <tbody>
            {trip.members.map((m) => {
              const b = a.balances[m.id];
              return (
                <tr key={m.id}>
                  <td>
                    <span className="row">
                      <Avatar member={m} size="sm" /> <b>{m.name}</b>
                      {m.leftAt && <span className="pill">left</span>}
                      {m.joinedAt?.slice(0, 10) > trip.startDate && (
                        <span className="pill orange">joined Day {dayNumber(trip, m.joinedAt)}</span>
                      )}
                    </span>
                  </td>
                  <td className="r">
                    <Money v={b.paid} />
                  </td>
                  <td className="r">
                    <Money v={b.consumed} />
                  </td>
                  <td className="r hide-sm">
                    <Money v={b.sent - b.received} />
                  </td>
                  <td className="r bold">
                    <Money v={b.net} signed />
                  </td>
                </tr>
              );
            })}
            <tr>
              <td className="bold">Total</td>
              <td className="r bold">
                <Money v={a.total} />
              </td>
              <td className="r bold">
                <Money v={a.total} />
              </td>
              <td className="hide-sm" />
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
