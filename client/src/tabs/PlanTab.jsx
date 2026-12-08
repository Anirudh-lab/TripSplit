// Route tab: map, totals, and the stop timeline with a travel-mode picker on every leg.
import { Fragment, useMemo, useState } from 'react';
import { useTrip, Money } from '../ui.jsx';
import { fmtDT } from '../api.js';
import { MODES, MODE_META, routeLegs, stayDuration } from '../../../shared/logic.js';
import RouteMap from '../components/RouteMap.jsx';
import StopForm from '../components/StopForm.jsx';
import StopInsights from '../components/StopInsights.jsx';
import { MODE_COLOR } from '../components/routeColors.js';
export default function PlanTab() {
  const { trip, closed, run } = useTrip();
  const [edit, setEdit] = useState(null); // {stop} or {index} for new
  const [info, setInfo] = useState(null);
  const legs = useMemo(() => routeLegs(trip), [trip]);
  const totalKm = legs.reduce((a, l) => a + (l.estimate?.km || 0), 0);
  const totalH = legs.reduce((a, l) => a + (l.estimate?.hours || 0), 0);
  const spendByStop = useMemo(() => {
    const m = {};
    for (const e of trip.expenses) if (e.stopId) m[e.stopId] = (m[e.stopId] || 0) + e.amount;
    return m;
  }, [trip.expenses]);

  const move = (s, i, dir) => run('POST', `/stops/${s.id}/move`, { toIndex: i + dir });
  const del = (s) =>
    confirm(`Remove ${s.name} from the route?`) && run('DELETE', `/stops/${s.id}`, null, `${s.name} removed`);
  const setMode = (leg, mode) =>
    run(
      'PUT',
      `/legs/${leg.from.id}/${leg.to.id}`,
      { mode },
      `${leg.from.name} → ${leg.to.name}: ${MODE_META[mode].label}`,
    );

  return (
    <div className="two-col">
      <div className="stack" style={{ marginTop: 0 }}>
        <RouteMap stops={trip.stops} legs={legs} />
        <div className="stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div className="stat">
            <div className="k">Stops</div>
            <div className="v">{trip.stops.length}</div>
          </div>
          <div className="stat">
            <div className="k">Distance*</div>
            <div className="v">{totalKm ? `${totalKm.toLocaleString()} km` : '—'}</div>
          </div>
          <div className="stat">
            <div className="k">Travel time*</div>
            <div className="v">{totalH ? `${Math.round(totalH)} h` : '—'}</div>
          </div>
        </div>
        <div className="hint">*Estimated from straight-line distance and typical speeds for each travel mode.</div>
      </div>

      <div className="card">
        <div className="card-title">
          <h2>Route</h2>
          {!closed && (
            <button
              className="btn sm primary"
              onClick={() => setEdit({ index: trip.stops.length, afterId: trip.stops[trip.stops.length - 1]?.id })}
            >
              ＋ Add stop
            </button>
          )}
        </div>
        <div className="timeline">
          {trip.stops.map((s, i) => {
            const leg = legs[i];
            const last = i === trip.stops.length - 1;
            const dur = stayDuration(s);
            return (
              <Fragment key={s.id}>
                <div className="stop">
                  <div className={`stop-dot ${i === 0 || last ? 'end' : ''}`} aria-hidden="true">
                    {i === 0 ? 'A' : last ? 'B' : i}
                  </div>
                  <div className="stop-card">
                    <div className="row between">
                      <div className="grow">
                        <div className="row" style={{ gap: 6 }}>
                          <h3 className="ellipsis">{s.name}</h3>
                          {i === 0 && <span className="pill">Origin</span>}
                          {last && <span className="pill orange">Destination</span>}
                        </div>
                        <div className="muted small">
                          {s.arrival && <>Arrive {fmtDT(s.arrival)}</>}
                          {s.arrival && s.departure && ' · '}
                          {s.departure && <>Leave {fmtDT(s.departure)}</>}
                          {!s.arrival && !s.departure && 'No times planned yet'}
                        </div>
                        <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
                          {dur && <span className="pill blue">🕒 Stay {dur}</span>}
                          {spendByStop[s.id] ? (
                            <span className="pill">
                              💸 <Money v={spendByStop[s.id]} />
                            </span>
                          ) : null}
                          {s.lat == null && (
                            <span className="pill amber" title="Couldn't locate this place on the map">
                              📍 not on map
                            </span>
                          )}
                        </div>
                        {s.notes && (
                          <div className="small" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>
                            📝 {s.notes}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="row wrap" style={{ gap: 4, marginTop: 8 }}>
                      <button className="btn sm ghost" onClick={() => setInfo(s)} aria-label={`Explore ${s.name}`}>
                        ✨ Explore
                      </button>
                      {!closed && (
                        <>
                          <button
                            className="btn sm ghost"
                            onClick={() => setEdit({ stop: s })}
                            aria-label={`Edit ${s.name}`}
                          >
                            Edit
                          </button>
                          <button
                            className="btn sm ghost"
                            disabled={i === 0}
                            onClick={() => move(s, i, -1)}
                            aria-label={`Move ${s.name} up`}
                          >
                            ↑
                          </button>
                          <button
                            className="btn sm ghost"
                            disabled={last}
                            onClick={() => move(s, i, 1)}
                            aria-label={`Move ${s.name} down`}
                          >
                            ↓
                          </button>
                          <button
                            className="btn sm ghost"
                            disabled={trip.stops.length <= 2}
                            onClick={() => del(s)}
                            aria-label={`Remove ${s.name}`}
                            style={{ color: 'var(--red)' }}
                          >
                            ✕
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                {leg && (
                  <div className="leg">
                    <div className="leg-line" aria-hidden="true">
                      <div
                        style={{
                          background: `repeating-linear-gradient(to bottom, ${MODE_COLOR[leg.mode]} 0 6px, transparent 6px 11px)`,
                        }}
                      />
                    </div>
                    <div className="leg-body">
                      <select
                        className="mode-select"
                        value={leg.mode}
                        disabled={closed}
                        onChange={(e) => setMode(leg, e.target.value)}
                        aria-label={`Travel mode from ${leg.from.name} to ${leg.to.name}`}
                        style={{ color: MODE_COLOR[leg.mode], borderColor: MODE_COLOR[leg.mode] + '55' }}
                      >
                        {MODES.map((m) => (
                          <option key={m} value={m}>
                            {MODE_META[m].icon} {MODE_META[m].label}
                          </option>
                        ))}
                      </select>
                      {leg.estimate && (
                        <span className="muted small">
                          ~{leg.estimate.km} km · {leg.estimate.hours} h
                        </span>
                      )}
                      {leg.notes && <span className="muted small">· {leg.notes}</span>}
                      {!closed && (
                        <button
                          className="add-between"
                          onClick={() => setEdit({ index: i + 1, afterId: leg.from.id, between: [leg.from, leg.to] })}
                        >
                          <span aria-hidden="true">＋</span> stop here
                          <span className="sr-only">
                            {' '}
                            between {leg.from.name} and {leg.to.name}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      </div>
      {edit && <StopForm {...edit} onClose={() => setEdit(null)} />}
      {info && <StopInsights stop={info} onClose={() => setInfo(null)} />}
    </div>
  );
}
