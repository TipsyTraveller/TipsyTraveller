import { updateFinale } from '../minotaurFinale';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import {
  get,
  onDisconnect,
  onValue,
  ref,
  runTransaction,
  serverTimestamp,
  set,
} from 'firebase/database';
import { db } from '../../../firebaseConfig';
import { isDevPortalEnabled } from '../../shared/dev/devConfig';
import { DICE_MAX_RESULT } from '../constants/diceBounds';
import {
  addDrinksByRule,
  addDrinksToPlayer,
  addDrinksToTeam,
  createPlayerDrinkLedger,
  normalizeTeamProgressDrinks,
} from '../drinkLedger';
import {
  awardChallengePoints,
  buildRollAction,
  createInitialGameplay,
  GAMEPLAY_SCHEMA_VERSION,
  getFinishPosition,
  getNextActiveTeamId,
  getRequiredTeamIds,
  getTeamScore,
} from '../gameplayState';
import {
  COUNTRY_WORD_CHALLENGE_TYPE,
  COUNTRY_WORD_EXPLANATION_SECONDS,
  GEO_GUESSR_CHALLENGE_TYPE,
  getChallengeForStop,
  getChallengeIdForStop,
  getChallengeKey,
  getCountryWordRound,
  getResolvedPenaltySips,
  getTeamPlayers,
  getTargetedChallengeRound,
  isBotOnlyTeam,
  normalizeTargetedChallengeRound,
  PERSONAL_MATCH_CHALLENGE_TYPE,
  selectTeamTargetPlayer,
  SIZE_IT_UP_CHALLENGE_TYPE,
} from '../constants/challenges';
import { evaluatePersonalMatchGuess } from '../constants/personalMatch';
import { clampSizeEstimate, evaluateSizeEstimate } from '../constants/sizeItUp';
import {
  calculateBoardDistanceKm,
  evaluateGeoGuessrGuesses,
  generateFallbackPin,
  getGeoGuessrTeamPenaltySips,
} from '../constants/monumentPool';
import { getCachedMonumentPool } from '../services/countryStopsService';
import {
  createRoadblockEvent,
  createRoadblockDetourSegment,
  getRoadblockMovementTiming,
  getRoadblockResolution,
  shouldTriggerRoadblock,
} from '../constants/roadblocks';
import { getRoomRules } from '../constants/roomRules';
import { buildChristmasRoute, CHRISTMAS_EVENT_ID, withPartyRules } from '../constants/christmasEvent';
import { incrementTeamCareerCounter, normalizeCareerCounters } from '../careerStats';
import { getProfile, syncCareerStats } from '../../shared/storage/userSettings';
import { getFreshRouteSnapshotForDuration } from '../services/countryStopsService';
import { isBetaScenario, getBetaRequiredLanding } from '../betaPlannedContent';
import { applyButlerVerdict, getButlerPoints, getPendingButlerTask, isButlerRound } from '../drinkButler';
import { resolveLandingChallenge } from '../landingChallenge';
import { QUIZ_CHALLENGE_TYPE } from '../constants/quiz';
import { applyQuizAction } from '../quizRound';
import { HIVE_MIND, PARTY_ACTIVITY_TYPE, SYNCHRONIZED_SIP } from '../constants/partyActivities';
import {
  applyPartyActivityAction,
  getHiveCategoryPicker,
  getOrdinaryChristmasPoints,
  hasFinishAssignment,
  hasPartyActivityLanding,
} from '../partyActivity';
import {
  getBestGeoTeamGuesses,
  getGeoPhotoDeadline,
  getGeoRoundDeadline,
  updateGeoPlayer,
} from '../geoGuessrRound';
import { getPlannedScenario, isPartyEvent } from '../plannedScenario';
import { settlePartyBets } from '../party';
import {
  advanceStarterRoll as applyAdvanceStarterRoll,
  applyStarterRoll,
  rollRandomStarterDie,
} from '../starterRoll';
import { getLanguage, t } from '../../shared/i18n/core';

const findLocalPlayer = (teamMembers, deviceID) => {
  if (!deviceID) return { localTeamId: null, localPlayerId: null, isTeamLeader: false };

  for (const [teamId, members] of Object.entries(teamMembers || {})) {
    if (!teamId.startsWith('team') || !members || typeof members !== 'object') continue;

    const player = Object.entries(members).find(([, member]) => member?.deviceID === deviceID);
    if (player) {
      return { localTeamId: teamId, localPlayerId: player[0], isTeamLeader: Boolean(player[1].isLeader) };
    }
  }

  return { localTeamId: null, localPlayerId: null, isTeamLeader: false };
};

const getTeamLeaders = (teamMembers, presence = {}) => (
  Object.entries(teamMembers || {}).flatMap(([teamId, members]) => {
    if (!teamId.startsWith('team') || !members || typeof members !== 'object') return [];
    const leaderEntry = Object.entries(members).find(([, member]) => (
      member?.isLeader && member?.deviceID
    ));
    if (!leaderEntry) return [];
    const [playerId, leader] = leaderEntry;
    return [{
      playerId,
      teamId,
      name: leader.name || t('game.teamLeader'),
      deviceID: leader.deviceID,
      connected: presence?.[leader.deviceID]?.connected === true,
    }];
  })
);

const getConnectedPlayers = (teamMembers, presence = {}) => (
  Object.entries(teamMembers || {}).flatMap(([teamId, members]) => {
    if (!teamId.startsWith('team') || !members || typeof members !== 'object') return [];
    return Object.entries(members).flatMap(([playerId, player]) => (
      player?.deviceID && presence?.[player.deviceID]?.connected === true
        ? [{
            playerId,
            teamId,
            name: player.name || t('game.player'),
            deviceID: player.deviceID,
            isLeader: Boolean(player.isLeader),
          }]
        : []
    ));
  })
);

const ROOM_EXPIRY_MS = 10 * 60 * 1000;

const matchesDevTurn = (gameplay, turn) => (
  gameplay?.sessionId === turn.sessionId
  && gameplay?.revision === turn.revision
  && gameplay?.activeTeamId === turn.teamId
);

