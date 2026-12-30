export const DICE_BOUNDS = {
  minX: -2.15,
  maxX: 2.15,
  minY: -2.95,
  maxY: 1.15,
};

export const DICE_RESULT_DURATION = 0.95;
export const DICE_RESULT_EXIT_BUFFER = 0.05;
export const DICE_MAX_RESULT = 3;
// With a host screen the car waits until that screen has replayed the throw.
export const DICE_THROW_DURATION = 1.75;
// Room for the network and the first frame, so the die is gone before the car leaves.
export const HOST_THROW_BUFFER = 0.5;
