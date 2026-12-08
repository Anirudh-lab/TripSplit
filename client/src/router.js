// Minimal hash router: the app lives at #/, #/t/<tripId> and #/join/<code>.
import { useEffect, useState } from 'react';

export const go = (path) => {
  window.location.hash = path;
};

/** The current location hash, updated on navigation (scrolls to the top on each change). */
export function useHash() {
  const [h, setH] = useState(window.location.hash || '#/');
  useEffect(() => {
    const f = () => {
      setH(window.location.hash || '#/');
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return h;
}
