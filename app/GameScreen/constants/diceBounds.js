export const DICE_BOUNDS = {
  minX: -2.15,
  maxX: 2.15,
  minY: -2.95,
  maxY: 1.15,
};

export const DICE_RESULT_DURATION = 0.95;
export const DICE_RESULT_EXIT_BUFFER = 0.05;
export const DICE_MAX_RESULT = 3;
// With a host screen the car waits until every screen has replayed the throw.
export const DICE_THROW_DURATION = 1.75;
// Small margin for clock jitter and frame rounding after synced throws finish.
export const HOST_THROW_BUFFER = 0.1;

export const getSyncedDicePhase = ({
  elapsedSeconds,
  resultDuration = DICE_RESULT_DURATION,
  throwDuration = DICE_THROW_DURATION,
}) => {
  const safeElapsed = Math.max(0, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0);
  if (safeElapsed < throwDuration) {
    return { mode: 'throwing', elapsed: safeElapsed };
  }
  const resultElapsed = safeElapsed - throwDuration;
  if (resultElapsed < resultDuration) {
    return { mode: 'result', elapsed: resultElapsed };
  }
  return { mode: 'hidden', elapsed: 0 };
};
