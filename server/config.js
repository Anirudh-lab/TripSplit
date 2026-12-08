// Tunable limits and timeouts in one place, so they are easy to find and change.

/** Maximum items per trip: keeps each trip document small and fast to load, and limits abuse. */
export const TRIP_LIMITS = { members: 50, stops: 60, expenses: 3000, payments: 2000 };

/** How many activity-feed entries a trip keeps (newest first). */
export const ACTIVITY_LIMIT = 300;

/** Timeouts for calls to outside services, in milliseconds. A slow service never blocks the app for long. */
export const TIMEOUTS = { geocode: 5000, gemini: 12000, wikipedia: 6000 };

/** In-memory cache sizes (entries). The oldest entry is dropped when a cache is full. */
export const CACHE_SIZE = { geocode: 2000, insights: 500 };

/** OpenStreetMap's Nominatim allows at most one request per second. */
export const GEOCODE_MIN_INTERVAL_MS = 1100;

/** A comment line on every live-update stream this often keeps proxies from closing idle connections. */
export const SSE_PING_MS = 25000;

/** Per-IP rate limits as [window in minutes, max requests]. RATE_LIMIT_MULTIPLIER scales the counts. */
export const RATE_LIMITS = { api: [5, 1500], create: [15, 40], join: [15, 60], geocode: [1, 40] };
