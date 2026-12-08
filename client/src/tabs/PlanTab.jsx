import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useTrip, Modal, Button, Empty, Spinner, Money } from '../ui.jsx';
import { api, fmtDT } from '../api.js';
import { MODES, MODE_META, routeLegs, stayDuration } from '../../../shared/logic.js';

const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Darker shades so mode labels keep at least 4.5:1 contrast on white (WCAG AA).
const MODE_COLOR = { car: '#4338ca', bus: '#0369a1', train: '#047857', flight: '#be185d', bike: '#c2410c', walk: '#475569' };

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
  const del = (s) => confirm(`Remove ${s.name} from the route?`) && run('DELETE', `/stops/${s.id}`, null, `${s.name} removed`);
  const setMode = (leg, mode) => run('PUT', `/legs/${leg.from.id}/${leg.to.id}`, { mode }, `${leg.from.name} → ${leg.to.name}: ${MODE_META[mode].label}`);

  return (
    <div className="two-col">
      <div className="stack" style={{ marginTop: 0 }}>
        <RouteMap stops={trip.stops} legs={legs} />
        <div className="stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div className="stat"><div className="k">Stops</div><div className="v">{trip.stops.length}</div></div>
          <div className="stat"><div className="k">Distance*</div><div className="v">{totalKm ? `${totalKm.toLocaleString()} km` : '—'}</div></div>
          <div className="stat"><div className="k">Travel time*</div><div className="v">{totalH ? `${Math.round(totalH)} h` : '—'}</div></div>
        </div>
        <div className="hint">*Estimated from straight-line distance and typical speeds for each travel mode.</div>
      </div>

      <div className="card">
        <div className="card-title">
          <h2>Route</h2>
          {!closed && <button className="btn sm primary" onClick={() => setEdit({ index: trip.stops.length, afterId: trip.stops[trip.stops.length - 1]?.id })}>＋ Add stop</button>}
        </div>
        <div className="timeline">
          {trip.stops.map((s, i) => {
            const leg = legs[i];
            const last = i === trip.stops.length - 1;
            const dur = stayDuration(s);
            return (
              <Fragment key={s.id}>
                <div className="stop">
                  <div className={`stop-dot ${i === 0 || last ? 'end' : ''}`} aria-hidden="true">{i === 0 ? 'A' : last ? 'B' : i}</div>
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
                          {spendByStop[s.id] ? <span className="pill">💸 <Money v={spendByStop[s.id]} /></span> : null}
                          {s.lat == null && <span className="pill amber" title="Couldn't locate this place on the map">📍 not on map</span>}
                        </div>
                        {s.notes && <div className="small" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>📝 {s.notes}</div>}
                      </div>
                    </div>
                    <div className="row wrap" style={{ gap: 4, marginTop: 8 }}>
                      <button className="btn sm ghost" onClick={() => setInfo(s)} aria-label={`Explore ${s.name}`}>✨ Explore</button>
                      {!closed && <>
                        <button className="btn sm ghost" onClick={() => setEdit({ stop: s })} aria-label={`Edit ${s.name}`}>Edit</button>
                        <button className="btn sm ghost" disabled={i === 0} onClick={() => move(s, i, -1)} aria-label={`Move ${s.name} up`}>↑</button>
                        <button className="btn sm ghost" disabled={last} onClick={() => move(s, i, 1)} aria-label={`Move ${s.name} down`}>↓</button>
                        <button className="btn sm ghost" disabled={trip.stops.length <= 2} onClick={() => del(s)} aria-label={`Remove ${s.name}`} style={{ color: 'var(--red)' }}>✕</button>
                      </>}
                    </div>
                  </div>
                </div>
                {leg && (
                  <div className="leg">
                    <div className="leg-line" aria-hidden="true"><div style={{ background: `repeating-linear-gradient(to bottom, ${MODE_COLOR[leg.mode]} 0 6px, transparent 6px 11px)` }} /></div>
                    <div className="leg-body">
                      <select className="mode-select" value={leg.mode} disabled={closed} onChange={(e) => setMode(leg, e.target.value)} aria-label={`Travel mode from ${leg.from.name} to ${leg.to.name}`}
                        style={{ color: MODE_COLOR[leg.mode], borderColor: MODE_COLOR[leg.mode] + '55' }}>
                        {MODES.map((m) => <option key={m} value={m}>{MODE_META[m].icon} {MODE_META[m].label}</option>)}
                      </select>
                      {leg.estimate && <span className="muted small">~{leg.estimate.km} km · {leg.estimate.hours} h</span>}
                      {leg.notes && <span className="muted small">· {leg.notes}</span>}
                      {!closed && <button className="add-between" onClick={() => setEdit({ index: i + 1, afterId: leg.from.id, between: [leg.from, leg.to] })}><span aria-hidden="true">＋</span> stop here<span className="sr-only"> between {leg.from.name} and {leg.to.name}</span></button>}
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

function RouteMap({ stops, legs }) {
  const el = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  useEffect(() => {
    map.current = L.map(el.current, { scrollWheelZoom: false, zoomControl: true }).setView([22.5, 79], 4);
    // OpenStreetMap's tile policy requires a Referer; the app's default is no-referrer, so allow just the origin for tiles.
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap', referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => map.current.remove();
  }, []);
  useEffect(() => {
    const g = layer.current;
    g.clearLayers();
    const pts = [];
    stops.forEach((s, i) => {
      if (s.lat == null) return;
      const last = i === stops.length - 1;
      const icon = L.divIcon({ className: '', html: `<div class="map-pin ${i === 0 || last ? 'end' : ''}">${i === 0 ? 'A' : last ? 'B' : i}</div>`, iconSize: [28, 28], iconAnchor: [14, 14] });
      L.marker([s.lat, s.lng], { icon, title: s.name }).bindPopup(`<b>${escapeHtml(s.name)}</b>`).addTo(g);
      pts.push([s.lat, s.lng]);
    });
    legs.forEach((l) => {
      if (l.from.lat == null || l.to.lat == null) return;
      L.polyline([[l.from.lat, l.from.lng], [l.to.lat, l.to.lng]], { color: MODE_COLOR[l.mode], weight: 4, opacity: 0.85, dashArray: l.mode === 'flight' ? '2 10' : l.mode === 'walk' ? '1 8' : null })
        .bindTooltip(`${MODE_META[l.mode].icon} ${escapeHtml(l.from.name)} → ${escapeHtml(l.to.name)}`).addTo(g);
    });
    if (pts.length === 1) map.current.setView(pts[0], 9);
    else if (pts.length > 1) map.current.fitBounds(pts, { padding: [30, 30] });
  }, [stops, legs]);
  const described = stops.map((s, i) => `${i + 1}. ${s.name}${legs[i] ? ` then ${MODE_META[legs[i].mode].label} to` : ''}`).join(' ');
  return <div className="map" ref={el} role="region" aria-label={`Route map: ${described}`} />;
}

function PlaceSearch({ id, value, onChange, onPick }) {
  const [q, setQ] = useState(value);
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState('');
  const timer = useRef();
  const search = (text) => {
    setQ(text); onChange(text);
    clearTimeout(timer.current);
    if (text.trim().length < 3) { setResults([]); return; }
    timer.current = setTimeout(async () => {
      setLoading(true);
      try { const r = await api(`/geocode?q=${encodeURIComponent(text)}`); setResults(r.results); setNote(r.error || ''); setOpen(true); }
      catch { setNote('Place search unavailable — the stop will still be saved.'); }
      setLoading(false);
    }, 450);
  };
  return (
    <div style={{ position: 'relative' }}>
      <div className="row">
        <input id={id} className="input" value={q} onChange={(e) => search(e.target.value)} onFocus={() => results.length && setOpen(true)} placeholder="Search a city or place, e.g. Ajmer" autoFocus required autoComplete="off" aria-describedby={`${id}-status`} />
        {loading && <Spinner dark />}
      </div>
      <span id={`${id}-status`} className="sr-only" aria-live="polite">{open && results.length ? `${results.length} suggestions below` : ''}</span>
      {open && results.length > 0 && (
        <div className="suggest" role="group" aria-label="Place suggestions">
          {results.map((r, i) => (
            <button type="button" key={i} onClick={() => { setQ(r.name); onPick(r); setOpen(false); }}>
              <div className="bold">{r.name}</div><div className="muted tiny ellipsis">{r.label}</div>
            </button>
          ))}
        </div>
      )}
      {note && <div className="hint">{note}</div>}
    </div>
  );
}

function StopForm({ stop, index, afterId, between, onClose }) {
  const { run } = useTrip();
  const [f, setF] = useState(() => ({
    name: stop?.name || '', lat: stop?.lat ?? null, lng: stop?.lng ?? null,
    arrival: stop?.arrival || '', departure: stop?.departure || '', notes: stop?.notes || '',
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async (e) => {
    e.preventDefault();
    if (f.arrival && f.departure && f.departure < f.arrival) return setErr('Departure must be after arrival');
    setBusy(true);
    const body = { ...f, arrival: f.arrival || null, departure: f.departure || null };
    const ok = stop
      ? await run('PATCH', `/stops/${stop.id}`, { ...body, rev: stop.rev }, 'Stop updated')
      : await run('POST', '/stops', { ...body, index, afterId }, `${f.name} added to the route`);
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal title={stop ? `Edit ${stop.name}` : between ? `Add stop between ${between[0].name} and ${between[1].name}` : 'Add a stop'} onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><Button className="btn primary grow" busy={busy} onClick={save}>{stop ? 'Save' : 'Add stop'}</Button></>}>
      <form onSubmit={save} className="col" style={{ gap: 14 }}>
        <div className="field">
          <label htmlFor="stop-place">Place</label>
          <PlaceSearch id="stop-place" value={f.name} onChange={(name) => setF((x) => ({ ...x, name, lat: undefined, lng: undefined }))} onPick={(r) => setF((x) => ({ ...x, name: r.name, lat: r.lat, lng: r.lng }))} />
        </div>
        <div className="grid2">
          <label className="field">Planned arrival<input className="input" type="datetime-local" value={f.arrival} onChange={(e) => setF({ ...f, arrival: e.target.value })} /></label>
          <label className="field">Planned departure<input className="input" type="datetime-local" value={f.departure} min={f.arrival || undefined} onChange={(e) => setF({ ...f, departure: e.target.value })} /></label>
        </div>
        {stayDuration(f) && <div className="pill blue" style={{ alignSelf: 'flex-start' }}>🕒 Duration of stay: {stayDuration(f)}</div>}
        <label className="field">Notes<textarea className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Hotel name, booking refs, things to do…" /></label>
        {between && <div className="hint">The new stop is inserted in order and the travel mode of the old {between[0].name} → {between[1].name} leg is copied to both new legs. You can change them after.</div>}
        {err && <div className="error-text" role="alert">{err}</div>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function StopInsights({ stop, onClose }) {
  const { trip, token } = useTrip();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api(`/trips/${trip.id}/stops/${stop.id}/insights`, { token }).then(setData).catch((e) => setErr(e.message));
  }, [stop.id]); // eslint-disable-line
  const list = (title, items) => items?.length ? (<div><h3 style={{ marginBottom: 6 }}>{title}</h3><ul style={{ margin: 0, paddingLeft: 20 }}>{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div>) : null;
  return (
    <Modal title={`Explore ${stop.name}`} onClose={onClose}>
      {err ? <div className="error-text" role="alert">{err}</div> : !data ? <div className="center"><Spinner dark /></div> : data.source === 'none' ? (
        <Empty icon="🧭" title="No suggestions available right now">We couldn't fetch info for this place. Everything else keeps working.</Empty>
      ) : (
        <div className="stack insight">
          {data.image && <img src={data.image} alt={stop.name} />}
          {data.summary && <p style={{ margin: 0 }}>{data.summary}</p>}
          {data.idealStay && <div className="pill blue">Suggested stay: {data.idealStay}</div>}
          {list('📍 Places to visit', data.places)}
          {list('🍛 Local food to try', data.food)}
          {list('💡 Tips', data.tips)}
          <div className="hint">{data.source === 'ai' ? 'Suggestions by Gemini AI — for ideas only.' : <>Source: <a href={data.url} target="_blank" rel="noreferrer">Wikipedia</a></>}</div>
          <a className="btn ghost" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/things+to+do+in+${encodeURIComponent(stop.name)}`}>Open in Google Maps ↗</a>
        </div>
      )}
    </Modal>
  );
}
