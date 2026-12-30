import { calculateBoardDistanceKm } from './constants/monumentPool';

export const getGeoPhotoDeadline = (round) => (
  Number(round.photoStartedAt) + Number(round.photoDurationSeconds) * 1000
);

export const getGeoPlayerPinDeadline = (round, player) => (
  (player.pinStartedAt || getGeoPhotoDeadline(round)) + Number(round.pinDurationSeconds) * 1000
);

export const getGeoRoundDeadline = (round) => {
  const players = Object.values(round.geoPlayers || {});
  const waiting = players.filter((player) => !player.guess);
  if (waiting.length) {
    return Math.max(...waiting.map((player) => getGeoPlayerPinDeadline(round, player)));
  }
  return players.length ? 0 : getGeoPhotoDeadline(round);
};

export const updateGeoPlayer = (round, playerId, teamId, action, now) => {
  const player = round.geoPlayers?.[playerId];
  if (!player || player.teamId !== teamId || player.guess) return undefined;
  const photoDeadline = getGeoPhotoDeadline(round);

  if (action.type === 'openGeoMap') {
    if (player.pinStartedAt || now >= photoDeadline) return undefined;
    return { ...player, pinStartedAt: now };
  }

  if (action.type === 'submitPin') {
    if ((!player.pinStartedAt && now < photoDeadline)
      || now >= getGeoPlayerPinDeadline(round, player)) return undefined;
    const { x, y } = action.position || {};
    if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
    const position = { x, y };
    return {
      ...player,
      guess: {
        ...position,
        distanceKm: calculateBoardDistanceKm(position, round.targetPosition),
        lockedAt: now,
      },
    };
  }

  return undefined;
};

export const getBestGeoTeamGuesses = (players) => {
  const guesses = {};
  for (const { teamId, guess } of Object.values(players || {})) {
    if (guess && (!guesses[teamId] || guess.distanceKm < guesses[teamId].distanceKm)) {
      guesses[teamId] = guess;
    }
  }
  return guesses;
};
