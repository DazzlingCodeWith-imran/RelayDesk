import { useEffect, useState } from 'react';
import { formatDuration, formatTimeRemaining } from '../utilities/format.ts';

export function useExpirationCountdown(expiresAt?: string | null) {
  const [state, setState] = useState(() =>
    expiresAt
      ? formatTimeRemaining(expiresAt)
      : { label: '00:00', expired: false, secondsLeft: 0 }
  );

  useEffect(() => {
    if (!expiresAt) return;
    setState(formatTimeRemaining(expiresAt));
    const timer = setInterval(() => {
      setState(formatTimeRemaining(expiresAt));
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  return state;
}

export function useSessionTimer(startedAt?: string | null, active = false) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!startedAt || !active) {
      setElapsedSeconds(0);
      return;
    }

    const compute = () => {
      const start = new Date(startedAt).getTime();
      const diff = Math.max(0, Math.floor((Date.now() - start) / 1000));
      setElapsedSeconds(diff);
    };

    compute();
    const timer = setInterval(compute, 1000);
    return () => clearInterval(timer);
  }, [startedAt, active]);

  return {
    elapsedSeconds,
    formatted: formatDuration(elapsedSeconds),
  };
}
