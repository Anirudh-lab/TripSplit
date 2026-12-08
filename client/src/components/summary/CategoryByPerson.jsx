// Table of each person's share of spending, split by category.
import { useTrip, Money } from '../../ui.jsx';
import { CATEGORY_META } from '../../../../shared/logic.js';

export default function CategoryByPerson({ a, cats }) {
  const { trip } = useTrip();
  return (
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
  );
}
