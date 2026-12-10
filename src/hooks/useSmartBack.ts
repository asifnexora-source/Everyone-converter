import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

export function useSmartBack(fallbackPath = '/') {
  const navigate = useNavigate();

  return useCallback(() => {
    const historyState = window.history.state as { idx?: number } | null;
    const canGoBackInSpa =
      typeof historyState?.idx === 'number'
        ? historyState.idx > 0
        : window.history.length > 1 && document.referrer.startsWith(window.location.origin);

    if (canGoBackInSpa) {
      navigate(-1);
    } else {
      navigate(fallbackPath);
    }
  }, [navigate, fallbackPath]);
}
