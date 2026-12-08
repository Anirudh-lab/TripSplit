import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { formatMoney } from '../../shared/logic.js';

// ---------- toasts ----------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((text, kind = 'info', ms = 3200) => {
    const id = Math.random();
    setItems((x) => [...x.slice(-2), { id, text, kind }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), ms);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`} role={t.kind === 'error' ? 'alert' : undefined}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- trip context ----------
export const TripCtx = createContext(null);
export const useTrip = () => useContext(TripCtx);

// ---------- primitives ----------
const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Accessible dialog: labelled by its heading, moves focus inside on open, keeps Tab inside,
 * closes on Escape, and returns focus to whatever opened it.
 */
export function Modal({ title, onClose, children, footer, wide }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titleId = useId();
  useEffect(() => {
    const opener = document.activeElement;
    const box = ref.current;
    if (!box.contains(document.activeElement))
      (box.querySelector('[autofocus]') || box.querySelector(FOCUSABLE) || box).focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = [...box.querySelectorAll(FOCUSABLE)].filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (!items.length) return;
      const first = items[0],
        last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    box.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      box.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      if (opener && document.contains(opener)) opener.focus();
    };
  }, []);
  return (
    <div className="overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        tabIndex={-1}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={wide ? { maxWidth: 720 } : undefined}
      >
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button className="btn icon ghost" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Avatar({ member, size = '' }) {
  if (!member) return null;
  const initials = member.name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className={`avatar ${size}`}
      style={{ background: member.color || '#6366f1', opacity: member.leftAt ? 0.55 : 1 }}
      title={member.name}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function Money({ v, currency, signed, className = '' }) {
  const { trip } = useTrip() || {};
  const c = currency || trip?.currency || 'INR';
  const cls = signed ? (v > 0 ? 'pos' : v < 0 ? 'neg' : 'muted') : '';
  return (
    <span className={`num ${cls} ${className}`}>
      {signed && v > 0 ? '+' : ''}
      {formatMoney(v, c)}
    </span>
  );
}

export function Empty({ icon, title, children }) {
  return (
    <div className="empty">
      <div className="e" aria-hidden="true">
        {icon}
      </div>
      <div className="bold" style={{ color: 'var(--text)' }}>
        {title}
      </div>
      <div className="small" style={{ marginTop: 4 }}>
        {children}
      </div>
    </div>
  );
}

export function Spinner({ dark, label = 'Loading' }) {
  return <span className={`spinner ${dark ? 'dark' : ''}`} role="status" aria-label={label} />;
}

export function Button({ busy, children, ...p }) {
  return (
    <button {...p} disabled={busy || p.disabled} aria-busy={busy || undefined}>
      {busy ? <Spinner dark={!/primary|accent/.test(p.className || '')} /> : children}
    </button>
  );
}

export function Skeleton({ h = 20, w = '100%', style }) {
  return <div className="skeleton" aria-hidden="true" style={{ height: h, width: w, ...style }} />;
}

export async function copyText(text, toast, label = 'Copied!') {
  try {
    await navigator.clipboard.writeText(text);
    toast(label, 'success');
  } catch {
    window.prompt('Copy this:', text);
  }
}
