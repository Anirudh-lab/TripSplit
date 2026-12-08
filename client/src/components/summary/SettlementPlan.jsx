// The minimal "who pays whom" plan, with share/export actions and the admin close/reopen button.
import { useState } from 'react';
import { useTrip, Money, Avatar, Empty, Button, useToast, copyText } from '../../ui.jsx';
import { downloadFile } from '../../api.js';
import { formatMoney } from '../../../../shared/logic.js';

export default function SettlementPlan({ a }) {
  const { trip, isAdmin, closed, run, token } = useTrip();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const money = (v) => formatMoney(v, trip.currency);
  const name = (id) => trip.members.find((m) => m.id === id)?.name || '—';

  const toggle = async () => {
    const confirmClose =
      'Close the trip? Expenses and the route become read-only and the final settlement is generated. You can reopen it later.';
    if (!closed && !confirm(confirmClose)) return;
    setBusy(true);
    const done = closed ? 'Trip reopened' : 'Trip closed — here is the final settlement 🎉';
    await run('POST', closed ? '/reopen' : '/close', null, done);
    setBusy(false);
  };

  /** Plain-text settlement for pasting into a group chat. */
  const shareText = () => {
    const lines = [`🧭 ${trip.name} — settlement`, `Total: ${money(a.total)} · ${trip.members.length} people`, ''];
    if (!a.settlement.length) lines.push('Everyone is settled up 🎉');
    for (const t of a.settlement) lines.push(`• ${name(t.from)} pays ${name(t.to)} ${money(t.amount)}`);
    const perPerson = trip.members.map((m) => `${m.name} ${money(a.balances[m.id].consumed)}`).join(', ');
    lines.push('', 'Per person: ' + perPerson);
    return lines.join('\n');
  };
  return (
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
  );
}
