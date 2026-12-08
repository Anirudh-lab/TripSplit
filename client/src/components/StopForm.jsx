// Add / edit stop dialog: place, planned arrival and departure (stay duration is derived), notes.
import { useState } from 'react';
import { useTrip, Modal, Button } from '../ui.jsx';
import { stayDuration } from '../../../shared/logic.js';
import PlaceSearch from './PlaceSearch.jsx';
export default function StopForm({ stop, index, afterId, between, onClose }) {
  const { run } = useTrip();
  const [f, setF] = useState(() => ({
    name: stop?.name || '',
    lat: stop?.lat ?? null,
    lng: stop?.lng ?? null,
    arrival: stop?.arrival || '',
    departure: stop?.departure || '',
    notes: stop?.notes || '',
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
    <Modal
      title={
        stop
          ? `Edit ${stop.name}`
          : between
            ? `Add stop between ${between[0].name} and ${between[1].name}`
            : 'Add a stop'
      }
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <Button className="btn primary grow" busy={busy} onClick={save}>
            {stop ? 'Save' : 'Add stop'}
          </Button>
        </>
      }
    >
      <form onSubmit={save} className="col" style={{ gap: 14 }}>
        <div className="field">
          <label htmlFor="stop-place">Place</label>
          <PlaceSearch
            id="stop-place"
            value={f.name}
            onChange={(name) => setF((x) => ({ ...x, name, lat: undefined, lng: undefined }))}
            onPick={(r) => setF((x) => ({ ...x, name: r.name, lat: r.lat, lng: r.lng }))}
          />
        </div>
        <div className="grid2">
          <label className="field">
            Planned arrival
            <input
              className="input"
              type="datetime-local"
              value={f.arrival}
              onChange={(e) => setF({ ...f, arrival: e.target.value })}
            />
          </label>
          <label className="field">
            Planned departure
            <input
              className="input"
              type="datetime-local"
              value={f.departure}
              min={f.arrival || undefined}
              onChange={(e) => setF({ ...f, departure: e.target.value })}
            />
          </label>
        </div>
        {stayDuration(f) && (
          <div className="pill blue" style={{ alignSelf: 'flex-start' }}>
            🕒 Duration of stay: {stayDuration(f)}
          </div>
        )}
        <label className="field">
          Notes
          <textarea
            className="input"
            value={f.notes}
            onChange={(e) => setF({ ...f, notes: e.target.value })}
            placeholder="Hotel name, booking refs, things to do…"
          />
        </label>
        {between && (
          <div className="hint">
            The new stop is inserted in order and the travel mode of the old {between[0].name} → {between[1].name} leg
            is copied to both new legs. You can change them after.
          </div>
        )}
        {err && (
          <div className="error-text" role="alert">
            {err}
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
