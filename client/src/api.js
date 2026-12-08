const KEY = 'tripsplit.trips';

export const savedTrips = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
};
export function rememberTrip(trip, token) {
  const all = savedTrips();
  const prev = all[trip.id] || {};
  const tok = token || prev.token;
  // remember every identity used on this device for this trip (handy for testing / shared phones)
  const identities = { ...(prev.identities || {}) };
  if (trip.me && tok) identities[trip.me.id] = { name: trip.me.name, token: tok };
  all[trip.id] = {
    token: tok,
    name: trip.name,
    me: trip.me?.name,
    startDate: trip.startDate,
    endDate: trip.endDate,
    at: Date.now(),
    identities,
  };
  localStorage.setItem(KEY, JSON.stringify(all));
}
export function switchIdentity(tripId, token) {
  const all = savedTrips();
  if (all[tripId]) {
    all[tripId].token = token;
    localStorage.setItem(KEY, JSON.stringify(all));
  }
  window.location.hash = `#/t/${tripId}`;
  window.location.reload();
}
export const tokenFor = (id) => savedTrips()[id]?.token || null;
export function forgetTrip(id) {
  const all = savedTrips();
  delete all[id];
  localStorage.setItem(KEY, JSON.stringify(all));
}

export async function api(path, { method = 'GET', body, token } = {}) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error('Network error — check your connection and try again.'), { status: 0 });
  }
  let data = {};
  try {
    data = await res.json();
  } catch {
    /* empty */
  }
  if (!res.ok)
    throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status, data });
  return data;
}

/** Local wall-clock time as "YYYY-MM-DDTHH:mm" (the trip's timeline uses local dates). */
export const localNow = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const today = () => localNow().slice(0, 10);

export const fmtDay = (d, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => {
  if (!d) return '';
  const x = new Date(d.slice(0, 10) + 'T00:00:00');
  return x.toLocaleDateString('en-IN', opts);
};
export const fmtDT = (d) => {
  if (!d) return '';
  const x = new Date(d.length > 10 ? d : d + 'T00:00:00');
  return x.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: d.length > 10 ? 'numeric' : undefined,
    minute: d.length > 10 ? '2-digit' : undefined,
  });
};
export const dayNumber = (trip, d) => Math.round((new Date(d.slice(0, 10)) - new Date(trip.startDate)) / 86400000) + 1;
export const timeAgo = (iso) => {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

/** Download a protected file with the Authorization header, so the member token never appears in a URL. */
export async function downloadFile(path, token, filename) {
  const res = await fetch('/api' + path, { headers: { Authorization: 'Bearer ' + token } });
  if (!res.ok) throw new Error('Download failed — please try again.');
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
