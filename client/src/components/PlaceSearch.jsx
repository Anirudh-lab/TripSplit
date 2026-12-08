// Place name input with OpenStreetMap suggestions; still works by name when search is unavailable.
import { useRef, useState } from 'react';
import { Spinner } from '../ui.jsx';
import { api } from '../api.js';

export default function PlaceSearch({ id, value, onChange, onPick }) {
  const [q, setQ] = useState(value);
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState('');
  const timer = useRef();
  const search = (text) => {
    setQ(text);
    onChange(text);
    clearTimeout(timer.current);
    if (text.trim().length < 3) {
      setResults([]);
      return;
    }
    timer.current = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await api(`/geocode?q=${encodeURIComponent(text)}`);
        setResults(r.results);
        setNote(r.error || '');
        setOpen(true);
      } catch {
        setNote('Place search unavailable — the stop will still be saved.');
      }
      setLoading(false);
    }, 450);
  };
  return (
    <div style={{ position: 'relative' }}>
      <div className="row">
        <input
          id={id}
          className="input"
          value={q}
          onChange={(e) => search(e.target.value)}
          onFocus={() => results.length && setOpen(true)}
          placeholder="Search a city or place, e.g. Ajmer"
          autoFocus
          required
          autoComplete="off"
          aria-describedby={`${id}-status`}
        />
        {loading && <Spinner dark />}
      </div>
      <span id={`${id}-status`} className="sr-only" aria-live="polite">
        {open && results.length ? `${results.length} suggestions below` : ''}
      </span>
      {open && results.length > 0 && (
        <div className="suggest" role="group" aria-label="Place suggestions">
          {results.map((r, i) => (
            <button
              type="button"
              key={i}
              onClick={() => {
                setQ(r.name);
                onPick(r);
                setOpen(false);
              }}
            >
              <div className="bold">{r.name}</div>
              <div className="muted tiny ellipsis">{r.label}</div>
            </button>
          ))}
        </div>
      )}
      {note && <div className="hint">{note}</div>}
    </div>
  );
}
