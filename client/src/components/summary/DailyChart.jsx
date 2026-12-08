// Bar chart of spending per trip day, with a text description for screen readers.
import { Bar } from 'react-chartjs-2';
import { useTrip } from '../../ui.jsx';
import { fmtDay, dayNumber } from '../../api.js';
import { formatMoney } from '../../../../shared/logic.js';
import './chartSetup.js';

export default function DailyChart({ a }) {
  const { trip } = useTrip();
  const money = (v) => formatMoney(v, trip.currency);
  return (
    <div className="card">
      <div className="card-title">
        <h2>Day-wise spending</h2>
      </div>
      <div className="chart-box">
        <Bar
          role="img"
          aria-label={`Spending per day: ${a.byDay.map((d) => `Day ${dayNumber(trip, d.day)} ${money(d.amount)}`).join(', ')}`}
          data={{
            labels: a.byDay.map((d) => `Day ${dayNumber(trip, d.day)}`),
            datasets: [
              {
                label: 'Spent',
                data: a.byDay.map((d) => d.amount / 100),
                backgroundColor: '#6366f1',
                borderRadius: 6,
                maxBarThickness: 36,
              },
            ],
          }}
          options={{
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  title: (c) => `${c[0].label} · ${fmtDay(a.byDay[c[0].dataIndex].day)}`,
                  label: (c) => ' ' + money(Math.round(c.raw * 100)),
                },
              },
            },
            scales: { y: { beginAtZero: true, grid: { color: '#eef0f6' } }, x: { grid: { display: false } } },
          }}
        />
      </div>
    </div>
  );
}
