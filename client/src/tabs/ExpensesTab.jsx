// Expenses tab: totals, search and filters, and the day-grouped expense list.
import { useMemo, useState } from 'react';
import { useTrip, Empty, Money } from '../ui.jsx';
import { fmtDay, dayNumber } from '../api.js';
import { CATEGORIES, CATEGORY_META, computeShares } from '../../../shared/logic.js';
import ExpenseForm from '../components/ExpenseForm.jsx';
export default function ExpensesTab() {
  const { trip, me, closed, openAdd } = useTrip();
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const name = (id) => trip.members.find((m) => m.id === id)?.name || '—';
  const order = useMemo(() => trip.members.map((m) => m.id), [trip.members]);

  const list = useMemo(() => {
    let l = [...trip.expenses];
    if (filter === 'mine') l = l.filter((e) => e.paidBy === me.id || e.participants.includes(me.id));
    else if (filter === 'fixed') l = l.filter((e) => e.fixed);
    else if (CATEGORIES.includes(filter)) l = l.filter((e) => e.category === filter);
    if (q.trim()) l = l.filter((e) => e.title.toLowerCase().includes(q.toLowerCase()));
    return l.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [trip.expenses, filter, q, me.id]);
  const groups = useMemo(() => {
    const g = {};
    for (const e of list) (g[e.date] ||= []).push(e);
    return Object.entries(g);
  }, [list]);
  const total = trip.expenses.reduce((a, e) => a + e.amount, 0);
  const shareOf = useMemo(
    () => new Map(trip.expenses.map((e) => [e.id, computeShares(e, order)[me.id] || 0])),
    [trip.expenses, order, me.id],
  );
  const myShare = trip.expenses.reduce((a, e) => a + shareOf.get(e.id), 0);

  return (
    <div className="stack">
      <div className="stats">
        <div className="stat">
          <div className="k">Trip total</div>
          <div className="v">
            <Money v={total} />
          </div>
        </div>
        <div className="stat">
          <div className="k">Your share</div>
          <div className="v">
            <Money v={myShare} />
          </div>
        </div>
        <div className="stat">
          <div className="k">Expenses</div>
          <div className="v">{trip.expenses.length}</div>
        </div>
        <div className="stat">
          <div className="k">{trip.budget ? 'Budget used' : 'Per person'}</div>
          <div className="v">
            {trip.budget ? (
              `${Math.round((total / trip.budget) * 100)}%`
            ) : (
              <Money v={trip.members.length ? Math.round(total / trip.members.length) : 0} />
            )}
          </div>
          {trip.budget ? (
            <div className="progress" style={{ marginTop: 6 }}>
              <div
                style={{
                  width: `${Math.min(100, (total / trip.budget) * 100)}%`,
                  background: total > trip.budget ? 'var(--red)' : undefined,
                }}
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className="card">
        <div className="row wrap between" style={{ gap: 10 }}>
          <input
            className="input"
            type="search"
            style={{ maxWidth: 260 }}
            placeholder="🔍 Search expenses"
            aria-label="Search expenses"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {!closed && (
            <button className="btn primary" onClick={openAdd}>
              ＋ Add expense
            </button>
          )}
        </div>
        <div className="chips" style={{ marginTop: 12 }} role="group" aria-label="Filter expenses">
          {[
            ['all', 'All'],
            ['mine', 'Involving me'],
            ['fixed', '📌 Fixed costs'],
            ...CATEGORIES.map((c) => [c, `${CATEGORY_META[c].icon} ${CATEGORY_META[c].label}`]),
          ].map(([k, l]) => (
            <button
              key={k}
              className={`chip ${filter === k ? 'on' : ''}`}
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
            >
              {l}
            </button>
          ))}
        </div>

        {!trip.expenses.length ? (
          <Empty icon="🧾" title="No expenses yet">
            Add the first one — hotel bookings and tickets can be added up front as fixed costs.
            {!closed && (
              <div style={{ marginTop: 12 }}>
                <button className="btn primary" onClick={openAdd}>
                  ＋ Add expense
                </button>
              </div>
            )}
          </Empty>
        ) : !list.length ? (
          <Empty icon="🔍" title="Nothing matches">
            Try a different filter.
          </Empty>
        ) : (
          groups.map(([date, items]) => (
            <div key={date}>
              <h2 className="day-head">
                <span>
                  Day {dayNumber(trip, date)} · {fmtDay(date)}
                </span>
                <Money v={items.reduce((a, e) => a + e.amount, 0)} />
              </h2>
              <div className="list">
                {items.map((e) => {
                  const share = shareOf.get(e.id);
                  const meta = CATEGORY_META[e.category];
                  const iPaid = e.paidBy === me.id;
                  const lent = iPaid ? e.amount - share : 0;
                  return (
                    <button
                      type="button"
                      key={e.id}
                      className="item click"
                      onClick={() => setEdit(e)}
                      aria-haspopup="dialog"
                    >
                      <div className="cat-ico" style={{ background: meta.color + '1a' }} aria-hidden="true">
                        {meta.icon}
                      </div>
                      <div className="grow">
                        <div className="bold ellipsis">
                          {e.title}{' '}
                          {e.fixed && (
                            <span className="pill amber" title="Fixed / pre-booked cost">
                              📌 fixed
                            </span>
                          )}
                        </div>
                        <div className="muted small ellipsis">
                          {name(e.paidBy)} paid · split{' '}
                          {e.splitType === 'equal'
                            ? 'equally'
                            : e.splitType === 'exact'
                              ? 'by exact amounts'
                              : 'by shares'}{' '}
                          among {e.participants.length}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="bold">
                          <Money v={e.amount} />
                        </div>
                        <div className="tiny">
                          {iPaid ? (
                            lent ? (
                              <span className="pos">
                                you lent <Money v={lent} />
                              </span>
                            ) : (
                              <span className="muted">just you</span>
                            )
                          ) : share ? (
                            <span className="neg">
                              you owe <Money v={share} />
                            </span>
                          ) : (
                            <span className="muted">not involved</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
      {edit && <ExpenseForm expense={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
