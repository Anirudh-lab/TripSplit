import { useMemo, useState } from 'react';
import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';
import { useTrip, Money, Avatar, Empty, Button, useToast, copyText } from '../ui.jsx';
import { fmtDay, dayNumber, downloadFile } from '../api.js';
import { analyze, CATEGORIES, CATEGORY_META, formatMoney } from '../../../shared/logic.js';

ChartJS.register(
  ArcElement,
  BarElement,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
);
ChartJS.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";
ChartJS.defaults.color = '#646b85';

export default function SummaryTab() {
  const { trip, isAdmin, closed, run, token } = useTrip();
  const toast = useToast();
  const a = useMemo(() => analyze(trip), [trip]);
  const [busy, setBusy] = useState(false);
  const name = (id) => trip.members.find((m) => m.id === id)?.name || '—';
  const money = (v) => formatMoney(v, trip.currency);
  const n = trip.members.length;
  const cats = CATEGORIES.filter((c) => a.byCategory[c] > 0);
  const top = [...trip.expenses].sort((x, y) => y.amount - x.amount)[0];
  const busiest = [...a.byDay].sort((x, y) => y.amount - x.amount)[0];

  const toggle = async () => {
    if (
      !closed &&
      !confirm(
        'Close the trip? Expenses and the route become read-only and the final settlement is generated. You can reopen it later.',
      )
    )
      return;
    setBusy(true);
    await run(
      'POST',
      closed ? '/reopen' : '/close',
      null,
      closed ? 'Trip reopened' : 'Trip closed — here is the final settlement 🎉',
    );
    setBusy(false);
  };
  const shareText = () => {
    const lines = [`🧭 ${trip.name} — settlement`, `Total: ${money(a.total)} · ${n} people`, ''];
    if (!a.settlement.length) lines.push('Everyone is settled up 🎉');
    for (const t of a.settlement) lines.push(`• ${name(t.from)} pays ${name(t.to)} ${money(t.amount)}`);
    lines.push(
      '',
      'Per person: ' + trip.members.map((m) => `${m.name} ${money(a.balances[m.id].consumed)}`).join(', '),
    );
    return lines.join('\n');
  };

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

      <div className="card">
        <div className="card-title">
          <h2>Settlement plan</h2>
          <span className="pill green">
            {a.settlement.length} payment{a.settlement.length !== 1 ? 's' : ''}
            {a.naiveTransfers > a.settlement.length ? ` instead of ${a.naiveTransfers}` : ''}
          </span>
        </div>
        {!a.settlement.length ? (
          <Empty icon="🎉" title="Everyone is settled up">
            No payments needed.
          </Empty>
        ) : (
          <div className="col" style={{ gap: 8 }}>
            {a.settlement.map((t, i) => {
              const from = trip.members.find((m) => m.id === t.from),
                to = trip.members.find((m) => m.id === t.to);
              return (
                <div key={i} className="settle">
                  <Avatar member={from} />
                  <div className="grow">
                    <b>{from?.name}</b> <span className="arrow">→</span> <b>{to?.name}</b>
                  </div>
                  <span className="bold" style={{ fontSize: '1.1rem' }}>
                    <Money v={t.amount} />
                  </span>
                  <Avatar member={to} />
                </div>
              );
            })}
          </div>
        )}
        <div className="row wrap" style={{ gap: 8, marginTop: 14 }}>
          <button
            className="btn sm ghost"
            onClick={() => copyText(shareText(), toast, 'Settlement copied — paste it in your group chat')}
          >
            📋 Copy summary
          </button>
          <a
            className="btn sm ghost"
            target="_blank"
            rel="noreferrer"
            href={`https://wa.me/?text=${encodeURIComponent(shareText())}`}
          >
            💬 Share on WhatsApp
          </a>
          <button
            className="btn sm ghost"
            onClick={() =>
              downloadFile(`/trips/${trip.id}/export.csv`, token, `${trip.name.replace(/[^\w-]+/g, '_')}.csv`).catch(
                (e) => toast(e.message, 'error'),
              )
            }
          >
            ⬇️ Export CSV
          </button>
          <button className="btn sm ghost" onClick={() => window.print()}>
            🖨️ Print / PDF
          </button>
          {isAdmin && (
            <Button className={`btn sm ${closed ? 'ghost' : 'accent'}`} busy={busy} onClick={toggle}>
              {closed ? '↩️ Reopen trip' : '🏁 Close trip & finalise'}
            </Button>
          )}
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card-title">
            <h2>By category</h2>
          </div>
          <div className="chart-box">
            <Doughnut
              role="img"
              aria-label={`Spending by category: ${cats.map((c) => `${CATEGORY_META[c].label} ${money(a.byCategory[c])} (${Math.round((a.byCategory[c] / a.total) * 100)}%)`).join(', ')}`}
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
                      label: (c) =>
                        ` ${money(Math.round(c.raw * 100))} (${Math.round(((c.raw * 100) / a.total) * 100)}%)`,
                    },
                  },
                },
              }}
            />
          </div>
        </div>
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
      </div>

      <div className="card">
        <div className="card-title">
          <h2>Paid vs. consumed</h2>
        </div>
        <div className="chart-box">
          <Bar
            role="img"
            aria-label={`Paid versus consumed: ${trip.members.map((m) => `${m.name} paid ${money(a.balances[m.id].paid)}, consumed ${money(a.balances[m.id].consumed)}`).join('; ')}`}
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

      <div className="card">
        <div className="card-title">
          <h2>Per-person spend by category</h2>
        </div>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Per-person spend by category table">
          <table className="tbl">
            <thead>
              <tr>
                <th>Person</th>
                {cats.map((c) => (
                  <th key={c} className="r">
                    {CATEGORY_META[c].icon} <span className="hide-sm">{CATEGORY_META[c].label}</span>
                  </th>
                ))}
                <th className="r">Total</th>
              </tr>
            </thead>
            <tbody>
              {trip.members.map((m) => (
                <tr key={m.id}>
                  <td className="bold">{m.name}</td>
                  {cats.map((c) => (
                    <td key={c} className="r">
                      <Money v={a.byPersonCategory[m.id][c]} />
                    </td>
                  ))}
                  <td className="r bold">
                    <Money v={a.balances[m.id].consumed} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
