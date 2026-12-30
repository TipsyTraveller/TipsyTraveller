import { createBetaSnapshot } from '../GameScreen/constants/betaScenario.js';
import {
  ALL_TEAM_KEYS, chooseTeamForJoin, findPlayerByDevice, getBetaRosterIssues,
  getLobbyReadiness, getTeamEntries, withPlayerCounter,
} from './lobbyState.js';
import { t } from '../shared/i18n/core.js';

const failure = (code, message) => ({ outcome: { ok: false, code, message } });

export const createBetaRoomRecords = ({ scenario, hostName, guestNames, deviceID, playerIds, roomRules, badge, profileId, createdAt }) => {
  const snapshot = createBetaSnapshot(scenario);
  if (typeof hostName !== 'string' || !hostName.trim() || typeof deviceID !== 'string' || !deviceID.trim()) {
    throw new Error('Enter the host name and use a valid device identity.');
  }
  if (!Array.isArray(playerIds) || playerIds.length !== 7 || new Set(playerIds).size !== 7
    || playerIds.some((id) => typeof id !== 'string' || !id || /[.#$\[\]/]/.test(id))) {
    throw new Error('Seven unique player IDs are required.');
  }
  if (ALL_TEAM_KEYS.some((key) => !Array.isArray(guestNames?.[key]) || guestNames[key].length !== 2
    || guestNames[key].some((name) => typeof name !== 'string' || !name.trim()))) {
    throw new Error('Enter two players without a phone for each team.');
  }
  const gameData = {
    ...snapshot, difficulty: 'easy', duration: 'long', nrOfPlayers: '9-12',
    HostName: hostName.trim(), hostDeviceID: deviceID, createdAt, status: 'lobby',
    ...(roomRules ? { roomRules } : {}),
  };
  let index = 1;
  const players = Object.fromEntries(ALL_TEAM_KEYS.map((key) => [key, Object.fromEntries(
    guestNames[key].map((name) => [playerIds[index++], { name: name.trim(), isLeader: false }])
  )]));
  players.team1[playerIds[0]] = {
    name: hostName.trim(), deviceID, isLeader: true,
    ...(badge ? { badge } : {}), ...(profileId ? { profileId } : {}),
  };
  const teamMembers = withPlayerCounter(players);
  const issues = getBetaRosterIssues(gameData, teamMembers);
  if (issues.length) throw new Error(issues[0]);
  return { gameData, teamMembers };
};

// The same callback checks both database paths on EVERY Firebase retry.
// It never generates IDs, timestamps or random values inside the transaction.
export const reduceBetaLobby = (root, { gameID, kind, deviceID, playerId, name, badge, profileId, now, mutate, initializeGameplay }) => {
  const game = root?.games?.[gameID];
  const players = root?.players?.[gameID];
  if (!game?.betaScenario || !players) return failure('unavailable', t('lobby.beta.unavailable'));
  if (game.disconnectedAt && now - game.disconnectedAt > 10 * 60 * 1000) return failure('expired', t('lobby.beta.expired'));
  const existingIssues = getBetaRosterIssues(game, players);
  if (existingIssues.length) return failure('invalid_roster', existingIssues[0]);
  let nextGame = game;
  let nextPlayers = players;
  let outcome = { ok: true };
  if (kind === 'join') {
    if (!['lobby', 'characterSelection', 'game'].includes(game.status)) return failure('closed', t('lobby.beta.notAcceptingJoins'));
    const existing = findPlayerByDevice(players, deviceID);
    if (existing) return { root, outcome: { ok: true, existing: true, teamKey: existing.teamKey, playerId: existing.playerId } };
    if (game.status !== 'lobby') return failure('started', t('lobby.errors.started'));
    if (typeof deviceID !== 'string' || !deviceID.trim() || deviceID.startsWith('dev-bot-')) return failure('invalid_device', t('lobby.beta.realPhone'));
    if (typeof name !== 'string' || !name.trim()) return failure('name_required', t('lobby.beta.nameRequired'));
    if (!playerId || ALL_TEAM_KEYS.some((key) => Object.hasOwn(players[key] || {}, playerId))) return failure('invalid_player', t('lobby.beta.identityInUse'));
    const teamKey = chooseTeamForJoin(game, players);
    if (!teamKey) return failure('full', t('lobby.beta.full'));
    nextPlayers = withPlayerCounter({ ...players, [teamKey]: {
      ...Object.fromEntries(getTeamEntries(players, teamKey)),
      [playerId]: { name: name.trim(), deviceID, isLeader: true, ...(badge ? { badge } : {}), ...(profileId ? { profileId } : {}) },
    } });
    outcome = { ok: true, existing: false, teamKey, playerId };
  } else {
    if (!deviceID || game.hostDeviceID !== deviceID) return failure('forbidden', t('lobby.beta.hostOnly'));
    if (kind === 'roster') {
      if (game.status !== 'lobby') return failure('closed', t('lobby.errors.noLobbyChanges'));
      // Give existing UI callbacks detached data so a rejected callback cannot mutate Firebase's input.
      const result = mutate({ game: JSON.parse(JSON.stringify(game)), players: JSON.parse(JSON.stringify(players)) });
      if (!result?.players) return failure(result?.error?.code || 'invalid_roster', result?.error?.message || t('lobby.beta.invalidRoster'));
      nextPlayers = withPlayerCounter(result.players);
      const phoneIds = (roster) => ALL_TEAM_KEYS.flatMap((key) => getTeamEntries(roster, key)
        .filter(([, player]) => player?.deviceID).map(([, player]) => player.deviceID)).sort();
      if (JSON.stringify(phoneIds(players)) !== JSON.stringify(phoneIds(nextPlayers))) return failure('real_joins_only', t('lobby.beta.joinByPin'));
    } else if (kind === 'start' || kind === 'beginGame') {
      const expectedStatus = kind === 'start' ? 'lobby' : 'characterSelection';
      if (game.status !== expectedStatus) return failure('closed', t('lobby.beta.movedOn'));
      const readiness = getLobbyReadiness(game, players, { requireVehicles: kind === 'beginGame' });
      if (!readiness.isReady) return failure('not_ready', readiness.reason);
      // Validate without replacing the saved route or content.
      try { createBetaSnapshot(game, { difficulty: game.difficulty }); }
      catch { return failure('invalid_scenario', t('lobby.beta.invalidScenario')); }
      nextGame = kind === 'start'
        ? { ...game, status: 'characterSelection', teamModels: null }
        : { ...game, status: 'game', gameplay: initializeGameplay(game, players) };
    } else return failure('invalid_action', t('lobby.beta.unknownAction'));
  }
  const issues = getBetaRosterIssues(nextGame, nextPlayers);
  if (issues.length) return failure('invalid_roster', issues[0]);
  return {
    root: { ...root, games: { ...root.games, [gameID]: nextGame }, players: { ...root.players, [gameID]: nextPlayers } },
    outcome,
  };
};

export const transactBetaLobby = async (transact, action) => {
  let outcome = { ok: false, code: 'unavailable', message: t('lobby.beta.roomChanged') };
  const result = await transact((root) => {
    const reduced = reduceBetaLobby(root, action);
    outcome = reduced.outcome;
    return reduced.root;
  });
  return result.committed ? outcome : { ...outcome, ok: false };
};

export const runBetaLobbyTransaction = async ({ subscribe, transact }, action) => {
  // RTDB caches only active queries. A get() followed by a root transaction can
  // start with null/partial local data and abort before contacting the server.
  // Hold a complete root subscription through the commit and all retries.
  let unsubscribe;
  try {
    await new Promise((resolve, reject) => { unsubscribe = subscribe(resolve, reject); });
    return await transactBetaLobby(transact, action);
  } finally {
    unsubscribe?.();
  }
};
