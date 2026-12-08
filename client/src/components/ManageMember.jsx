// Dialog to rename a member, change their join date or role, mark them as left, or remove them.
import { useState } from 'react';
import { useTrip, Modal, Button } from '../ui.jsx';
import { fmtDay, today } from '../api.js';

export default function ManageMember({ m, onClose, onLink }) {
  const { trip, me, isAdmin, run } = useTrip();
  const [name, setName] = useState(m.name);
  const [joined, setJoined] = useState(m.joinedAt?.slice(0, 10) || trip.startDate);
  const t = today();
  const [left, setLeft] = useState(
    m.leftAt?.slice(0, 10) || (t > trip.endDate ? trip.endDate : t < trip.startDate ? trip.startDate : t),
  );
  const [busy, setBusy] = useState('');
  const act = async (key, ...args) => {
    setBusy(key);
    const r = await run(...args);
    setBusy('');
    return r;
  };
  const saveDetails = async () => {
    const body = { name };
    if (isAdmin && joined !== m.joinedAt?.slice(0, 10)) body.joinedAt = joined;
    if (await act('save', 'PATCH', `/members/${m.id}`, body, 'Saved')) onClose();
  };
  const leave = async () => {
    const r = await act('leave', 'POST', `/members/${m.id}/leave`, { leftAt: left });
    if (r) {
      alert(
        `${m.name} is marked as left from ${fmtDay(left)}.` +
          (r.adjusted?.length ? `\nRemoved from ${r.adjusted.length} later expense(s): ${r.adjusted.join(', ')}` : '') +
          (r.needsReview?.length ? `\nPlease review manually: ${r.needsReview.join(', ')}` : ''),
      );
      onClose();
    }
  };
  return (
    <Modal title={m.id === me.id ? 'Your profile' : `Manage ${m.name}`} onClose={onClose}>
      <label className="field">
        Name
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {isAdmin && (
        <label className="field">
          Joined on
          <input className="input" type="date" value={joined} onChange={(e) => setJoined(e.target.value)} />
          <span className="hint">Only expenses on or after this date include them by default.</span>
        </label>
      )}
      <Button className="btn primary" busy={busy === 'save'} onClick={saveDetails}>
        Save
      </Button>
      <hr style={{ border: 'none', borderTop: '1px solid var(--border)', width: '100%' }} />
      {m.leftAt ? (
        <div className="row between wrap">
          <span className="small">
            Left on <b>{fmtDay(m.leftAt)}</b>
          </span>
          <Button
            className="btn sm success"
            busy={busy === 'rejoin'}
            onClick={() => act('rejoin', 'POST', `/members/${m.id}/rejoin`, null, `${m.name} is active again`)}
          >
            Mark active again
          </Button>
        </div>
      ) : (
        <div className="col">
          <label className="field">
            {m.id === me.id ? 'Leaving early? Last day on the trip' : 'Mark as left — last day on the trip'}
            <input className="input" type="date" value={left} onChange={(e) => setLeft(e.target.value)} />
          </label>
          <span className="hint">
            They won't be charged for expenses dated after this day. Equal/share splits already entered for later days
            are adjusted automatically.
          </span>
          <Button className="btn danger" busy={busy === 'leave'} onClick={leave}>
            Mark {m.id === me.id ? 'me' : m.name} as left
          </Button>
        </div>
      )}
      {isAdmin && m.id !== me.id && (
        <>
          <hr style={{ border: 'none', borderTop: '1px solid var(--border)', width: '100%' }} />
          <div className="row wrap" style={{ gap: 8 }}>
            <Button
              className="btn sm ghost"
              busy={busy === 'role'}
              onClick={() =>
                act(
                  'role',
                  'PATCH',
                  `/members/${m.id}`,
                  { role: m.role === 'admin' ? 'member' : 'admin' },
                  'Role updated',
                )
              }
            >
              {m.role === 'admin' ? 'Remove admin' : 'Make admin'}
            </Button>
            <button className="btn sm ghost" onClick={() => onLink(m)}>
              🔗 Copy their device link
            </button>
            <Button
              className="btn sm danger"
              busy={busy === 'del'}
              onClick={async () => {
                if (
                  confirm(`Remove ${m.name} entirely?`) &&
                  (await act('del', 'DELETE', `/members/${m.id}`, null, `${m.name} removed`))
                )
                  onClose();
              }}
            >
              Remove
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