const stableSerialize = (value) => {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableSerialize(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
};

const isStructurallyEqual = (left, right) => stableSerialize(left) === stableSerialize(right);

export default function useMultiplayerGame({ enabled, gameData, gameID, routeModel, teamMembers }) {
  // GameScreen re-renders on a language switch, which re-runs this hook. No React hook here:
  // the Node test harness runs this file with a mocked React.
  const language = getLanguage();
  const [gameplay, setGameplay] = useState(gameData?.gameplay || null);
  const [liveTeamMembers, setLiveTeamMembers] = useState(teamMembers || {});
  const [deviceID, setDeviceID] = useState(null);
  const [serverOffset, setServerOffset] = useState(0);
  const [isConnected, setIsConnected] = useState(!enabled);
  const [isLoading, setIsLoading] = useState(enabled);
  const [presence, setPresence] = useState({});
  const [presenceLoaded, setPresenceLoaded] = useState(!enabled);
  const [roomMeta, setRoomMeta] = useState(() => ({
    disconnectedAt: gameData?.disconnectedAt || null,
    hostDeviceID: gameData?.hostDeviceID || null,
    status: gameData?.status || null,
    tvHost: Boolean(gameData?.tvHost),
  }));
  const hasTvRef = useRef(false);
  hasTvRef.current = roomMeta.tvHost;
  const [expiryClock, setExpiryClock] = useState(Date.now());
  const presenceRegistrationRef = useRef(null);
  const normalizationInFlightRef = useRef(false);
  const gameDataRef = useRef(gameData);
  gameDataRef.current = gameData;
  // Optional beta room snapshot. It is immutable for the life of a room (a rematch keeps
  // it), so one read is enough; transactions never start without knowing whether it exists.
  const betaScenarioRef = useRef(getPlannedScenario(gameData) || null);
  const betaScenarioLoadedRef = useRef(Boolean(getPlannedScenario(gameData)));
  const betaScenarioLoadRef = useRef(null);
  const teamMembersRef = useRef(liveTeamMembers);
  teamMembersRef.current = liveTeamMembers;
  const now = useCallback(() => Date.now() + serverOffset, [serverOffset]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem('deviceID').then((value) => {
      if (active) setDeviceID(value);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;

    const gameplayRef = ref(db, `games/${gameID}/gameplay`);
    const playersRef = ref(db, `players/${gameID}`);
    const connectedRef = ref(db, '.info/connected');
    const offsetRef = ref(db, '.info/serverTimeOffset');
    const presenceRef = ref(db, `games/${gameID}/presence`);
    const hostRef = ref(db, `games/${gameID}/hostDeviceID`);
    const disconnectedAtRef = ref(db, `games/${gameID}/disconnectedAt`);
    const statusRef = ref(db, `games/${gameID}/status`);
    const unsubscribeGameplay = onValue(gameplayRef, (snapshot) => {
      setGameplay(snapshot.exists() ? snapshot.val() : null);
      setIsLoading(false);
    });
    const unsubscribePlayers = onValue(playersRef, (snapshot) => {
      setLiveTeamMembers(snapshot.exists() ? snapshot.val() : {});
    });
    const unsubscribeConnected = onValue(connectedRef, (snapshot) => {
      const connected = snapshot.val() === true;
      setIsConnected(connected);
      if (!connected) setIsLoading(true);
    });
    const unsubscribeOffset = onValue(offsetRef, (snapshot) => {
      setServerOffset(Number(snapshot.val()) || 0);
    });
    const unsubscribePresence = onValue(presenceRef, (snapshot) => {
      setPresence(snapshot.exists() ? snapshot.val() : {});
      setPresenceLoaded(true);
    });
    const unsubscribeHost = onValue(hostRef, (snapshot) => {
      setRoomMeta((current) => ({ ...current, hostDeviceID: snapshot.val() || null }));
    });
    const unsubscribeDisconnectedAt = onValue(disconnectedAtRef, (snapshot) => {
      setRoomMeta((current) => ({ ...current, disconnectedAt: snapshot.val() || null }));
    });
    const unsubscribeStatus = onValue(statusRef, (snapshot) => {
      setRoomMeta((current) => ({ ...current, status: snapshot.val() || null }));
    });
    // A TV can join or leave a room that is already playing.
    const unsubscribeTv = onValue(ref(db, `games/${gameID}/tvHost`), (snapshot) => {
      setRoomMeta((current) => ({ ...current, tvHost: Boolean(snapshot.val()) }));
    });

    return () => {
      unsubscribeGameplay();
      unsubscribePlayers();
      unsubscribeConnected();
      unsubscribeOffset();
      unsubscribePresence();
      unsubscribeHost();
      unsubscribeDisconnectedAt();
      unsubscribeStatus();
      unsubscribeTv();
    };
  }, [enabled, gameID]);

  useEffect(() => {
    if (!enabled) setLiveTeamMembers(teamMembers || {});
  }, [enabled, teamMembers]);

  const ensureBetaScenario = useCallback(async () => {
    if (betaScenarioLoadedRef.current) return true;
    if (!betaScenarioLoadRef.current) {
      betaScenarioLoadRef.current = Promise.all([
        get(ref(db, `games/${gameID}/betaScenario`)),
        get(ref(db, `games/${gameID}/eventScenario`)),
      ])
        .then(([beta, event]) => {
          betaScenarioRef.current = beta.exists() ? beta.val() : event.exists() ? event.val() : null;
          betaScenarioLoadedRef.current = true;
          return true;
        })
        .catch(() => false)
        .finally(() => { betaScenarioLoadRef.current = null; });
    }
    return betaScenarioLoadRef.current;
  }, [gameID]);

  useEffect(() => {
    betaScenarioRef.current = getPlannedScenario(gameDataRef.current) || null;
    betaScenarioLoadedRef.current = Boolean(getPlannedScenario(gameDataRef.current));
    betaScenarioLoadRef.current = null;
    if (enabled && gameID) ensureBetaScenario();
  }, [enabled, ensureBetaScenario, gameID]);

  useEffect(() => {
    if (
      !enabled
      || !gameID
      || !isConnected
      || !gameplay?.teamProgress
      || !Object.keys(liveTeamMembers).length
      || normalizationInFlightRef.current
    ) {
      return;
    }

    const normalize = (current) => {
      if (!current?.teamProgress || current.sessionId !== gameplay.sessionId) return undefined;
      const teamProgress = normalizeTeamProgressDrinks(current.teamProgress, liveTeamMembers);
      const careerCounters = normalizeCareerCounters(current.careerCounters, liveTeamMembers);
      let challengeRound = current.phase === 'challenge'
        ? normalizeTargetedChallengeRound(getChallengeForStop(
            current.challengeStopData ? 0 : current.challengeStop,
            current.challengeStopData ? [current.challengeStopData] : routeModel.countryStops,
            current.challengeId
          ), current.challengeRound)
        : current.challengeRound;
      if (
        current.phase === 'challenge'
        && challengeRound?.type === PARTY_ACTIVITY_TYPE
        && challengeRound.activityKind === HIVE_MIND
        && challengeRound.stage !== 'result'
        && !challengeRound.hiveCategoryPicker
      ) {
        const hiveCategoryPicker = getHiveCategoryPicker({
          teamMembers: liveTeamMembers,
          teamIds: getRequiredTeamIds(gameDataRef.current),
          teamId: current.activeTeamId,
          offset: challengeRound.hiveMisses || 0,
        });
        if (hiveCategoryPicker) {
          challengeRound = { ...challengeRound, hiveCategoryPicker };
        }
      }
      // RTDB omits empty arrays. Challenge history readers already default missing lists to [].
      if (
        isStructurallyEqual(teamProgress, current.teamProgress)
        && isStructurallyEqual(careerCounters, current.careerCounters || {})
        && challengeRound === current.challengeRound
        && Number(current.schemaVersion) >= GAMEPLAY_SCHEMA_VERSION
      ) return undefined;

      return {
        ...current,
        schemaVersion: Math.max(Number(current.schemaVersion) || 0, GAMEPLAY_SCHEMA_VERSION),
        revision: (current.revision || 0) + 1,
        teamProgress,
        careerCounters,
        ...(challengeRound !== current.challengeRound ? { challengeRound } : {}),
        updatedAt: now(),
      };
    };
    if (!normalize(gameplay)) return;

    normalizationInFlightRef.current = true;
    runTransaction(ref(db, `games/${gameID}/gameplay`), normalize, { applyLocally: false })
      .catch((error) => {
        console.log('Unable to initialize player drink ledgers', error);
      }).finally(() => {
        normalizationInFlightRef.current = false;
      });
  }, [enabled, gameID, gameplay, isConnected, liveTeamMembers, now, routeModel.countryStops]);

  const identity = useMemo(
    () => findLocalPlayer(liveTeamMembers, deviceID),
    [deviceID, liveTeamMembers]
  );
  const leaders = useMemo(
    () => getTeamLeaders(liveTeamMembers, presence),
    [language, liveTeamMembers, presence]
  );
  const connectedPlayers = useMemo(
    () => getConnectedPlayers(liveTeamMembers, presence),
    [language, liveTeamMembers, presence]
  );
  const isHost = Boolean(deviceID && roomMeta.hostDeviceID === deviceID);
  const isRoomExpired = Boolean(
    roomMeta.disconnectedAt
    && expiryClock + serverOffset - Number(roomMeta.disconnectedAt) >= ROOM_EXPIRY_MS
  );
  const activeLeader = leaders.find((leader) => leader.teamId === gameplay?.activeTeamId) || null;
  const isActiveLeaderConnected = !activeLeader || activeLeader.connected;
  const canClaimHost = Boolean(
    isConnected
    && !isRoomExpired
    && !isHost
    && identity.isTeamLeader
    && roomMeta.disconnectedAt
  );
  const canControlTurn = Boolean(
    isConnected
    && !isRoomExpired
    && identity.isTeamLeader
    && identity.localTeamId
    && identity.localTeamId === gameplay?.activeTeamId
  );
  const canTestTurns = Boolean(gameData?.devTurnTesting === true && isDevPortalEnabled() && isHost);
  const devTurnTeamId = canTestTurns
    && isConnected
    && !isRoomExpired
    && roomMeta.status === 'game'
    && identity.localTeamId
    && gameplay?.activeTeamId !== identity.localTeamId
    ? gameplay?.activeTeamId || null
    : null;
  const canActForDevTurn = useCallback((turn) => (
    Boolean(devTurnTeamId && turn.teamId === devTurnTeamId && matchesDevTurn(gameplay, turn))
  ), [devTurnTeamId, gameplay]);

  useEffect(() => {
    if (!enabled || !gameplay?.sessionId || !identity.localPlayerId || !identity.localTeamId) return;
    const rosterProfileId = liveTeamMembers?.[identity.localTeamId]?.[identity.localPlayerId]?.profileId;
    if (!rosterProfileId) return;

    getProfile().then((profile) => {
      if (!profile.isPersistent || profile.profileId !== rosterProfileId) return;
      const counters = gameplay.careerCounters?.[identity.localPlayerId] || {};
      const sips = gameplay.teamProgress?.[identity.localTeamId]
        ?.playerDrinks?.[identity.localPlayerId]?.drinks || 0;
      return syncCareerStats({
        profileId: profile.profileId,
        sessionId: gameplay.sessionId,
        playerId: identity.localPlayerId,
        sessionStats: { ...counters, sipsLogged: sips },
      });
    }).catch((error) => {
      console.warn('Unable to synchronize career statistics', error);
    });
  }, [enabled, gameplay, identity.localPlayerId, identity.localTeamId, liveTeamMembers]);

  useEffect(() => {
    if (!enabled) return undefined;
    const interval = setInterval(() => setExpiryClock(Date.now()), 15000);
    return () => clearInterval(interval);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !gameID || !deviceID || !identity.localTeamId) return undefined;

    const presenceRef = ref(db, `games/${gameID}/presence/${deviceID}`);
    const disconnectedValue = {
      connected: false,
      isLeader: identity.isTeamLeader,
      lastSeenAt: serverTimestamp(),
      teamId: identity.localTeamId,
    };
    const connectedValue = {
      connected: true,
      isLeader: identity.isTeamLeader,
      lastSeenAt: serverTimestamp(),
      teamId: identity.localTeamId,
    };
    const disconnectRegistration = onDisconnect(presenceRef);
    presenceRegistrationRef.current = { disconnectRegistration, presenceRef, disconnectedValue };

    const markConnected = async () => {
      await disconnectRegistration.set(disconnectedValue);
      await set(presenceRef, connectedValue);
    };
    const markDisconnected = () => set(presenceRef, disconnectedValue);

    if (isConnected) {
      markConnected().catch((error) => console.log('Unable to register game presence', error));
    }

    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && isConnected) {
        markConnected().catch((error) => console.log('Unable to restore game presence', error));
      } else if (nextState !== 'active') {
        markDisconnected().catch(() => {});
      }
    });

    return () => {
      appStateSubscription.remove();
      presenceRegistrationRef.current = null;
      disconnectRegistration.cancel().catch(() => {});
      markDisconnected().catch(() => {});
    };
  }, [deviceID, enabled, gameID, identity.isTeamLeader, identity.localTeamId, isConnected]);

  useEffect(() => {
    if (!enabled || !gameID || !deviceID || !isHost) return undefined;

    const disconnectedAtRef = ref(db, `games/${gameID}/disconnectedAt`);
    const disconnectRegistration = onDisconnect(disconnectedAtRef);
    const clearIfRecoverable = () => runTransaction(disconnectedAtRef, (current) => {
      if (current && now() - Number(current) >= ROOM_EXPIRY_MS) return undefined;
      return null;
    });
    if (isConnected) {
      disconnectRegistration.set(serverTimestamp())
        .then(clearIfRecoverable)
        .catch((error) => console.log('Unable to register host recovery marker', error));
    }

    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        clearIfRecoverable().catch(() => {});
      } else {
        set(disconnectedAtRef, serverTimestamp()).catch(() => {});
      }
    });

    return () => {
      appStateSubscription.remove();
      disconnectRegistration.cancel().catch(() => {});
    };
  }, [deviceID, enabled, gameID, isConnected, isHost, now]);

  const leaveGame = useCallback(async () => {
    const registration = presenceRegistrationRef.current;
    if (registration) {
      await registration.disconnectRegistration.cancel().catch(() => {});
      await set(registration.presenceRef, registration.disconnectedValue);
    }
    if (isHost) {
      await set(ref(db, `games/${gameID}/disconnectedAt`), serverTimestamp());
    }
    return true;
  }, [gameID, isHost]);

  const transferHost = useCallback(async (nextHostDeviceID) => {
    const isClaimingDisconnectedHost = canClaimHost && nextHostDeviceID === deviceID;
    if (
      !enabled || !gameID || !deviceID || (!isHost && !isClaimingDisconnectedHost) || !isConnected
      || isRoomExpired || !nextHostDeviceID
    ) return false;

    const result = await runTransaction(ref(db), (root) => {
      const game = root?.games?.[gameID];
      const players = root?.players?.[gameID];
      if (!game || !players) return undefined;

      const callerIsCurrentHost = game.hostDeviceID === deviceID;
      const currentHostIsDisconnected = Boolean(
        game.disconnectedAt
        && game.presence?.[game.hostDeviceID]?.connected !== true
      );
      if (
        !callerIsCurrentHost
        && !(currentHostIsDisconnected && nextHostDeviceID === deviceID)
      ) return undefined;

      const nextHostIsConnectedLeader = getTeamLeaders(
        players,
        game.presence || {}
      ).some((leader) => (
        leader.deviceID === nextHostDeviceID && leader.connected
      ));
      if (!nextHostIsConnectedLeader) return undefined;

      return {
        ...root,
        games: {
          ...(root.games || {}),
          [gameID]: {
            ...game,
            hostDeviceID: nextHostDeviceID,
            disconnectedAt: null,
            hostTransferredAt: Date.now(),
          },
        },
      };
    });

    return result.committed;
  }, [canClaimHost, deviceID, enabled, gameID, isConnected, isHost, isRoomExpired]);

  const replaceTeamLeader = useCallback(async ({ teamId, playerId }) => {
    if (
      !enabled || !gameID || !deviceID || !isHost || !isConnected
      || isRoomExpired || !teamId || !playerId
    ) return false;

    const result = await runTransaction(ref(db), (root) => {
      const game = root?.games?.[gameID];
      const players = root?.players?.[gameID];
      const team = players?.[teamId];
      const candidate = team?.[playerId];
      if (
        !game
        || game.hostDeviceID !== deviceID
        || !candidate?.deviceID
        || game.presence?.[candidate.deviceID]?.connected !== true
      ) return undefined;

      const nextTeam = Object.fromEntries(Object.entries(team).map(([id, player]) => [
        id,
        { ...player, isLeader: id === playerId },
      ]));
      return {
        ...root,
        players: {
          ...(root.players || {}),
          [gameID]: { ...players, [teamId]: nextTeam },
        },
      };
    });

    return result.committed;
  }, [deviceID, enabled, gameID, isConnected, isHost, isRoomExpired]);
  const submitRoll = useCallback(async (value, inputMethod = 'shortcut', devTurn = null) => {
    if (!enabled || !gameID || !deviceID) return false;
    if (devTurn ? !canActForDevTurn(devTurn) : !canControlTurn) return false;

    if (!(await ensureBetaScenario())) return false;
    const betaScenario = betaScenarioRef.current;
    const gameplayRef = ref(db, `games/${gameID}/gameplay`);
    const expectedSessionId = gameplay?.sessionId;
    const expectedRevision = gameplay?.revision;
    const actingTeamId = devTurn?.teamId ?? identity.localTeamId;
    const action = buildRollAction({
      deviceID,
      gameplay,
      hostScreen: hasTvRef.current || isPartyEvent(betaScenario),
      inputMethod,
      now: now(),
      roomRules: getRoomRules(gameDataRef.current),
      routeModel,
      value,
    });
    const result = await runTransaction(gameplayRef, (current) => {
      if (
        !current
        || current.sessionId !== expectedSessionId
        || current.revision !== expectedRevision
        || current.phase !== 'waiting'
        || current.activeTeamId !== actingTeamId
        || current.teamProgress?.[current.activeTeamId]?.isDone
        // The butler gives the verdict on the open task before this team rolls again.
        || current.butlerTasks?.[current.activeTeamId]
      ) {
        return undefined;
      }

      const activeDetour = current.teamProgress?.[current.activeTeamId]?.detour;
      if (activeDetour) {
        const startStep = Number(activeDetour.step) || 0;
        const finalStep = (activeDetour.detourStops?.length || 0) + 1;
        const targetStep = Math.min(startStep + action.value, finalStep);
        const movementPath = createRoadblockDetourSegment({
          event: activeDetour,
          routeModel,
          step: startStep,
          targetStep,
        });
        if (!movementPath) return undefined;
        const timing = getRoadblockMovementTiming({
          movementPath,
          movementStartsAt: action.movementStartsAt,
          now: action.startedAt,
        });

        return {
          ...current,
          phase: 'moving',
          revision: (current.revision || 0) + 1,
          currentAction: {
            ...action,
            ...timing,
            fromLeg: activeDetour.fromLeg,
            targetLeg: activeDetour.targetLeg,
            movementPath,
            roadblockChoice: 'detour',
            detourStartStep: startStep,
            detourStep: targetStep,
            detourSegmentType: targetStep >= finalStep ? 'destination' : 'waypoint',
          },
          careerCounters: incrementTeamCareerCounter(
            current.careerCounters,
            teamMembersRef.current,
            current.activeTeamId,
            'diceRolls'
          ),
          challengeStop: null,
          challengeStopData: null,
          challengeId: null,
          challengeRound: null,
          roadblock: {
            ...activeDetour,
            status: 'travelling',
            choice: 'detour',
            detourStep: targetStep,
          },
          updatedAt: action.startedAt,
        };
      }

      const roomRules = getRoomRules(gameDataRef.current);
      const christmas = betaScenario?.eventId === CHRISTMAS_EVENT_ID;
      const roadblock = !getBetaRequiredLanding(betaScenario, routeModel.countryStops, action.targetLeg, current.playedBetaStopIdsByTeam?.[actingTeamId])
        && (christmas || !isPartyEvent(betaScenario))
        && shouldTriggerRoadblock({ action, gameplay: current, christmas })
        ? createRoadblockEvent({
            action,
            christmas,
            gameplay: current,
            routeModel,
            timerPace: roomRules.challengeTimerPace,
            turnNumber: current.turnNumber,
          })
        : null;
      const nextAction = roadblock
        ? {
            ...action,
            targetLeg: roadblock.targetLeg,
            movementStartsAt: null,
            movementEndsAt: null,
          }
        : action;

      return {
        ...current,
        phase: roadblock ? 'roadblock' : 'moving',
        revision: (current.revision || 0) + 1,
        currentAction: nextAction,
        careerCounters: incrementTeamCareerCounter(
          current.careerCounters,
          teamMembersRef.current,
          current.activeTeamId,
          'diceRolls'
        ),
        challengeStop: null,
        challengeStopData: null,
        challengeId: null,
        challengeRound: null,
        roadblock,
        roadblockHistory: roadblock
          ? [...(Array.isArray(current.roadblockHistory) ? current.roadblockHistory : []), {
              id: roadblock.id,
              teamId: roadblock.teamId,
              turnNumber: roadblock.turnNumber,
            }].slice(-8)
          : (current.roadblockHistory || []),
        updatedAt: action.startedAt,
      };
    });

    return result.committed;
  }, [canActForDevTurn, canControlTurn, deviceID, enabled, ensureBetaScenario, gameID, gameplay, identity.localTeamId, now, routeModel]);

  const resolveRoadblock = useCallback(async (choice, devTurn = null) => {
    const isTimeout = choice === 'timeout';
    if (
      !enabled
      || !gameID
      || !isConnected
      || isRoomExpired
      || (devTurn ? !canActForDevTurn(devTurn) : (!canControlTurn && !isTimeout))
    ) return false;

    const resolvedAt = now();
    const result = await runTransaction(ref(db, `games/${gameID}/gameplay`), (current) => {
      const roadblock = current?.roadblock;
      const action = current?.currentAction;
      if (
        !current
        || current.phase !== 'roadblock'
        || !roadblock
        || roadblock.id !== gameplay?.roadblock?.id
        || !action
        || (devTurn
          ? !matchesDevTurn(current, devTurn)
          : (!isTimeout && current.activeTeamId !== identity.localTeamId))
      ) {
        return undefined;
      }

      if (choice === 'challenge' && roadblock.status === 'choice') {
        return {
          ...current,
          revision: (current.revision || 0) + 1,
          roadblock: {
            ...roadblock,
            status: 'challenge',
            challengeStartedAt: resolvedAt,
          },
          updatedAt: resolvedAt,
        };
      }

      const resolution = getRoadblockResolution(roadblock, choice, resolvedAt);
      if (!resolution) return undefined;

      const teamIds = getRequiredTeamIds(gameDataRef.current);
      const nextTeamId = getNextActiveTeamId(teamIds, current.teamProgress, action.teamId);
      const nextTeamProgress = resolution === 'detour'
        ? {
            ...current.teamProgress,
            [action.teamId]: {
              ...current.teamProgress?.[action.teamId],
              detour: {
                ...roadblock,
                choice: 'detour',
                status: 'pending',
                step: 0,
                detourStep: 0,
                resolvedAt,
              },
            },
          }
        : current.teamProgress;

      return {
        ...current,
        phase: nextTeamId ? 'waiting' : 'done',
        activeTeamId: nextTeamId || action.teamId,
        turnNumber: nextTeamId ? (current.turnNumber || 1) + 1 : current.turnNumber,
        revision: (current.revision || 0) + 1,
        teamProgress: nextTeamProgress,
        currentAction: null,
        challengeStop: null,
        challengeStopData: null,
        challengeId: null,
        challengeRound: null,
        roadblock: null,
        updatedAt: resolvedAt,
      };
    });

    return result.committed;
  }, [
    canActForDevTurn,
    canControlTurn,
    enabled,
    gameID,
    gameplay?.roadblock?.id,
    identity.localTeamId,
    isConnected,
    isHost,
    isRoomExpired,
    now,
    routeModel,
  ]);

  useEffect(() => {
    const roadblock = gameplay?.roadblock;
    if (!enabled || gameplay?.phase !== 'roadblock' || roadblock?.status !== 'challenge') {
      return undefined;
    }

    const durationSeconds = Number(roadblock.challenge?.durationSeconds);
    if (!(durationSeconds > 0)) return undefined;

    const timeoutAt = (Number(roadblock.challengeStartedAt) || now()) + durationSeconds * 1000;
    const timeout = setTimeout(() => {
      resolveRoadblock('timeout').catch((error) => {
        console.log('Unable to finalize roadblock challenge timeout', error);
      });
    }, Math.max(0, timeoutAt - now()) + 120);

    return () => clearTimeout(timeout);
  }, [enabled, gameplay, now, resolveRoadblock]);

  const completeMovement = useCallback(async (actionId) => {
    if (!enabled || !gameID || !actionId || !isConnected || isRoomExpired) return false;
    // Wait for any fixed plan before the authoritative challenge selection.
    if (!(await ensureBetaScenario())) return false;
    const betaScenario = betaScenarioRef.current;

    const completedAt = now();
    const result = await runTransaction(ref(db, `games/${gameID}/gameplay`), (current) => {
      const action = current?.currentAction;
      if (
        !current
        || current.phase !== 'moving'
        || action?.id !== actionId
        || completedAt + 650 < action.movementEndsAt
      ) {
        return undefined;
      }

      const teamIds = getRequiredTeamIds(gameDataRef.current);
      const isDetourMovement = action.roadblockChoice === 'detour'
        && current.roadblock?.choice === 'detour';

      if (isDetourMovement && action.detourSegmentType === 'waypoint') {
        // Schema 6 stored zero-based waypoint indexes. Schema 7 stores the
        // current detour node, where 0 is the branch and waypoints are one-based.
        const detourStep = action.detourStartStep === undefined
          ? (Number(action.detourStep) || 0) + 1
          : (Number(action.detourStep) || 0);
        const stop = current.roadblock.detourStops?.[detourStep - 1];
        if (!stop) return undefined;
        const detourPlayers = getTeamPlayers(teamMembersRef.current, action.teamId);
        const challengeId = getChallengeIdForStop(stop, action.id, {
          teamPlayerCount: detourPlayers.length,
          usedChallengeKeys: current.usedChallengeKeys,
        });
        const challengeKey = getChallengeKey(stop, challengeId);
        const rawDetourChallenge = getChallengeForStop(0, [stop], challengeId);
        const detourChallenge = isPartyEvent(betaScenario)
          ? withPartyRules(rawDetourChallenge)
          : rawDetourChallenge;
        const detourStop = isPartyEvent(betaScenario)
          ? {
            ...stop,
            challenges: (stop.challenges || []).map((item) => (
              item.id === detourChallenge.id ? detourChallenge : withPartyRules(item)
            )),
          }
          : stop;
        let targetCursors = { ...(current.targetCursors || {}) };
        const targetRole = detourChallenge.type === COUNTRY_WORD_CHALLENGE_TYPE
          ? (detourChallenge.targeting?.role || 'describer')
          : detourChallenge.targeting?.role;
        const selection = targetRole
          ? selectTeamTargetPlayer({
              players: detourPlayers,
              teamId: action.teamId,
              role: targetRole,
              targetCursors,
              sessionId: current.sessionId,
            })
          : null;
        const challengeRound = detourChallenge.type === COUNTRY_WORD_CHALLENGE_TYPE
          ? getCountryWordRound(
              detourChallenge,
              detourPlayers,
              action.id,
              gameDataRef.current?.difficulty,
              getRoomRules(gameDataRef.current).challengeTimerPace,
              selection?.targetCursor ?? 0,
              null,
              selection?.selectedPlayer || null
            )
          : targetRole
            ? getTargetedChallengeRound(
              detourChallenge,
              detourPlayers,
              selection?.targetCursor ?? 0,
              gameDataRef.current?.difficulty,
              selection?.selectedPlayer || null
            )
            : null;
        if (challengeRound && selection) targetCursors = selection.nextTargetCursors;
        const previousProgress = current.teamProgress?.[action.teamId] || {};

        return {
          ...current,
          phase: 'challenge',
          revision: (current.revision || 0) + 1,
          teamProgress: {
            ...current.teamProgress,
            [action.teamId]: {
              ...previousProgress,
              detour: {
                ...(previousProgress.detour || current.roadblock),
                status: 'challenge',
                step: detourStep,
                detourStep,
              },
            },
          },
          challengeStop: null,
          challengeStopData: detourStop,
          challengeId,
          challengeRound: challengeRound || (betaScenario?.eventId === CHRISTMAS_EVENT_ID
            ? {
              stage: 'playing',
              resolvedPenaltySips: getResolvedPenaltySips(detourChallenge, gameDataRef.current?.difficulty),
              drinkRules: { ...detourChallenge.drinkRules },
            }
            : null),
          targetCursors,
          usedChallengeKeys: challengeKey
            ? [...new Set([...(current.usedChallengeKeys || []), challengeKey])]
            : (current.usedChallengeKeys || []),
          roadblock: {
            ...current.roadblock,
            status: 'detourChallenge',
            detourStep,
          },
          updatedAt: completedAt,
        };
      }

      const targetLeg = isDetourMovement ? current.roadblock.targetLeg : action.targetLeg;
      const hasFinishedRoute = targetLeg >= routeModel.finalStopIndex;
      const finishPosition = hasFinishedRoute
        ? getFinishPosition(current.teamProgress)
        : null;
      const previousProgress = current.teamProgress?.[action.teamId] || {};
      const challengePoints = Number(previousProgress.challengePoints) || 0;
      const { detour: _completedDetour, ...progressWithoutDetour } = previousProgress;
      const teamProgress = {
        ...current.teamProgress,
        [action.teamId]: {
          ...(isDetourMovement ? progressWithoutDetour : previousProgress),
          currentLeg: targetLeg,
          isDone: hasFinishedRoute,
          challengePoints,
          score: getTeamScore({ challengePoints, currentLeg: targetLeg, finishPosition }),
          finishPosition,
        },
      };
      const careerCounters = hasFinishedRoute
        ? incrementTeamCareerCounter(
            current.careerCounters,
            teamMembersRef.current,
            action.teamId,
            'toursCompleted'
          )
        : current.careerCounters;

      const finishAssignment = hasFinishedRoute
        && hasFinishAssignment(betaScenario, routeModel.countryStops[routeModel.finalStopIndex], action.teamId);
      const isChristmasDetourArrival = isDetourMovement && betaScenario?.eventId === CHRISTMAS_EVENT_ID;
      if (action.roadblockChoice && !finishAssignment && !isChristmasDetourArrival && !hasPartyActivityLanding(
        betaScenario, routeModel.countryStops, targetLeg, action.teamId, previousProgress
      )) {
        const nextTeamId = getNextActiveTeamId(teamIds, teamProgress, action.teamId);
        return {
          ...current,
          phase: nextTeamId ? 'waiting' : 'done',
          activeTeamId: nextTeamId || action.teamId,
          turnNumber: nextTeamId ? (current.turnNumber || 1) + 1 : current.turnNumber,
          revision: (current.revision || 0) + 1,
          teamProgress,
          careerCounters,
          currentAction: null,
          challengeStop: null,
          challengeStopData: null,
          challengeId: null,
          challengeRound: null,
          roadblock: null,
          updatedAt: completedAt,
        };
      }

      if (!hasFinishedRoute || finishAssignment || getBetaRequiredLanding(betaScenario, routeModel.countryStops, targetLeg, current.playedBetaStopIdsByTeam?.[action.teamId])) {
        const landing = resolveLandingChallenge({
          betaScenario,
          actionId: action.id,
          current,
          difficulty: gameDataRef.current?.difficulty,
          fromLeg: action.fromLeg,
          monumentPool: getCachedMonumentPool(),
          players: getTeamPlayers(teamMembersRef.current, action.teamId),
          teamMembers: teamMembersRef.current,
          requiredTeamIds: teamIds,
          routeStops: routeModel.countryStops,
          startedAt: completedAt,
          stopIndex: targetLeg,
          teamId: action.teamId,
          timerPace: getRoomRules(gameDataRef.current).challengeTimerPace,
        });

        const challengeRound = landing.challengeRound;
        const geoRound = challengeRound?.monumentId ? {
          ...challengeRound,
          geoRoundId: `${current.sessionId}:${action.id}`,
          geoPlayers: Object.fromEntries(challengeRound.requiredTeamIds.flatMap((teamId) => (
            getTeamPlayers(teamMembersRef.current, teamId)
              .filter(({ deviceID, isBot }) => (
                deviceID && !isBot && !/^(?:dev-bot|bot|local)-/.test(deviceID)
              ))
              .map(({ playerId }) => [playerId, { teamId }])
          ))),
        } : null;

        return {
          ...current,
          phase: 'challenge',
          revision: (current.revision || 0) + 1,
          teamProgress,
          careerCounters,
          challengeStop: targetLeg,
          challengeStopData: landing.challengeStopData,
          challengeId: landing.challengeId,
          challengeRound: geoRound || challengeRound,
          ...landing.history,
          roadblock: null,
          updatedAt: completedAt,
        };
      }

      const nextTeamId = getNextActiveTeamId(teamIds, teamProgress, action.teamId);
      return {
        ...current,
        phase: nextTeamId ? 'waiting' : 'done',
        activeTeamId: nextTeamId || action.teamId,
        turnNumber: nextTeamId ? (current.turnNumber || 1) + 1 : current.turnNumber,
        revision: (current.revision || 0) + 1,
        teamProgress,
        careerCounters,
        currentAction: null,
        challengeStop: null,
        challengeStopData: null,
        challengeId: null,
        challengeRound: null,
        roadblock: null,
        updatedAt: completedAt,
      };
    });

    return result.committed;
  }, [enabled, ensureBetaScenario, gameID, isConnected, isRoomExpired, now, routeModel]);

  const updateChallenge = useCallback(async (action) => {
    if (!enabled || !gameID || !isConnected || isRoomExpired) return false;

    const actionType = typeof action === 'object' && action !== null ? action.type : action;
    const isSipHostOverride = actionType === 'hostOverrideSynchronizedSip';
    const isSipVote = actionType === 'voteSynchronizedSip' || actionType === 'confirmSynchronizedSipVote'
      || actionType === 'acceptSynchronizedSipSplit' || isSipHostOverride;
    const isGeoPlayerAction = actionType === 'submitPin' || actionType === 'openGeoMap';
    const isHostObserver = isHost && !identity.localTeamId;
    const isCountryWordDismissAction = actionType === 'dismissInstructions';
    const isAutomaticDeadlineAction = [
      'startPinning',
      'timeoutPinning',
      'timeout',
      'timeoutSizeEstimate',
      'timeoutPersonalGuess',
      'timeoutCharades',
    ].includes(actionType);

    if (isGeoPlayerAction) {
      if (!identity.localPlayerId || !identity.localTeamId) return false;
    } else if (isSipHostOverride) {
      if (!isHost) return false;
    } else if (isSipVote) {
      if (!identity.isTeamLeader || !identity.localTeamId) return false;
    } else if (isAutomaticDeadlineAction) {
      if (!isConnected || isRoomExpired) return false;
    } else if (isCountryWordDismissAction) {
      if (!isConnected || isRoomExpired || (!canControlTurn && !isHostObserver)) return false;
    } else if (!canControlTurn) {
      return false;
    }

    const update = (current) => {
      const round = current?.challengeRound;
      if (!current || current.phase !== 'challenge' || !round) {
        return undefined;
      }

      const challenge = getChallengeForStop(
        current.challengeStopData ? 0 : current.challengeStop,
        current.challengeStopData ? [current.challengeStopData] : routeModel.countryStops,
        current.challengeId
      );
      const updatedAt = now();

      if (isSipVote && (challenge.type !== PARTY_ACTIVITY_TYPE || round.activityKind !== SYNCHRONIZED_SIP)) {
        return undefined;
      }

      if (challenge.type === PARTY_ACTIVITY_TYPE) {
        if (!isSipVote && actionType !== 'timeoutCharades'
          && (!identity.isTeamLeader || current.activeTeamId !== identity.localTeamId)) return undefined;
        const changes = applyPartyActivityAction({
          round, action, teamId: current.activeTeamId, teamProgress: current.teamProgress,
          teamMembers: teamMembersRef.current, teamIds: getRequiredTeamIds(gameDataRef.current),
          voterTeamId: identity.localTeamId, isHost, now: updatedAt,
        });
        return changes && { ...current, ...changes, revision: (current.revision || 0) + 1, updatedAt };
      }

      if (challenge.type === QUIZ_CHALLENGE_TYPE) {
        if (!identity.isTeamLeader || current.activeTeamId !== identity.localTeamId) return undefined;
        const changes = applyQuizAction({
          round, action, teamId: current.activeTeamId,
          teamProgress: current.teamProgress, teamMembers: teamMembersRef.current,
          teamIds: getRequiredTeamIds(gameDataRef.current), now: updatedAt,
        });
        return changes && { ...current, ...changes, revision: (current.revision || 0) + 1, updatedAt };
      }

      if (challenge.type === GEO_GUESSR_CHALLENGE_TYPE) {
        if (action?.roundId !== round.geoRoundId) return undefined;
        const requiredTeamIds = Array.isArray(round.requiredTeamIds) && round.requiredTeamIds.length
          ? round.requiredTeamIds
          : getRequiredTeamIds(gameDataRef.current);
        let nextRound = round;
        let guesses = round.guesses || {};

        if (round.geoRoundId) {
          if (round.stage !== 'photo') return undefined;
          if (isGeoPlayerAction) {
            const playerId = identity.localPlayerId;
            const player = updateGeoPlayer(round, playerId, identity.localTeamId, action, updatedAt);
            if (!player) return undefined;
            nextRound = { ...round, geoPlayers: { ...round.geoPlayers, [playerId]: player } };
            if (updatedAt < getGeoRoundDeadline(nextRound)) {
              return {
                ...current,
                revision: (current.revision || 0) + 1,
                challengeRound: nextRound,
                updatedAt,
              };
            }
          } else if (actionType !== 'timeoutPinning' || updatedAt < getGeoRoundDeadline(round)) {
            return undefined;
          }
          guesses = getBestGeoTeamGuesses(nextRound.geoPlayers);
        } else if (actionType === 'startPinning' && round.stage === 'photo') {
          const canOpenEarly = identity.isTeamLeader && current.activeTeamId === identity.localTeamId;
          if (!canOpenEarly && updatedAt < getGeoPhotoDeadline(round)) return undefined;
          return {
            ...current,
            revision: (current.revision || 0) + 1,
            challengeRound: { ...round, stage: 'pinning', pinStartedAt: updatedAt },
            updatedAt,
          };
        } else if (round.stage !== 'pinning') {
          return undefined;
        } else if (actionType === 'submitPin') {
          const pinTeamId = identity.localTeamId;
          if (!identity.isTeamLeader || action.teamId !== pinTeamId
            || !requiredTeamIds.includes(pinTeamId) || guesses[pinTeamId]) return undefined;
          const { x, y } = action.position || {};
          if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
          const position = { x, y };
          guesses = {
            ...guesses,
            [pinTeamId]: {
              ...position,
              distanceKm: calculateBoardDistanceKm(position, round.targetPosition),
              lockedAt: updatedAt,
            },
          };

          requiredTeamIds.forEach((teamId) => {
            if (!guesses[teamId] && isBotOnlyTeam(teamMembersRef.current, teamId)) {
              const position = generateFallbackPin(
                round.targetPosition,
                teamId,
                `${current.sessionId}:${current.turnNumber}`
              );
              guesses[teamId] = {
                ...position,
                distanceKm: calculateBoardDistanceKm(position, round.targetPosition),
                isAutoPin: true,
                lockedAt: updatedAt,
              };
            }
          });

          if (!requiredTeamIds.every((teamId) => guesses[teamId])) {
            return {
              ...current,
              revision: (current.revision || 0) + 1,
              challengeRound: { ...round, guesses },
              updatedAt,
            };
          }
        } else if (actionType === 'timeoutPinning') {
          const pinDeadline = Number(round.pinStartedAt) + Number(round.pinDurationSeconds) * 1000;
          if (!pinDeadline || updatedAt < pinDeadline) return undefined;
        } else if (actionType !== 'finalizePinning' || current.activeTeamId !== identity.localTeamId) {
          return undefined;
        }

        const evaluation = evaluateGeoGuessrGuesses({
          guesses,
          requiredTeamIds,
          targetPosition: round.targetPosition,
          seed: `${current.sessionId}:${current.turnNumber}`,
          autoFillMissing: true,
        });
        const pointsAwarded = Number(challenge.successPoints) || 15;
        const nextTeamProgress = { ...current.teamProgress };

        evaluation.winnerTeamIds.forEach((winnerId) => {
          const prev = nextTeamProgress[winnerId] || {};
          const nextChallengePoints = (Number(prev.challengePoints) || 0) + pointsAwarded;
          nextTeamProgress[winnerId] = {
            ...prev,
            challengePoints: nextChallengePoints,
            score: getTeamScore({
              challengePoints: nextChallengePoints,
              currentLeg: prev.currentLeg,
              finishPosition: prev.finishPosition,
            }),
          };
        });
        requiredTeamIds.forEach((teamId) => {
          if (!evaluation.winnerTeamIds.includes(teamId)) {
            const penaltySips = getGeoGuessrTeamPenaltySips({
              guess: evaluation.guesses?.[teamId],
              isWinner: false,
            });
            if (penaltySips <= 0) return;
            const prev = nextTeamProgress[teamId] || {};
            const playerDrinks = createPlayerDrinkLedger(
              teamMembersRef.current,
              teamId,
              prev.playerDrinks,
              prev.drinks
            );
            nextTeamProgress[teamId] = {
              ...prev,
              playerDrinks: addDrinksToTeam(playerDrinks, penaltySips),
            };
            delete nextTeamProgress[teamId].drinks;
          }
        });

        return {
          ...current,
          revision: (current.revision || 0) + 1,
          teamProgress: nextTeamProgress,
          challengeRound: {
            ...nextRound,
            stage: 'result',
            guesses: evaluation.guesses,
            winnerTeamIds: evaluation.winnerTeamIds,
            bestDistanceKm: evaluation.bestDistanceKm,
            pointsAwarded,
            drinkAwardId: `${current.sessionId}:${current.turnNumber}:geo-penalty`,
            resultAt: updatedAt,
          },
          updatedAt,
        };
      }

      if (challenge.type === SIZE_IT_UP_CHALLENGE_TYPE) {
        if (round.stage !== 'playing') return undefined;

        const isTimeout = actionType === 'timeoutSizeEstimate';
        const isEstimateUpdate = actionType === 'updateSizeEstimate';
        const isSubmit = actionType === 'submitSizeEstimate';
        if (!isTimeout && !isEstimateUpdate && !isSubmit) return undefined;

        const deadline = Number(round.startedAt)
          + (Number(round.durationSeconds) || 30) * 1000;
        const isControllingLeader = identity.isTeamLeader
          && current.activeTeamId === identity.localTeamId;
        const timeoutDeadline = deadline + (isControllingLeader ? 0 : 1200);
        if (isTimeout && (!deadline || updatedAt < timeoutDeadline)) return undefined;
        if (!isTimeout && current.activeTeamId !== identity.localTeamId) return undefined;
        if (!isTimeout && deadline && updatedAt >= deadline) return undefined;

        const actionEstimate = isControllingLeader && action?.estimatedRatio != null
          ? Number(action.estimatedRatio)
          : NaN;
        const estimatedRatio = clampSizeEstimate(
          Number.isFinite(actionEstimate) ? actionEstimate : round.estimatedRatio
        );
        if (isEstimateUpdate) {
          if (deadline && updatedAt >= deadline) return undefined;
          return {
            ...current,
            revision: (current.revision || 0) + 1,
            challengeRound: {
              ...round,
              estimatedRatio,
              estimateUpdatedAt: updatedAt,
            },
            updatedAt,
          };
        }

        const evaluation = evaluateSizeEstimate({
          accuracyThresholdPercent: round.accuracyThresholdPercent,
          estimatedRatio,
          trueRatio: round.trueRatio,
        });
        const resultActionId = `${current.sessionId}:${current.turnNumber}:size-it-up`;
        const pointsAwarded = getOrdinaryChristmasPoints(betaScenarioRef.current, evaluation.passed, false);
        const drinkRule = evaluation.passed
          ? (challenge.drinkRules?.success || 'none')
          : (challenge.drinkRules?.failure || 'wholeTeam');
        const nextTeamProgress = addDrinksByRule({
          amount: getResolvedPenaltySips(
            round.resolvedPenaltySips === undefined ? challenge : round,
            gameDataRef.current?.difficulty
          ),
          rule: drinkRule,
          teamId: current.activeTeamId,
          teamMembers: teamMembersRef.current,
          teamProgress: current.teamProgress,
        });

        return {
          ...current,
          revision: (current.revision || 0) + 1,
          teamProgress: awardChallengePoints(nextTeamProgress, current.activeTeamId, pointsAwarded),
          challengeRound: {
            ...round,
            stage: 'result',
            result: evaluation.passed ? 'passed' : 'failed',
            ...(pointsAwarded !== null ? { pointsAwarded } : {}),
            estimatedRatio: evaluation.estimatedRatio,
            errorPercent: evaluation.errorPercent,
            timedOut: isTimeout,
            resultActionId,
            drinkAwardId: drinkRule !== 'none' ? resultActionId : null,
            resultAt: updatedAt,
          },
          updatedAt,
        };
      }

      if (challenge.type === PERSONAL_MATCH_CHALLENGE_TYPE) {
        const isTimeout = actionType === 'timeoutPersonalGuess';
        if (!isTimeout && current.activeTeamId !== identity.localTeamId) return undefined;

        if (actionType === 'startPersonalAnswering' && round.stage === 'handoff') {
          return {
            ...current,
            revision: (current.revision || 0) + 1,
            challengeRound: { ...round, stage: 'answering' },
            updatedAt,
          };
        }

        if (actionType === 'submitPersonalAnswer' && round.stage === 'answering') {
          if (action?.answerIndex === null || action?.answerIndex === undefined) return undefined;
          const selectedAnswerIndex = Number(action.answerIndex);
          if (!Number.isInteger(selectedAnswerIndex) || selectedAnswerIndex < 0 || selectedAnswerIndex > 3) {
            return undefined;
          }
          return {
            ...current,
            revision: (current.revision || 0) + 1,
            challengeRound: {
              ...round,
              stage: 'returnPhone',
              selectedAnswerIndex,
            },
            updatedAt,
          };
        }

        if (actionType === 'startPersonalGuessing' && round.stage === 'returnPhone') {
          return {
            ...current,
            revision: (current.revision || 0) + 1,
            challengeRound: {
              ...round,
              stage: 'guessing',
              guessStartedAt: updatedAt,
            },
            updatedAt,
          };
        }

        if (!['submitPersonalGuess', 'timeoutPersonalGuess'].includes(actionType)
          || round.stage !== 'guessing') {
          return undefined;
        }
        const deadline = Number(round.guessStartedAt)
          + (Number(round.durationSeconds) || 25) * 1000;
        if (isTimeout ? (!deadline || updatedAt < deadline) : updatedAt >= deadline) {
          return undefined;
        }

        if (!isTimeout && (action?.guessIndex === null || action?.guessIndex === undefined)) {
          return undefined;
        }
        const teamGuessIndex = isTimeout ? null : Number(action.guessIndex);
        const evaluation = evaluatePersonalMatchGuess({
          selectedAnswerIndex: round.selectedAnswerIndex,
          teamGuessIndex,
        });
        if (!evaluation.isValidAnswer || (!isTimeout && !evaluation.isValidGuess)) {
          return undefined;
        }

        const pointsAwarded = evaluation.matched ? (Number(challenge.successPoints) || 10) : 0;
        const activeProgress = current.teamProgress?.[current.activeTeamId] || {};
        const challengePoints = (Number(activeProgress.challengePoints) || 0) + pointsAwarded;
        const resultActionId = `${current.sessionId}:${current.turnNumber}:personal-match`;
        const drinkRule = evaluation.matched
          ? (round.drinkRules?.success || challenge.drinkRules?.success || 'target')
          : (round.drinkRules?.failure || challenge.drinkRules?.failure || 'teamExceptTarget');
        const nextTeamProgress = addDrinksByRule({
          amount: getResolvedPenaltySips(
            round.resolvedPenaltySips === undefined ? challenge : round,
            gameDataRef.current?.difficulty
          ),
          playerId: round.selectedPlayerId,
          rule: drinkRule,
          teamId: current.activeTeamId,
          teamMembers: teamMembersRef.current,
          teamProgress: current.teamProgress,
        });
        const nextActiveProgress = nextTeamProgress[current.activeTeamId] || activeProgress;

        return {
          ...current,
          revision: (current.revision || 0) + 1,
          teamProgress: {
            ...nextTeamProgress,
            [current.activeTeamId]: {
              ...nextActiveProgress,
              challengePoints,
              score: getTeamScore({
                challengePoints,
                currentLeg: activeProgress.currentLeg,
                finishPosition: activeProgress.finishPosition,
              }),
            },
          },
          challengeRound: {
            ...round,
            stage: 'result',
            teamGuessIndex,
            result: evaluation.matched ? 'matched' : (isTimeout ? 'timeout' : 'missed'),
            pointsAwarded,
            resultActionId,
            drinkAwardId: resultActionId,
            resultAt: updatedAt,
          },
          updatedAt,
        };
      }

      if (actionType === 'dismissInstructions') {
        if (challenge.type !== COUNTRY_WORD_CHALLENGE_TYPE || round.stage !== 'playing') {
          return undefined;
        }
        const canDismiss = isHostObserver || (identity.isTeamLeader && current.activeTeamId === identity.localTeamId);
        if (!canDismiss) return undefined;
        const currentGuessStartedAt = Number(round.guessStartedAt);
        if (!Number.isFinite(currentGuessStartedAt) || currentGuessStartedAt <= updatedAt) {
          return undefined;
        }
        return {
          ...current,
          revision: (current.revision || 0) + 1,
          challengeRound: { ...round, guessStartedAt: updatedAt },
          updatedAt,
        };
      }

      if (current.activeTeamId !== identity.localTeamId && actionType !== 'timeout') {
        return undefined;
      }

      if ((actionType === 'start' || actionType === 'ready') && (round.stage === 'intro' || round.stage === 'secret')) {
        return {
          ...current,
          revision: (current.revision || 0) + 1,
          challengeRound: {
            ...round,
            stage: 'playing',
            startedAt: updatedAt,
            ...(challenge.type === COUNTRY_WORD_CHALLENGE_TYPE
              ? { guessStartedAt: updatedAt + COUNTRY_WORD_EXPLANATION_SECONDS * 1000 }
              : {}),
          },
          updatedAt,
        };
      }

      const ordinaryResult = String(actionType || '').toLowerCase();
      if (
        challenge.type !== COUNTRY_WORD_CHALLENGE_TYPE
        && ['completed', 'failed'].includes(ordinaryResult)
        && round.stage === 'playing'
      ) {
        if (current.sessionId !== gameplay?.sessionId || current.turnNumber !== gameplay?.turnNumber
          || current.challengeId !== gameplay?.challengeId || current.challengeStop !== gameplay?.challengeStop) return undefined;
        const succeeded = ordinaryResult === 'completed';
        const isDetour = current.roadblock?.choice === 'detour' && current.roadblock.status === 'detourChallenge';
        const pointsAwarded = getOrdinaryChristmasPoints(betaScenarioRef.current, succeeded, isDetour);
        const resultActionId = `${current.sessionId}:${current.turnNumber}:${ordinaryResult}`;
        const drinkRule = succeeded ? round.drinkRules?.success : round.drinkRules?.failure;
        const nextTeamProgress = addDrinksByRule({
          amount: getResolvedPenaltySips(
            round.resolvedPenaltySips === undefined ? challenge : round,
            gameDataRef.current?.difficulty
          ),
          playerId: round.selectedPlayerId,
          rule: drinkRule,
          teamId: current.activeTeamId,
          teamMembers: teamMembersRef.current,
          teamProgress: current.teamProgress,
        });
        return {
          ...current,
          revision: (current.revision || 0) + 1,
          teamProgress: awardChallengePoints(nextTeamProgress, current.activeTeamId, pointsAwarded),
          challengeRound: {
            ...round,
            stage: 'result',
            result: succeeded ? 'completed' : 'failed',
            ...(pointsAwarded !== null ? { pointsAwarded } : {}),
            resultActionId,
            drinkAwardId: drinkRule && drinkRule !== 'none' ? resultActionId : null,
          },
          updatedAt,
        };
      }

      if (!['guessed', 'failed', 'timeout'].includes(actionType) || round.stage !== 'playing') {
        return undefined;
      }

      if (challenge.type !== COUNTRY_WORD_CHALLENGE_TYPE) return undefined;
      const wordStart = Number(round.guessStartedAt) || Number(round.startedAt);
      const challengeDeadline = wordStart
        + (Number(round.durationSeconds) || Number(challenge.durationSeconds) || 30) * 1000;
      if (actionType === 'timeout'
        ? (!challengeDeadline || updatedAt < challengeDeadline)
        : updatedAt >= challengeDeadline) return undefined;
      if (actionType !== 'timeout' && current.activeTeamId !== identity.localTeamId) {
        return undefined;
      }
      const guessed = actionType === 'guessed';
      const pointsAwarded = guessed ? (Number(challenge.successPoints) || 10) : 0;
      const penaltySips = getResolvedPenaltySips(
        round.resolvedPenaltySips === undefined ? challenge : round,
        gameDataRef.current?.difficulty
      );
      const activeProgress = current.teamProgress?.[current.activeTeamId] || {};
      const challengePoints = (Number(activeProgress.challengePoints) || 0) + pointsAwarded;
      const prevPlayerDrinks = createPlayerDrinkLedger(
        teamMembersRef.current,
        current.activeTeamId,
        activeProgress.playerDrinks,
        activeProgress.drinks
      );
      const selectedPlayerId = round.selectedPlayerId || getTeamPlayers(
        teamMembersRef.current,
        current.activeTeamId
      ).find((player) => player.name === round.selectedPlayerName)?.playerId;
      const resultActionId = `${current.sessionId}:${current.turnNumber}:${actionType}`;
      const wordDrinkRule = guessed
        ? (round.drinkRules?.success || 'teamExceptTarget')
        : (round.drinkRules?.failure || 'target');
      const nextTeamProgress = addDrinksByRule({
        amount: penaltySips,
        playerId: selectedPlayerId,
        rule: wordDrinkRule,
        teamId: current.activeTeamId,
        teamMembers: teamMembersRef.current,
        teamProgress: {
          ...current.teamProgress,
          [current.activeTeamId]: {
            ...activeProgress,
            playerDrinks: prevPlayerDrinks,
          },
        },
      });
      const nextPlayerDrinks = nextTeamProgress[current.activeTeamId]?.playerDrinks || prevPlayerDrinks;
      const { drinks: _legacyDrinks, ...activeProgressWithoutLegacyTotal } = activeProgress;

      return {
        ...current,
        revision: (current.revision || 0) + 1,
        teamProgress: {
          ...nextTeamProgress,
          [current.activeTeamId]: {
            ...activeProgressWithoutLegacyTotal,
            challengePoints,
            playerDrinks: nextPlayerDrinks,
            score: getTeamScore({
              challengePoints,
              currentLeg: activeProgress.currentLeg,
              finishPosition: activeProgress.finishPosition,
            }),
          },
        },
        challengeRound: {
          ...round,
          stage: 'result',
          result: guessed ? 'guessed' : actionType,
          pointsAwarded,
          resultActionId,
          drinkAwardId: penaltySips > 0
            ? resultActionId
            : null,
          resultAt: updatedAt,
        },
        updatedAt,
      };
    };

    const result = await runTransaction(ref(db, `games/${gameID}/gameplay`), (current) => {
      const next = update(current);
      if (!next || !isPartyEvent(betaScenarioRef.current)) return next;
      const settlement = settlePartyBets(next, teamMembersRef.current);
      return settlement ? { ...next, ...settlement } : next;
    });

    return result.committed;
  }, [
    canControlTurn,
    enabled,
    gameID,
    gameplay?.challengeId,
    gameplay?.challengeStop,
    gameplay?.sessionId,
    gameplay?.turnNumber,
    identity.isTeamLeader,
    identity.localPlayerId,
    identity.localTeamId,
    isConnected,
    isHost,
    isRoomExpired,
    now,
    routeModel.countryStops,
  ]);

  const completeChallenge = useCallback(async (options = {}) => {
    const { force = false, devTurn = null } = options;
    if (!enabled || !gameID) return false;
    if (devTurn ? !canActForDevTurn(devTurn) : (!canControlTurn && !force)) return false;

    const result = await runTransaction(ref(db, `games/${gameID}/gameplay`), (snapshot) => {
      const settlement = isPartyEvent(betaScenarioRef.current)
        ? settlePartyBets(snapshot, teamMembersRef.current) : undefined;
      const current = settlement ? { ...snapshot, ...settlement } : snapshot;
      if (
        !current
        || current.phase !== 'challenge'
        || (current.challengeStopData?.betaSourceStopId !== gameplay?.challengeStopData?.betaSourceStopId)
        || (devTurn && !matchesDevTurn(current, devTurn))
        || (!devTurn && !force && current.activeTeamId !== identity.localTeamId)
        || (!devTurn && !force && current.challengeRound && current.challengeRound.stage !== 'result'
          && !isButlerRound(current.challengeRound))
      ) {
        return undefined;
      }

      if (current.roadblock?.choice === 'detour' && current.roadblock.status === 'detourChallenge') {
        const updatedAt = now();
        const teamIds = getRequiredTeamIds(gameDataRef.current);
        const nextTeamId = getNextActiveTeamId(
          teamIds,
          current.teamProgress,
          current.activeTeamId
        );
        const activeProgress = current.teamProgress?.[current.activeTeamId] || {};
        const completedStep = activeProgress.detour?.step ?? (
          current.currentAction?.detourStartStep === undefined
            ? (Number(current.roadblock.detourStep) || 0) + 1
            : (Number(current.roadblock.detourStep) || 0)
        );

        return {
          ...current,
          phase: nextTeamId ? 'waiting' : 'done',
          activeTeamId: nextTeamId || current.activeTeamId,
          turnNumber: nextTeamId ? (current.turnNumber || 1) + 1 : current.turnNumber,
          revision: (current.revision || 0) + 1,
          teamProgress: {
            ...current.teamProgress,
            [current.activeTeamId]: {
              ...activeProgress,
              detour: {
                ...(activeProgress.detour || current.roadblock),
                status: 'pending',
                step: completedStep,
                detourStep: completedStep,
              },
            },
          },
          careerCounters: incrementTeamCareerCounter(
            current.careerCounters,
            teamMembersRef.current,
            current.activeTeamId,
            'challengesCompleted'
          ),
          currentAction: null,
          challengeStop: null,
          challengeStopData: null,
          challengeId: null,
          challengeRound: null,
          roadblock: null,
          updatedAt,
        };
      }

      const stopIndex = current.teamProgress?.[current.activeTeamId]?.currentLeg;
      const betaScenario = betaScenarioRef.current;
      if (getBetaRequiredLanding(betaScenario, routeModel.countryStops, stopIndex, current.playedBetaStopIdsByTeam?.[current.activeTeamId])) {
        const updatedAt = now();
        const landing = resolveLandingChallenge({
          betaScenario, actionId: `${current.currentAction?.id || current.turnNumber}:required:${current.revision}`,
          current, difficulty: gameDataRef.current?.difficulty, monumentPool: getCachedMonumentPool(),
          players: getTeamPlayers(teamMembersRef.current, current.activeTeamId),
          teamMembers: teamMembersRef.current,
          requiredTeamIds: getRequiredTeamIds(gameDataRef.current), routeStops: routeModel.countryStops,
          startedAt: updatedAt, stopIndex, teamId: current.activeTeamId, fromLeg: stopIndex,
          timerPace: getRoomRules(gameDataRef.current).challengeTimerPace,
        });
        return {
          ...current, ...landing.history, revision: (current.revision || 0) + 1,
          challengeStop: stopIndex, challengeStopData: landing.challengeStopData,
          challengeId: landing.challengeId, challengeRound: landing.challengeRound,
          careerCounters: incrementTeamCareerCounter(current.careerCounters, teamMembersRef.current, current.activeTeamId, 'challengesCompleted'),
          updatedAt,
        };
      }

      const teamIds = getRequiredTeamIds(gameDataRef.current);
      const nextTeamId = getNextActiveTeamId(
        teamIds,
        current.teamProgress,
        current.activeTeamId
      );

      return {
        ...current,
        phase: nextTeamId ? 'waiting' : 'done',
        activeTeamId: nextTeamId || current.activeTeamId,
        turnNumber: nextTeamId ? (current.turnNumber || 1) + 1 : current.turnNumber,
        revision: (current.revision || 0) + 1,
        careerCounters: incrementTeamCareerCounter(
          current.careerCounters,
          teamMembersRef.current,
          current.activeTeamId,
          'challengesCompleted'
        ),
        currentAction: null,
        challengeStop: null,
        challengeStopData: null,
        challengeId: null,
        challengeRound: null,
        roadblock: null,
        updatedAt: now(),
      };
    });

    return result.committed;
  }, [canActForDevTurn, canControlTurn, enabled, gameID, gameplay?.challengeStopData?.betaSourceStopId, identity.localTeamId, now, routeModel]);

  // Only the butler decides; the host can step in when the butler is gone.
  const resolveButler = useCallback(async (succeeded) => {
    if (!enabled || !gameID || !isConnected || isRoomExpired) return false;
    const result = await runTransaction(ref(db, `games/${gameID}/gameplay`), (current) => {
      const task = getPendingButlerTask(current || {});
      if (!task || (task.butlerPlayerId !== identity.localPlayerId && !isHost)) return undefined;
      const verdict = applyButlerVerdict({
        butlerTasks: current.butlerTasks,
        points: getButlerPoints(betaScenarioRef.current),
        resolvedAt: now(),
        succeeded,
        teamId: current.activeTeamId,
        teamMembers: teamMembersRef.current,
        teamProgress: current.teamProgress,
      });
      return { ...current, ...verdict, revision: (current.revision || 0) + 1, updatedAt: now() };
    });
    return result.committed;
  }, [enabled, gameID, identity.localPlayerId, isConnected, isHost, isRoomExpired, now]);

  const updateMinotaurFinale = useCallback(async (action) => {
    if (!enabled || !gameID || !isConnected || isRoomExpired) return false;
    if (['start', 'reveal'].includes(action.type) && !isHost) return false;
    if (action.type === 'move' && !identity.isTeamLeader) return false;
    const timestamp = now();
    const result = await runTransaction(ref(db, `games/${gameID}/gameplay`), (current) => {
      const next = updateFinale(current, action, identity.localTeamId, timestamp, teamMembersRef.current);
      if (next === current) return undefined;
      return { ...next, revision: (current.revision || 0) + 1, updatedAt: timestamp };
    });
    return result.committed;
  }, [enabled, gameID, isConnected, isRoomExpired, isHost, identity.isTeamLeader, identity.localTeamId, now]);

  /** Dev-portal-only host helper: brings every team to Greece and opens a fresh Minotaur finale on all screens. */
  const jumpToMinotaurFinale = useCallback(async () => {
    if (!isDevPortalEnabled() || !enabled || !gameID || !isConnected || isRoomExpired || !isHost) {
      return false;
    }
    const teamIds = getRequiredTeamIds(gameDataRef.current);
    const finalStopIndex = routeModel.finalStopIndex;
    const allPlayerIds = teamIds.flatMap((id) => (
      getTeamPlayers(teamMembersRef.current, id).map((player) => player.playerId)
    ));
    const result = await runTransaction(ref(db, `games/${gameID}/gameplay`), (current) => {
      if (!current) return undefined;
      const nextTeamProgress = Object.fromEntries(teamIds.map((id, index) => {
        const previous = current.teamProgress?.[id] || {};
        const challengePoints = Number(previous.challengePoints) || 0;
        const finishPosition = Number(previous.finishPosition) || (index + 1);
        const playerDrinks = createPlayerDrinkLedger(
          teamMembersRef.current,
          id,
          previous.playerDrinks,
          previous.drinks
        );
        const { detour: _detour, drinks: _legacyDrinks, ...rest } = previous;
        return [id, {
          ...rest,
          currentLeg: finalStopIndex,
          isDone: true,
          challengePoints,
          finishPosition,
          score: getTeamScore({ challengePoints, currentLeg: finalStopIndex, finishPosition }),
          playerDrinks,
        }];
      }));
      return {
        ...current,
        phase: 'done',
        introDone: true,
        starterRoll: null,
        currentAction: null,
        challengeStop: null,
        challengeStopData: null,
        challengeId: null,
        challengeRound: null,
        roadblock: null,
        butlerResult: null,
        minotaurFinale: null,
        finaleForced: true,
        teamProgress: nextTeamProgress,
        party: {
          ...(current.party || {}),
          gift: null,
          gifted: allPlayerIds,
        },
        revision: (current.revision || 0) + 1,
        updatedAt: now(),
      };
    });
    return result.committed;
  }, [enabled, gameID, isConnected, isHost, isRoomExpired, now, routeModel.finalStopIndex]);

  const runDevTurnAction = useCallback(async (turn, action) => {
    if (!canActForDevTurn(turn)) return false;
    if (gameplay.phase === 'waiting' && action.type === 'roll'
      && Number.isInteger(action.value) && action.value >= 1 && action.value <= DICE_MAX_RESULT) {
      return submitRoll(action.value, 'shortcut', turn);
    }
    if (gameplay.phase === 'challenge' && action.type === 'endTurn') {
      return completeChallenge({ devTurn: turn });
    }
    if (gameplay.phase === 'roadblock') {
      if (action.type === 'detour') return resolveRoadblock('detour', turn);
      if (action.type === 'startRoadblock') return resolveRoadblock('challenge', turn);
      if (action.type === 'passRoadblock') return resolveRoadblock('completed', turn);
    }
    return false;
  }, [canActForDevTurn, completeChallenge, gameplay, resolveRoadblock, submitRoll]);

  const cancelAutoAdvance = useCallback(async () => {
    if (!enabled || !gameID || !canControlTurn) return false;

    const result = await runTransaction(ref(db, `games/${gameID}/gameplay`), (current) => {
      if (
        !current
        || current.phase !== 'challenge'
        || current.activeTeamId !== identity.localTeamId
        || current.challengeRound?.stage !== 'result'
        || current.challengeRound.autoAdvanceCancelled
      ) {
        return undefined;
      }
      return {
        ...current,
        revision: (current.revision || 0) + 1,
        challengeRound: {
          ...current.challengeRound,
          autoAdvanceCancelled: true,
        },
        updatedAt: now(),
      };
    });

    return result.committed;
  }, [canControlTurn, enabled, gameID, identity.localTeamId, now]);

  const adjustDrinks = useCallback(async ({ teamId, delta = 1, playerId = null } = {}) => {
    if (
      !enabled
      || !gameID
      || !isConnected
      || isRoomExpired
      || !teamId
      || !Number.isFinite(Number(delta))
      || Number(delta) === 0
    ) {
      return false;
    }

    const safeDelta = Math.round(Number(delta));
    const updatedAt = now();
    const result = await runTransaction(ref(db, `games/${gameID}/gameplay`), (current) => {
      if (!current || !current.teamProgress?.[teamId]) return undefined;

      const prevTeam = current.teamProgress[teamId] || {};
      const prevPlayerDrinks = createPlayerDrinkLedger(
        teamMembersRef.current,
        teamId,
        prevTeam.playerDrinks,
        prevTeam.drinks
      );
      const nextPlayerDrinks = playerId
        ? addDrinksToPlayer(prevPlayerDrinks, playerId, safeDelta)
        : addDrinksToTeam(prevPlayerDrinks, safeDelta);
      if (JSON.stringify(nextPlayerDrinks) === JSON.stringify(prevPlayerDrinks)) return undefined;
      const { drinks: _legacyDrinks, ...teamWithoutLegacyTotal } = prevTeam;

      return {
        ...current,
        revision: (current.revision || 0) + 1,
        teamProgress: {
          ...current.teamProgress,
          [teamId]: {
            ...teamWithoutLegacyTotal,
            playerDrinks: nextPlayerDrinks,
          },
        },
        updatedAt,
      };
    });

    return result.committed;
  }, [enabled, gameID, isConnected, isRoomExpired, now]);

  const rematch = useCallback(async () => {
    if (!enabled || !gameID || !isHost || !isConnected || isRoomExpired) return false;

    const expectedSessionId = gameplay?.sessionId;
    if (!(await ensureBetaScenario())) return false;
    const routeSnapshot = await get(ref(db, `games/${gameID}/routeStops`));
    const currentRouteStops = routeSnapshot.exists()
      ? routeSnapshot.val()
      : gameDataRef.current?.routeStops;
    const scenario = betaScenarioRef.current;
    let nextRouteStops = currentRouteStops;
    if (scenario?.eventId === CHRISTMAS_EVENT_ID) {
      nextRouteStops = currentRouteStops || buildChristmasRoute();
    } else if (!isBetaScenario(scenario)) {
      nextRouteStops = await getFreshRouteSnapshotForDuration(gameDataRef.current?.duration, currentRouteStops);
    }
    const nextGameplay = createInitialGameplay(
      { ...gameDataRef.current, routeStops: nextRouteStops },
      now(),
      teamMembersRef.current
    );
    const result = await runTransaction(ref(db, `games/${gameID}`), (currentGame) => {
      if (
        !currentGame
        || currentGame.gameplay?.phase !== 'done'
        || currentGame.gameplay?.sessionId !== expectedSessionId
      ) return undefined;

      return {
        ...currentGame,
        routeStops: nextRouteStops,
        gameplay: currentGame.gameplay?.introDone
          ? { ...nextGameplay, introDone: true }
          : nextGameplay,
        status: 'game',
      };
    });

    return result.committed;
  }, [enabled, ensureBetaScenario, gameID, gameplay?.sessionId, isConnected, isHost, isRoomExpired, now]);

  const submitStarterRoll = useCallback(async ({ teamId = null, value = null } = {}) => {
    if (!enabled || !gameID || !isConnected || isRoomExpired) return false;
    const rolledValue = value ?? rollRandomStarterDie();
    const rolledAt = now();
    const result = await runTransaction(ref(db, `games/${gameID}/gameplay`), (current) => (
      applyStarterRoll({
        gameplay: current,
        teamId,
        value: rolledValue,
        now: rolledAt,
        teamMembers: teamMembersRef.current,
        isHost,
        localTeamId: identity.localTeamId,
        isTeamLeader: identity.isTeamLeader,
      })
    ));
    return result.committed;
  }, [enabled, gameID, identity.isTeamLeader, identity.localTeamId, isConnected, isHost, isRoomExpired, now]);

  const advanceStarterRoll = useCallback(async ({ force = false } = {}) => {
    if (!enabled || !gameID || !isConnected || isRoomExpired) return false;
    if (force && !isHost && !identity.isTeamLeader) return false;
    const updatedAt = now();
    const result = await runTransaction(ref(db, `games/${gameID}/gameplay`), (current) => (
      applyAdvanceStarterRoll({ gameplay: current, now: updatedAt, force })
    ));
    return result.committed;
  }, [enabled, gameID, identity.isTeamLeader, isConnected, isHost, isRoomExpired, now]);

  return {
    ...identity,
    activeLeader,
    adjustDrinks,
    advanceStarterRoll,
    cancelAutoAdvance,
    canClaimHost,
    canControlTurn,
    canTestTurns,
    connectedPlayers,
    completeChallenge,
    completeMovement,
    deviceID,
    devTurnTeamId,
    gameplay,
    isConnected,
    isActiveLeaderConnected,
    isHost,
    isLoading,
    jumpToMinotaurFinale,
    rematch,
    isRoomExpired,
    leaders,
    leaveGame,
    presence,
    presenceLoaded,
    replaceTeamLeader,
    resolveButler,
    resolveRoadblock,
    roomMeta,
    runDevTurnAction,
    serverNow: now,
    submitRoll,
    submitStarterRoll,
    teamMembers: liveTeamMembers,
    transferHost,
    updateChallenge,
    updateMinotaurFinale,
  };
}
