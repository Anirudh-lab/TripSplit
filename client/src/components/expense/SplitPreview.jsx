// Live preview of each person's share, with inputs for exact amounts or share weights.
import { Money, Avatar } from '../../ui.jsx';
import { formatMoney } from '../../../../shared/logic.js';

export default function SplitPreview({ trip, f, set, amount, preview, exactSum }) {
  return (
    <div className="card flat" style={{ background: 'var(--surface-2)', border: 'none', padding: 12 }}>
      {f.participants.map((id) => {
        const m = trip.members.find((x) => x.id === id);
        return (
          <div key={id} className="row between" style={{ padding: '4px 0' }}>
            <span className="row">
              <Avatar member={m} size="sm" /> <span className="small bold">{m.name}</span>
              {id === f.paidBy && <span className="pill green">paid</span>}
            </span>
            {f.splitType === 'exact' ? (
              <input
                className="input num"
                style={{ width: 120, minHeight: 36, padding: '6px 10px', textAlign: 'right' }}
                inputMode="decimal"
                placeholder="0"
                value={f.exact[id] || ''}
                onChange={(e) => set({ exact: { ...f.exact, [id]: e.target.value } })}
                aria-label={`Exact amount for ${m.name}`}
              />
            ) : f.splitType === 'shares' ? (
              <span className="row">
                <input
                  className="input num"
                  style={{ width: 64, minHeight: 36, padding: '6px 8px', textAlign: 'center' }}
                  inputMode="decimal"
                  value={f.shares[id] ?? 1}
                  onChange={(e) => set({ shares: { ...f.shares, [id]: e.target.value } })}
                  aria-label={`Shares for ${m.name}`}
                />
                <span className="small num" style={{ width: 90, textAlign: 'right' }}>
                  <Money v={preview[id] || 0} />
                </span>
              </span>
            ) : (
              <span className="small bold">
                <Money v={preview[id] || 0} />
              </span>
            )}
          </div>
        );
      })}
      {f.splitType === 'exact' && (
        <div
          className={`small bold ${exactSum === amount ? 'pos' : 'neg'}`}
          style={{ textAlign: 'right', marginTop: 6 }}
          aria-live="polite"
        >
          {exactSum === amount ? '✓ Adds up' : `${formatMoney(amount - exactSum, trip.currency)} left to assign`}
        </div>
      )}
      {f.splitType === 'equal' && amount % f.participants.length !== 0 && (
        <div className="hint" style={{ marginTop: 6 }}>
          Doesn't divide evenly — the extra paise go to the first {amount % f.participants.length} person(s) so the
          total matches exactly.
        </div>
      )}
    </div>
  );
}
