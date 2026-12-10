import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const scrollPositionsByKey = new Map<string, number>();

function instantScrollTo(y: number) {
  window.scrollTo({
    top: y,
    left: 0,
    behavior: 'instant' as ScrollBehavior,
  });
}

export const ScrollManager: React.FC = () => {
  const location = useLocation();
  const navigationType = useNavigationType();
  const activeKeyRef = useRef(location.key);
  const prevPathnameRef = useRef(location.pathname);

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useEffect(() => {
    activeKeyRef.current = location.key;
    const onScroll = () => {
      scrollPositionsByKey.set(activeKeyRef.current, window.scrollY);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scrollPositionsByKey.set(activeKeyRef.current, window.scrollY);
      window.removeEventListener('scroll', onScroll);
    };
  }, [location.key]);

  useEffect(() => {
    const prevPathname = prevPathnameRef.current;
    prevPathnameRef.current = location.pathname;
    const isToolPage = location.pathname.startsWith('/tool/');

    // Do not jump scroll when updating search filters on the same non-tool route
    if (prevPathname === location.pathname && navigationType === 'REPLACE' && !isToolPage) {
      return;
    }

    // Preserve explicit in-page hash targets (e.g. /#categories, /settings#feedback)
    if (location.hash && navigationType !== 'POP' && !isToolPage) {
      const targetId = location.hash.slice(1);
      const timer = window.setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 40);
      return () => window.clearTimeout(timer);
    }

    // Tool pages always start cleanly at top when opened or switched between tools
    if (isToolPage) {
      instantScrollTo(0);
      return;
    }

    if (navigationType === 'POP') {
      const savedY = scrollPositionsByKey.get(location.key);
      if (typeof savedY === 'number' && savedY > 0) {
        let attempts = 0;
        let rafId = 0;
        const restore = () => {
          instantScrollTo(savedY);
          attempts += 1;
          if (document.documentElement.scrollHeight < savedY + 100 && attempts < 12) {
            rafId = window.requestAnimationFrame(restore);
          }
        };
        rafId = window.requestAnimationFrame(restore);
        return () => window.cancelAnimationFrame(rafId);
      }
    }

    instantScrollTo(0);
  }, [location.pathname, location.hash, location.key, navigationType]);

  return null;
};
