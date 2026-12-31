import { isChristmasGame } from '../GameScreen/constants/christmasEvent';
import { getTeamLabel } from '../GameScreen/constants/gamePieces';
import { getRequiredTeamKeys } from '../Lobby/lobbyState';
import { isTeamNameValidForGame, normalizeTeamName } from './teamName';

export const isUniqueVehicleMode = (gameData) => isChristmasGame(gameData);

export const getVehicleTakenByTeam = (gameData, modelId, ownTeamKey = null) => {
  if (!isUniqueVehicleMode(gameData) || !modelId) return null;

  return getRequiredTeamKeys(gameData).find(
    (teamKey) => teamKey !== ownTeamKey && gameData?.teamModels?.[teamKey] === modelId
  ) || null;
};

export const getTakenVehicleOwners = (gameData, ownTeamKey = null) => {
  if (!isUniqueVehicleMode(gameData)) return {};

  const owners = {};
  getRequiredTeamKeys(gameData).forEach((teamKey) => {
    if (teamKey === ownTeamKey) return;
    const modelId = gameData?.teamModels?.[teamKey];
    if (modelId && !owners[modelId]) {
      owners[modelId] = teamKey;
    }
  });
  return owners;
};

export const hasDuplicateTeamModels = (gameData) => {
  if (!isUniqueVehicleMode(gameData)) return false;

  const seen = new Set();
  for (const teamKey of getRequiredTeamKeys(gameData)) {
    const modelId = gameData?.teamModels?.[teamKey];
    if (!modelId) continue;
    if (seen.has(modelId)) return true;
    seen.add(modelId);
  }
  return false;
};

export const isTeamSelectionReady = (gameData, teamKey) => {
  const modelId = gameData?.teamModels?.[teamKey];
  if (!modelId) return false;
  if (getVehicleTakenByTeam(gameData, modelId, teamKey)) return false;
  return isTeamNameValidForGame(gameData, gameData?.teamNames?.[teamKey]);
};

export const getInitialVehicleIndex = ({
  gameData,
  modelOptions = [],
  teamKey = null,
  preferredVehicleId = null,
  currentIndex = 0,
}) => {
  if (!Array.isArray(modelOptions) || modelOptions.length === 0) return 0;

  const isAvailable = (model) => Boolean(
    model && !getVehicleTakenByTeam(gameData, model.id, teamKey)
  );

  const confirmedModelId = teamKey ? gameData?.teamModels?.[teamKey] : null;
  if (confirmedModelId) {
    const confirmedIndex = modelOptions.findIndex((model) => model.id === confirmedModelId);
    if (confirmedIndex >= 0) return confirmedIndex;
  }

  if (preferredVehicleId) {
    const preferredIndex = modelOptions.findIndex((model) => model.id === preferredVehicleId);
    if (preferredIndex >= 0 && isAvailable(modelOptions[preferredIndex])) {
      return preferredIndex;
    }
  }

  if (isUniqueVehicleMode(gameData)) {
    const teamSlot = getRequiredTeamKeys(gameData).indexOf(teamKey);
    const defaultIndex = teamSlot >= 0 ? teamSlot % modelOptions.length : 0;
    if (isAvailable(modelOptions[defaultIndex])) return defaultIndex;

    const firstAvailableIndex = modelOptions.findIndex(isAvailable);
    if (firstAvailableIndex >= 0) return firstAvailableIndex;
    return 0;
  }

  return currentIndex >= 0 && currentIndex < modelOptions.length ? currentIndex : 0;
};

export const reduceVehicleSelection = (
  currentGame,
  { teamKey, modelId, teamName, allowedModelIds = null }
) => {
  if (!currentGame) {
    // Return null so RTDB retries with the server value when the local cache is cold.
    return { nextGame: null, outcome: { ok: false, code: 'unavailable' } };
  }

  if (currentGame.status !== 'characterSelection') {
    return { nextGame: undefined, outcome: { ok: false, code: 'closed' } };
  }

  const requiredTeamKeys = getRequiredTeamKeys(currentGame);
  if (!teamKey || !requiredTeamKeys.includes(teamKey)) {
    return { nextGame: undefined, outcome: { ok: false, code: 'invalid_team' } };
  }

  if (!modelId || (Array.isArray(allowedModelIds) && !allowedModelIds.includes(modelId))) {
    return { nextGame: undefined, outcome: { ok: false, code: 'invalid_vehicle' } };
  }

  const normalizedName = normalizeTeamName(teamName);
  if (!isTeamNameValidForGame(currentGame, normalizedName)) {
    return { nextGame: undefined, outcome: { ok: false, code: 'invalid_name' } };
  }

  const takenByTeam = getVehicleTakenByTeam(currentGame, modelId, teamKey);
  if (takenByTeam) {
    return {
      nextGame: undefined,
      outcome: {
        ok: false,
        code: 'vehicle_taken',
        takenByTeam,
        takenByLabel: getTeamLabel(currentGame, takenByTeam),
      },
    };
  }

  return {
    nextGame: {
      ...currentGame,
      teamModels: {
        ...(currentGame.teamModels || {}),
        [teamKey]: modelId,
      },
      teamNames: {
        ...(currentGame.teamNames || {}),
        [teamKey]: normalizedName,
      },
    },
    outcome: {
      ok: true,
      teamKey,
      modelId,
      teamName: normalizedName,
    },
  };
};

export const transactVehicleSelection = async (transact, payload) => {
  let outcome = { ok: false, code: 'unavailable' };
  const result = await transact((currentGame) => {
    const reduced = reduceVehicleSelection(currentGame, payload);
    outcome = reduced.outcome;
    return reduced.nextGame;
  });
  return result?.committed && outcome.ok ? outcome : { ...outcome, ok: false };
};
