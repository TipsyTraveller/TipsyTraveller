import { isChristmasGame } from '../GameScreen/constants/christmasEvent';
import { GAME_PIECES, getTeamLabel } from '../GameScreen/constants/gamePieces';

const DEFAULT_TEAM_NAME_KEYS = new Set(
  GAME_PIECES.flatMap((piece) => [
    piece.label.toLowerCase(),
    piece.id.toLowerCase(),
  ])
);

export const normalizeTeamName = (value) => (
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
);

export const isDefaultTeamName = (name) => {
  const normalized = normalizeTeamName(name).toLowerCase();
  return Boolean(normalized && DEFAULT_TEAM_NAME_KEYS.has(normalized));
};

export const isTeamNameValidForGame = (gameData, name) => {
  const normalized = normalizeTeamName(name);
  if (!normalized) return false;
  if (isChristmasGame(gameData) && isDefaultTeamName(normalized)) return false;
  return true;
};

export const getInitialSelectionTeamName = (gameData, teamKey, currentValue = '') => {
  if (!teamKey) return '';
  const confirmedTeamName = gameData?.teamNames?.[teamKey];
  if (isTeamNameValidForGame(gameData, confirmedTeamName)) {
    return confirmedTeamName;
  }
  if (isChristmasGame(gameData)) {
    return isTeamNameValidForGame(gameData, currentValue) ? currentValue : '';
  }
  return getTeamLabel(gameData, teamKey);
};
