// "Explore" dialog for a stop: AI suggestions (places, food, tips) or a Wikipedia summary.
import { useEffect, useState } from 'react';
import { useTrip, Modal, Empty, Spinner } from '../ui.jsx';
import { api } from '../api.js';

export default function StopInsights({ stop, onClose }) {
  const { trip, token } = useTrip();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api(`/trips/${trip.id}/stops/${stop.id}/insights`, { token })
      .then(setData)
      .catch((e) => setErr(e.message));
  }, [stop.id]); // eslint-disable-line
  const list = (title, items) =>
    items?.length ? (
      <div>
        <h3 style={{ marginBottom: 6 }}>{title}</h3>
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          {items.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <Modal title={`Explore ${stop.name}`} onClose={onClose}>
      {err ? (
        <div className="error-text" role="alert">
          {err}
        </div>
      ) : !data ? (
        <div className="center">
          <Spinner dark />
        </div>
      ) : data.source === 'none' ? (
        <Empty icon="🧭" title="No suggestions available right now">
          We couldn't fetch info for this place. Everything else keeps working.
        </Empty>
      ) : (
        <div className="stack insight">
          {data.image && <img src={data.image} alt={stop.name} />}
          {data.summary && <p style={{ margin: 0 }}>{data.summary}</p>}
          {data.idealStay && <div className="pill blue">Suggested stay: {data.idealStay}</div>}
          {list('📍 Places to visit', data.places)}
          {list('🍛 Local food to try', data.food)}
          {list('💡 Tips', data.tips)}
          <div className="hint">
            {data.source === 'ai' ? (
              'Suggestions by Gemini AI — for ideas only.'
            ) : (
              <>
                Source:{' '}
                <a href={data.url} target="_blank" rel="noreferrer">
                  Wikipedia
                </a>
              </>
            )}
          </div>
          <a
            className="btn ghost"
            target="_blank"
            rel="noreferrer"
            href={`https://www.google.com/maps/search/things+to+do+in+${encodeURIComponent(stop.name)}`}
          >
            Open in Google Maps ↗
          </a>
        </div>
      )}
    </Modal>
  );
}
