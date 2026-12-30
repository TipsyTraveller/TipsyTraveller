import { useEffect, useState } from 'react';

const SIGN_MS = 5000;

/**
 * True while the TV shows whose turn it is. Phones run the same clock, so the
 * die only appears once the road sign has left the TV.
 */
export default function useTurnSign({ active, turnKey }) {
  const [finishedKey, setFinishedKey] = useState(null);
  const isShowing = Boolean(active) && finishedKey !== turnKey;

  useEffect(() => {
    if (!isShowing) return undefined;
    const end = setTimeout(() => setFinishedKey(turnKey), SIGN_MS);
    return () => clearTimeout(end);
  }, [isShowing, turnKey]);

  return isShowing;
}
