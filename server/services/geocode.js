// Place search with OpenStreetMap Nominatim: cached, rate-limited to 1 request/second, fails gracefully.
import { str } from '../lib/http.js';
import { CACHE_SIZE, GEOCODE_MIN_INTERVAL_MS, TIMEOUTS } from '../config.js';

const geoCache = new Map();
let lastGeo = 0;
export async function geocode(q, limit = 5) {
  q = str(q, 120);
  if (!q) return [];
  const key = q.toLowerCase() + '|' + limit;
  if (geoCache.has(key)) return geoCache.get(key);
  const wait = Math.max(0, lastGeo + GEOCODE_MIN_INTERVAL_MS - Date.now()); // Nominatim policy: max 1 req/s
  lastGeo = Date.now() + wait;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=${limit}&q=${encodeURIComponent(q)}`;
  const r = await fetch(url, {
    headers: { 'User-Agent': 'TripSplit/1.0 (group trip planner)', 'Accept-Language': 'en' },
    signal: AbortSignal.timeout(TIMEOUTS.geocode),
  });
  if (!r.ok) throw new Error('geocoder ' + r.status);
  const data = (await r.json()).map((p) => ({
    name: p.name || p.display_name.split(',')[0],
    label: p.display_name,
    lat: +p.lat,
    lng: +p.lon,
  }));
  geoCache.set(key, data);
  if (geoCache.size > CACHE_SIZE.geocode) geoCache.delete(geoCache.keys().next().value);
  return data;
}
