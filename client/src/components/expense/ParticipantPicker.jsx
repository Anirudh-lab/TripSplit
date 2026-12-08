// Who shares this expense. People not on the trip that day are marked "(not joined)" or "(left)",
// and a warning appears when the admin has included them anyway.
import { isActiveOn } from '../../../../shared/logic.js';

export default function ParticipantPicker({ members, participants, date, onToggle }) {
  const offTripIncluded = participants
    .map((id) => members.find((m) => m.id === id))
    .filter((m) => m && !isActiveOn(m, date));
  return (
    <>
      <div className="chips" role="group" aria-labelledby="split-among">
        {members.map((m) => {
          const active = isActiveOn(m, date);
          const on = participants.includes(m.id);
          return (
            <button
              type="button"
              key={m.id}
              className={`chip ${on ? 'on' : ''} ${active ? '' : 'off-trip'}`}
              aria-pressed={on}
              onClick={() => onToggle(m)}
              title={active ? '' : `${m.name} was not on the trip on this date`}
            >
              <span aria-hidden="true">{on ? '✓' : '＋'}</span> {m.name}
              {!active && (
                <span className="tiny">{m.leftAt && date > m.leftAt.slice(0, 10) ? ' (left)' : ' (not joined)'}</span>
              )}
            </button>
          );
        })}
      </div>
      {offTripIncluded.length > 0 && (
        <div className="banner warn small" style={{ marginTop: 8 }} role="status">
          ⚠️ {offTripIncluded.map((m) => m.name).join(', ')} {offTripIncluded.length > 1 ? "weren't" : "wasn't"} on the
          trip on this date — included explicitly by the admin.
        </div>
      )}
    </>
  );
}
