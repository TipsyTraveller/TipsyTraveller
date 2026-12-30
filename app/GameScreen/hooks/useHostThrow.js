import { useEffect, useState } from 'react';

/** True on the host screen from a phone's roll until the car may drive. */
export default function useHostThrow(action, getNow) {
  const [throwing, setThrowing] = useState(false);
  const actionId = action?.type === 'roll' ? action.id : null;
  const movementStartsAt = Number(action?.movementStartsAt);

  useEffect(() => {
    const remaining = movementStartsAt - getNow();
    if (!actionId || !(remaining > 0)) return undefined;

    setThrowing(true);
    const end = setTimeout(() => setThrowing(false), remaining);
    return () => {
      clearTimeout(end);
      setThrowing(false);
    };
  }, [actionId, getNow, movementStartsAt]);

  return throwing;
}
