// Admin dialog to add a friend who is not on the app yet, with their join date.
import { useState } from 'react';
import { useTrip, Modal, Button } from '../ui.jsx';
import { today, localNow } from '../api.js';

export default function AddMember({ onClose }) {
  const { trip, run } = useTrip();
  const t = today();
  const [name, setName] = useState('');
  const [joined, setJoined] = useState(t < trip.startDate ? trip.startDate : t > trip.endDate ? trip.endDate : t);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const ok = await run('POST', '/members', { name, joinedAt: joined, nowLocal: localNow() }, `${name} added`);
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal
      title="Add a person"
      onClose={onClose}
      footer={
        <Button className="btn primary block" busy={busy} onClick={save} disabled={!name.trim()}>
          Add
        </Button>
      }
    >
      <label className="field">
        Name
        <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Karan" />
      </label>
      <label className="field">
        Joined the trip on
        <input className="input" type="date" value={joined} onChange={(e) => setJoined(e.target.value)} />
      </label>
      <div className="hint">
        For friends without the app yet. You can send them their personal device link later from "Manage".
      </div>
    </Modal>
  );
}
