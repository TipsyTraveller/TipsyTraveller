import { createInitialTeamProgress, getGamePiecesForGame } from './constants/gamePieces';
import {
  DICE_MAX_RESULT,
  DICE_RESULT_DURATION,
  DICE_RESULT_EXIT_BUFFER,
  DICE_THROW_DURATION,
  HOST_THROW_BUFFER,
} from './constants/diceBounds';
import { DRIVE_SPEED_UNITS_PER_SECOND } from './constants/movement';
import { getPathRevealDuration } from './constants/route';
import { getDiceTimingMultiplier } from './constants/roomRules';
import { createSessionCareerCounters } from './careerStats';
import { isChristmasGame } from './constants/christmasEvent';
import { createStarterRoll, STARTER_ROLL_PHASE } from './starterRoll';

export const GAMEPLAY_SCHEMA_VERSION = 12;
export const POINTS_PER_STOP = 10;
export const FINISH_BONUSES = [30, 15, 5];

export const getFinishPosition = (teamProgress) => (
  Object.values(teamProgress || {}).filter((progress) => progress?.isDone).length + 1
);

export const getTeamScore = ({ challengePoints = 0, finishPosition = null, currentLeg = 0 }) => (
  currentLeg * POINTS_PER_STOP
  + (finishPosition ? (FINISH_BONUSES[finishPosition - 1] || 0) : 0)
  + challengePoints
);

export const compareTeamStandings = (left = {}, right = {}, rankByPoints = false) => {
  const scoreDifference = (Number(right.score) || 0) - (Number(left.score) || 0);
  if (rankByPoints && scoreDifference) return scoreDifference;
  const finishDifference = (left.finishPosition || Number.MAX_SAFE_INTEGER)
    - (right.finishPosition || Number.MAX_SAFE_INTEGER);
  if (finishDifference) return finishDifference;
  return scoreDifference || (Number(right.currentLeg) || 0) - (Number(left.currentLeg) || 0);
};

export const awardChallengePoints = (teamProgress, teamId, pointsAwarded) => {
  const progress = teamProgress?.[teamId];
  if (!progress || !pointsAwarded) return teamProgress;
  const challengePoints = (Number(progress.challengePoints) || 0) + pointsAwarded;
  return {
    ...teamProgress,
    [teamId]: { ...progress, challengePoints, score: getTeamScore({ ...progress, challengePoints }) },
  };
};

export const createSessionId = () => (
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
);

export const createActionId = (deviceID = 'device') => (
  `${deviceID}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
);

export const createInitialGameplay = (
  gameData,
  now = Date.now(),
  teamMembers = {},
  { skipStarterRoll = false } = {}
) => {
  const gamePieces = getGamePiecesForGame(gameData);
  const teamIds = gamePieces.map((piece) => piece.id);
  const useStarterRoll = !skipStarterRoll && isChristmasGame(gameData) && teamIds.length >= 2;

  return {
    schemaVersion: GAMEPLAY_SCHEMA_VERSION,
    sessionId: createSessionId(),
    revision: 0,
    phase: useStarterRoll ? STARTER_ROLL_PHASE : 'waiting',
    activeTeamId: gamePieces[0]?.id || 'team1',
    ...(useStarterRoll ? { starterRoll: createStarterRoll({ teamIds, now }) } : {}),
    turnNumber: 1,
    teamProgress: createInitialTeamProgress(gamePieces, teamMembers),
    careerCounters: createSessionCareerCounters(teamMembers),
    currentAction: null,
    challengeStop: null,
    challengeStopData: null,
    challengeId: null,
    challengeRound: null,
    roadblock: null,
    roadblockHistory: [],
    usedMonumentIds: [],
    usedSizeRoundIds: [],
    usedPersonalQuestionIds: [],
    usedCountryWords: [],
    usedChallengeKeys: [],
    targetCursors: {},
    updatedAt: now,
  };
};

export const getRequiredTeamIds = (gameData) => (
  getGamePiecesForGame(gameData).map((piece) => piece.id)
);

export const getNextActiveTeamId = (teamIds, teamProgress, currentTeamId) => {
  if (!teamIds.length) return null;

  const currentIndex = Math.max(teamIds.indexOf(currentTeamId), 0);
  for (let offset = 1; offset <= teamIds.length; offset += 1) {
    const teamId = teamIds[(currentIndex + offset) % teamIds.length];
    if (!teamProgress?.[teamId]?.isDone) return teamId;
  }

  return null;
};

export const getRollTiming = ({ fromLeg, hostScreen = false, roomRules, routeModel, targetLeg, now }) => {
  const moveCount = Math.max(targetLeg - fromLeg, 0);
  const timingMultiplier = getDiceTimingMultiplier(roomRules);
  const resultDuration = hostScreen
    ? (DICE_THROW_DURATION + DICE_RESULT_DURATION * timingMultiplier + HOST_THROW_BUFFER) * 1000
    : (DICE_RESULT_DURATION + DICE_RESULT_EXIT_BUFFER) * timingMultiplier * 1000;
  const revealDuration = getPathRevealDuration(moveCount) * timingMultiplier * 1000 + 80;
  const movementDuration = Math.max(
    0,
    ((routeModel.stopDistances[targetLeg] - routeModel.stopDistances[fromLeg]) / DRIVE_SPEED_UNITS_PER_SECOND) * 1000
  );
  const movementStartsAt = now + Math.max(resultDuration, revealDuration);

  return {
    startedAt: now,
    movementStartsAt,
    movementEndsAt: movementStartsAt + movementDuration,
  };
};

export const buildRollAction = ({ deviceID, gameplay, hostScreen, inputMethod, now, roomRules, routeModel, value }) => {
  const activeProgress = gameplay?.teamProgress?.[gameplay.activeTeamId];
  const fromLeg = activeProgress?.currentLeg ?? 0;
  const safeValue = Math.max(1, Math.min(Math.round(Number(value) || 1), DICE_MAX_RESULT));
  const targetLeg = Math.min(fromLeg + safeValue, routeModel.finalStopIndex);

  return {
    id: createActionId(deviceID),
    type: 'roll',
    teamId: gameplay.activeTeamId,
    value: safeValue,
    fromLeg,
    targetLeg,
    finalStopIndex: routeModel.finalStopIndex,
    inputMethod,
    ...getRollTiming({ fromLeg, hostScreen, roomRules, routeModel, targetLeg, now }),
  };
};
