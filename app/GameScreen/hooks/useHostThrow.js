import { useEffect, useState } from 'react';

/** True from a synchronized roll action until the car may drive. */
export default function useHostThrow(action, getNow) {
  const actionId = action?.type === 'roll' ? action.id : null;
  const movementStartsAt = Number(action?.movementStartsAt);
  const [finishedId, setFinishedId] = useState(null);
  const isPending = Boolean(
    actionId
    && finishedId !== actionId
    && Number.isFinite(movementStartsAt)
    && movementStartsAt - getNow() > 0
  );

  useEffect(() => {
    if (!actionId || !Number.isFinite(movementStartsAt)) return undefined;
    const remaining = movementStartsAt - getNow();
    if (!(remaining > 0)) {
      setFinishedId(actionId);
      return undefined;
    }

    const end = setTimeout(() => setFinishedId(actionId), remaining);
    return () => clearTimeout(end);
  }, [actionId, getNow, movementStartsAt]);

  return isPending;
}
