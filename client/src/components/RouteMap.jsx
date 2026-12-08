// Leaflet + OpenStreetMap map of the route: numbered pins and legs coloured by travel mode.
import { useEffect, useRef } from 'react';

import { MODE_META } from '../../../shared/logic.js';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MODE_COLOR, escapeHtml } from './routeColors.js';
export default function RouteMap({ stops, legs }) {
  const el = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  useEffect(() => {
    map.current = L.map(el.current, { scrollWheelZoom: false, zoomControl: true }).setView([22.5, 79], 4);
    // OpenStreetMap's tile policy requires a Referer; the app's default is no-referrer, so allow just the origin for tiles.
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap',
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(map.current);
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
      const icon = L.divIcon({
        className: '',
        html: `<div class="map-pin ${i === 0 || last ? 'end' : ''}">${i === 0 ? 'A' : last ? 'B' : i}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker([s.lat, s.lng], { icon, title: s.name })
        .bindPopup(`<b>${escapeHtml(s.name)}</b>`)
        .addTo(g);
      pts.push([s.lat, s.lng]);
    });
    legs.forEach((l) => {
      if (l.from.lat == null || l.to.lat == null) return;
      L.polyline(
        [
          [l.from.lat, l.from.lng],
          [l.to.lat, l.to.lng],
        ],
        {
          color: MODE_COLOR[l.mode],
          weight: 4,
          opacity: 0.85,
          dashArray: l.mode === 'flight' ? '2 10' : l.mode === 'walk' ? '1 8' : null,
        },
      )
        .bindTooltip(`${MODE_META[l.mode].icon} ${escapeHtml(l.from.name)} → ${escapeHtml(l.to.name)}`)
        .addTo(g);
    });
    if (pts.length === 1) map.current.setView(pts[0], 9);
    else if (pts.length > 1) map.current.fitBounds(pts, { padding: [30, 30] });
  }, [stops, legs]);
  const described = stops
    .map((s, i) => `${i + 1}. ${s.name}${legs[i] ? ` then ${MODE_META[legs[i].mode].label} to` : ''}`)
    .join(' ');
  return <div className="map" ref={el} role="region" aria-label={`Route map: ${described}`} />;
}
