// Doughnut chart of spending by category, with a text description for screen readers.
import { Doughnut } from 'react-chartjs-2';
import { useTrip } from '../../ui.jsx';
import { CATEGORY_META, formatMoney } from '../../../../shared/logic.js';
import './chartSetup.js';

export default function CategoryChart({ a, cats }) {
  const { trip } = useTrip();
  const money = (v) => formatMoney(v, trip.currency);
  const percent = (c) => Math.round((a.byCategory[c] / a.total) * 100);
  const description = cats
    .map((c) => `${CATEGORY_META[c].label} ${money(a.byCategory[c])} (${percent(c)}%)`)
    .join(', ');
  return (
    <div className="card">
      <div className="card-title">
        <h2>By category</h2>
      </div>
      <div className="chart-box">
        <Doughnut
          role="img"
          aria-label={`Spending by category: ${description}`}
          data={{
            labels: cats.map((c) => `${CATEGORY_META[c].icon} ${CATEGORY_META[c].label}`),
            datasets: [
              {
                data: cats.map((c) => a.byCategory[c] / 100),
                backgroundColor: cats.map((c) => CATEGORY_META[c].color),
                borderWidth: 2,
                borderColor: '#fff',
              },
            ],
          }}
          options={{
            maintainAspectRatio: false,
            cutout: '62%',
            plugins: {
              legend: { position: 'right', labels: { usePointStyle: true, boxWidth: 8 } },
              tooltip: {
                callbacks: {
                  label: (c) => ` ${money(Math.round(c.raw * 100))} (${Math.round(((c.raw * 100) / a.total) * 100)}%)`,
                },
              },
            },
          }}
        />
      </div>
    </div>
  );
}
