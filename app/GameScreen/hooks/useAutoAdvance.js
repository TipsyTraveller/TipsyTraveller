import { useEffect, useRef, useState } from 'react';
import { AUTO_ADVANCE_COUNTDOWN_SECONDS } from '../constants/roomRules';

export default function useAutoAdvance({ resultAt, getNow = Date.now, onComplete }) {
  const [seconds, setSeconds] = useState(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const enabled = Boolean(onComplete) && resultAt > 0;

  useEffect(() => {
    if (!enabled) {
      setSeconds(null);
      return undefined;
    }

    let completed = false;
    const update = () => {
      const elapsedSeconds = Math.max(0, getNow() - resultAt) / 1000;
      const remaining = Math.max(0, Math.ceil(AUTO_ADVANCE_COUNTDOWN_SECONDS - elapsedSeconds));
      setSeconds(remaining);
      if (remaining === 0 && !completed) {
        completed = true;
        onCompleteRef.current?.();
      }
    };
    update();
    const interval = setInterval(update, 200);
    return () => clearInterval(interval);
  }, [enabled, getNow, resultAt]);

  return enabled ? seconds : null;
}
