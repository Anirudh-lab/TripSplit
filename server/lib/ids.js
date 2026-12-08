// Random identifiers: ids, member tokens and human-friendly join codes.
import crypto from 'node:crypto';

export const rid = (n = 9) => crypto.randomBytes(n).toString('base64url').slice(0, n);

// No 0/O or 1/I, so codes are easy to read out loud.
const CODE_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const joinCode = () => Array.from(crypto.randomBytes(6), (b) => CODE_ALPHA[b % CODE_ALPHA.length]).join('');

export const COLORS = [
  '#6366f1',
  '#f97316',
  '#10b981',
  '#ec4899',
  '#0ea5e9',
  '#eab308',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
  '#84cc16',
];
