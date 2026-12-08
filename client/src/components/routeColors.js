// Colour per travel mode, dark enough for 4.5:1 contrast on white (WCAG AA).
export const MODE_COLOR = {
  car: '#4338ca',
  bus: '#0369a1',
  train: '#047857',
  flight: '#be185d',
  bike: '#c2410c',
  walk: '#475569',
};

/** Escape text before putting it into Leaflet's HTML popups and tooltips. */
export const escapeHtml = (v) =>
  String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
