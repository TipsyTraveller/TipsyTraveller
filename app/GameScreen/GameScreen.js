import MinotaurFinale from './components/MinotaurFinale';
import { updateFinale } from './minotaurFinale';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useIsFocused } from '@react-navigation/native';
import { onValue, ref } from 'firebase/database';
import { db } from '../../firebaseConfig';
import ChallengePopup from './components/ChallengePopup';
import GameOnboarding from './components/GameOnboarding';
import GameHud from './components/GameHud';
import GameScene from './components/GameScene';
import RaceProgressTracker from './components/RaceProgressTracker';
import PodiumSign from './components/PodiumSign';
import ResultSign from './components/ResultSign';
import RoadblockOverlay from './components/RoadblockOverlay';
import RoutePreview from './components/RoutePreview';
import TurnHandoff from './components/TurnHandoff';
import TurnSign from './components/TurnSign';
import {
  CHALLENGE_TARGET_ROLES,
  COUNTRY_WORD_CHALLENGE_TYPE,
  COUNTRY_WORD_EXPLANATION_SECONDS,
  didTriggerRoadsideDuel,
  GEO_GUESSR_CHALLENGE_TYPE,
  getChallengeForStop,
  getChallengeIdForStop,
  getChallengeKey,
  getCountryWordRound,
  getGeoGuessrRound,
  getPersonalMatchRound,
  getResolvedPenaltySips,
  resolvePenaltySips,
  getSizeItUpRound,
  getTeamPlayers,
  getTargetedChallengeRound,
  isBotOnlyTeam,
  PERSONAL_MATCH_CHALLENGE_TYPE,
  selectTeamTargetPlayer,
  SIZE_IT_UP_CHALLENGE_TYPE,
} from './constants/challenges';
import { evaluatePersonalMatchGuess } from './constants/personalMatch';
import { clampSizeEstimate, evaluateSizeEstimate } from './constants/sizeItUp';
import {
  calculateBoardDistanceKm,
  evaluateGeoGuessrGuesses,
  getGeoGuessrTeamPenaltySips,
} from './constants/monumentPool';
import {
  DICE_MAX_RESULT,
  DICE_RESULT_DURATION,
  DICE_RESULT_EXIT_BUFFER,
} from './constants/diceBounds';
import { createInitialTeamProgress, getGamePiecesForGame } from './constants/gamePieces';
import { getDefaultModelOption, getModelOption } from './constants/modelOptions';
import { devEventBus } from '../shared/dev/devEventBus';
import { isDevPortalEnabled } from '../shared/dev/devConfig';
import useMultiplayerGame from './hooks/useMultiplayerGame';
import Snowfall from '../shared/christmas/Snowfall';
import { getBetaLandingPlan, getBetaRequiredLanding, isBetaScenario } from './betaPlannedContent';
import { getPlannedScenario, isPartyEvent } from './plannedScenario';
import { CHRISTMAS_EVENT_ID, withPartyRules } from './constants/christmasEvent';
import StarterRollOverlay from './components/StarterRollOverlay';
import {
  advanceStarterRoll,
  applyStarterRoll,
  createStarterRoll,
  rollRandomStarterDie,
  STARTER_ROLL_PHASE,
} from './starterRoll';
import TvPanel from './components/TvPanel';
import CastButton from '../Tv/CastButton';
import FullscreenButton from '../Tv/FullscreenButton';
import IntroDeck from './components/IntroDeck';
import RotateHint from '../shared/components/RotateHint';
import BetPanel from './components/BetPanel';
import GiftMoment from './components/GiftMoment';
import useHostThrow from './hooks/useHostThrow';
import useParty from './hooks/useParty';
import useTurnSign from './hooks/useTurnSign';
import { canBet, getResultDrinks, getResultVerdict, revealsOnCard } from './party';
import { resolveLandingChallenge } from './landingChallenge';
import {
  applyButlerVerdict, DRINK_BUTLER_CHALLENGE, DRINK_BUTLER_ID, getButlerLanding, getButlerPoints, getPendingButlerTask, isMidGameStop,
} from './drinkButler';
import ButlerOverlay from './components/ButlerOverlay';
import { QUIZ_CHALLENGE_TYPE } from './constants/quiz';
import { applyQuizAction } from './quizRound';
import { HIVE_MIND, PARTY_ACTIVITY_TYPE, SYNCHRONIZED_SIP } from './constants/partyActivities';
import {
  applyPartyActivityAction, getHiveCategoryPicker, getOrdinaryChristmasPoints, hasFinishAssignment,
  hasPartyActivityLanding, UNKNOWN_PERFORMER_NAME,
} from './partyActivity';
import useRouteOverview, { getOverviewRouteSignature } from './hooks/useRouteOverview';
import {
  addDrinksByRule,
  addDrinksToPlayer,
  addDrinksToTeam,
  createPlayerDrinkLedger,
} from './drinkLedger';
import { getPathRevealDuration, createRouteModel } from './constants/route';
import {
  createRoadblockEvent,
  createRoadblockDetourSegment,
  createRoadblockMovementPath,
  createRoadblockOnRoute,
  createRoadblockRouteModel,
  getDetourDirection,
  getRoadblockResolution,
  shouldTriggerRoadblock,
} from './constants/roadblocks';
import {
  COUNTRY_POSITION_VERSION,
  getStopsForDuration,
  mergeRouteStopsWithCatalogue,
  resolveGameRouteStops,
} from './constants/countryStops';
import {
  getCachedMonumentPool,
  getFreshRouteSnapshotForDuration,
  subscribeCountryStops,
  updateCountryStop,
} from './services/countryStopsService';
import CountryStopPlacementForm from './components/CountryStopPlacementForm';
import ConnectionOverlay from './components/ConnectionOverlay';
import { awardChallengePoints, createSessionId, getFinishPosition, getTeamScore } from './gameplayState';
import {
  getDiceTimingMultiplier,
  getRoomRules,
  resolveTimerSeconds,
} from './constants/roomRules';
import {
  completeGameplayOnboarding,
  DEFAULT_SETTINGS,
  getSettings,
  hasCompletedGameplayOnboarding,
  saveActiveGameId,
} from '../shared/storage/userSettings';
import useGameFeedback from './hooks/useGameFeedback';
import { useTranslation } from '../shared/i18n/useTranslation';

const EMPTY_GAME_DATA = {};

const getFocusedPiece = (gamePieces, teamProgress) => (
  gamePieces.find((piece) => !teamProgress[piece.id]?.isDone) || gamePieces[0]
);

const getNextActiveTeamIndex = (gamePieces, teamProgress, currentIndex) => {
  if (gamePieces.length === 0) return null;

  for (let offset = 1; offset <= gamePieces.length; offset += 1) {
    const nextIndex = (currentIndex + offset) % gamePieces.length;
    const nextPiece = gamePieces[nextIndex];
    if (!teamProgress[nextPiece.id]?.isDone) return nextIndex;
  }

  return null;
};

const rollDice = () => Math.floor(Math.random() * DICE_MAX_RESULT) + 1;

const useLatestCallback = (callback) => {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;
  return useCallback((...args) => callbackRef.current(...args), []);
};

const GameScreen = ({ navigation, route }) => {
  // Re-renders the screen on a language switch; t and tc read the language when they are called.
  const { t, tc } = useTranslation();
  const gameData = route?.params?.gameData || EMPTY_GAME_DATA;
  const plannedScenario = getPlannedScenario(gameData);
  const isChristmas = plannedScenario?.eventId === CHRISTMAS_EVENT_ID;
  const roomRules = useMemo(() => getRoomRules(gameData), [gameData?.roomRules]);
  const gameID = route?.params?.gameID;
  const teamMembers = route?.params?.teamMembers;
  const multiplayerEnabled = Boolean(gameID && !String(gameID).startsWith('DEV-'));
  const isPartyRoom = multiplayerEnabled && isPartyEvent(plannedScenario);
  const hasSyncedThrow = multiplayerEnabled && (Boolean(gameData?.tvHost) || isPartyRoom);
  const isFocused = useIsFocused();
  // A sleeping host phone would stop the room, and a TV would start its screensaver.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });

  useEffect(() => {
    if (multiplayerEnabled) saveActiveGameId(gameID);
  }, [gameID, multiplayerEnabled]);

  const shouldUseLocalStarterRoll = !multiplayerEnabled
    && isChristmas
    && getGamePiecesForGame(gameData).length >= 2;
  const [state, setState] = useState(() => (shouldUseLocalStarterRoll ? STARTER_ROLL_PHASE : 'waiting'));
  const [localStarterRoll, setLocalStarterRoll] = useState(() => (
    shouldUseLocalStarterRoll
      ? createStarterRoll({ teamIds: getGamePiecesForGame(gameData).map((piece) => piece.id) })
      : null
  ));
  const [localResultSignTurn, setLocalResultSignTurn] = useState(null);
  const [localCardTimerTurn, setLocalCardTimerTurn] = useState(null);
  const [activeTeamIndex, setActiveTeamIndex] = useState(0);
  const [lastRoll, setLastRoll] = useState(null);
  const [remainingMoves, setRemainingMoves] = useState(0);
  const [movingPieceId, setMovingPieceId] = useState(null);
  const [moveStartDelay, setMoveStartDelay] = useState(0);
  const [moveStartLeg, setMoveStartLeg] = useState(0);
  const [passedLeg, setPassedLeg] = useState(0);
  const [isCarDriving, setIsCarDriving] = useState(false);
  const [moveTargets, setMoveTargets] = useState({});
  const [currentChallenge, setCurrentChallenge] = useState(null);
  const [devRouteStops, setDevRouteStops] = useState(null);
  const [multiplayerRouteStops, setMultiplayerRouteStops] = useState(null);
  const [placementRequest, setPlacementRequest] = useState(null);
  const [placementPosition, setPlacementPosition] = useState(null);
  const [isDevDrive, setIsDevDrive] = useState(false);
  const [roadblocks, setRoadblocks] = useState([]);
  const [localRoadblock, setLocalRoadblock] = useState(null);
  const [localPendingAction, setLocalPendingAction] = useState(null);
  const [localMovementPath, setLocalMovementPath] = useState(null);
  const [localTurnNumber, setLocalTurnNumber] = useState(1);
  const [localSettings, setLocalSettings] = useState(DEFAULT_SETTINGS);
  const [showOnboarding, setShowOnboarding] = useState(null);
  const [localRematch, setLocalRematch] = useState(null);
  const [connectionMenuOpen, setConnectionMenuOpen] = useState(false);
  const [boardMapReady, setBoardMapReady] = useState(false);
  const handleBoardCanvasCreated = useCallback(() => setBoardMapReady(false), []);
  const handleBoardMapFrame = useCallback(() => setBoardMapReady(true), []);
  const activeCarProgressRef = useRef(0);
  const visualActionIdRef = useRef(null);
  const multiplayerSessionIdRef = useRef(null);
  const usedMonumentIdsRef = useRef([]);
  const usedSizeRoundIdsRef = useRef([]);
  const usedPersonalQuestionIdsRef = useRef([]);
  const usedCountryWordsRef = useRef([]);
  const usedChallengeKeysRef = useRef([]);
  const playedBetaStopIdsByTeamRef = useRef({});
  const playedChristmasTypesByTeamRef = useRef({});
  const targetCursorsRef = useRef({});
  const localSessionIdRef = useRef(createSessionId());
  const devForceChallengeTypeRef = useRef(null);
  const localRoadblockHistoryRef = useRef([]);
  const feedbackEventRef = useRef({ dice: null, challenge: null, movement: null, result: null, roadblock: null, victory: null });
  const feedback = useGameFeedback(localSettings);
  const initialRouteStops = useMemo(
    () => resolveGameRouteStops(gameData),
    [gameData?.duration, gameData?.routeStops]
  );
  const routeStops = devRouteStops || multiplayerRouteStops || initialRouteStops;
  const routeModel = useMemo(() => createRouteModel(routeStops), [routeStops]);
  const initialRouteSignature = useMemo(() => getOverviewRouteSignature(initialRouteStops), [initialRouteStops]);
  const routeSignature = useMemo(() => getOverviewRouteSignature(routeModel.countryStops), [routeModel]);
  const baseGamePieces = useMemo(
    () => getGamePiecesForGame(gameData),
    [gameData?.nrOfPlayers, gameData?.teamNames]
  );
  const gamePieces = useMemo(() => (
    baseGamePieces.map((piece, index) => ({
      ...piece,
      startDelay: 0,
      model: gameData?.teamModels?.[piece.id]
        ? getModelOption(gameData.teamModels[piece.id])
        : getDefaultModelOption(index, gameData),
    }))
  ), [baseGamePieces, gameData, gameData?.teamModels]);
  // Local games keep the open Drink Butler tasks here; multiplayer reads them from gameplay.
  const [localButlerTasks, setLocalButlerTasks] = useState({});
  const localButlerTasksRef = useRef(localButlerTasks);
  const localButlerPlayedRef = useRef(false);
  const [localButlerResult, setLocalButlerResult] = useState(null);
  const storeLocalButlerTasks = (tasks) => {
    localButlerTasksRef.current = tasks;
    setLocalButlerTasks(tasks);
  };
  const [teamProgress, setTeamProgress] = useState(() => (
    createInitialTeamProgress(getGamePiecesForGame(gameData), teamMembers)
  ));
  const pieceRefs = useRef({});
  const multiplayer = useMultiplayerGame({
    enabled: multiplayerEnabled,
    gameData,
    gameID,
    routeModel,
    teamMembers,
  });
  const { gameplay, isConnected, canTestTurns, devTurnTeamId } = multiplayer;
  const runDevTurnAction = useLatestCallback((turn, action) => (
    navigation.isFocused() ? multiplayer.runDevTurnAction(turn, action) : false
  ));
  const runDevJumpToFinale = useLatestCallback(() => (
    navigation.isFocused() ? multiplayer.jumpToMinotaurFinale() : false
  ));

  useEffect(() => {
    if (!multiplayerEnabled || !isFocused || !isDevPortalEnabled()) return undefined;
    const activeTeamId = gameplay?.activeTeamId;
    const publish = () => devEventBus.emit('dev:multiplayerState', {
      gameID,
      isConnected,
      isHost: multiplayer.isHost,
      isChristmas,
      canTestTurns,
      canAct: Boolean(devTurnTeamId),
      turn: {
        teamId: activeTeamId,
        sessionId: gameplay?.sessionId,
        revision: gameplay?.revision,
      },
      teamLabel: gamePieces.find((piece) => piece.id === activeTeamId)?.label || activeTeamId,
      turnNumber: gameplay?.turnNumber,
      phase: gameplay?.phase,
      roll: gameplay?.currentAction?.value,
      roadblockStatus: gameplay?.roadblock?.status,
      runAction: runDevTurnAction,
      jumpToMinotaurFinale: runDevJumpToFinale,
    });
    const unsubscribe = devEventBus.on('dev:requestMultiplayerState', publish);
    publish();
    return unsubscribe;
  }, [
    canTestTurns,
    devTurnTeamId,
    gameID,
    gamePieces,
    gameplay,
    isChristmas,
    isConnected,
    isFocused,
    multiplayer.isHost,
    multiplayerEnabled,
    runDevJumpToFinale,
    runDevTurnAction,
  ]);

  const currentTeamMembers = multiplayerEnabled ? multiplayer.teamMembers : teamMembers;
  const isPartyTv = isPartyRoom && Boolean(route?.params?.tv);
  const hasTv = multiplayerEnabled && multiplayer.roomMeta.tvHost;
  const canPresentRouteOverview = isFocused && showOnboarding === false
    && state === 'waiting' && !placementRequest && !connectionMenuOpen
    // A party shows the route once, before the first roll, even when the TV leaves later.
    && !(isPartyRoom && (multiplayer.gameplay?.introDone || (multiplayer.gameplay?.turnNumber || 1) > 1))
    && (!multiplayerEnabled || (
      multiplayer.gameplay?.phase === 'waiting'
      && !multiplayer.gameplay?.currentAction
      && multiplayer.isConnected && !multiplayer.isLoading
      && multiplayer.presenceLoaded && multiplayer.isActiveLeaderConnected
      && !multiplayer.isRoomExpired && !multiplayer.roomMeta.disconnectedAt
    ));
  const overview = useRouteOverview({
    canPresent: canPresentRouteOverview,
    connected: multiplayer.isConnected,
    gameData,
    gameID,
    localSession: `local:${gameData.createdAt ?? route?.key}:${localRematch?.number ?? 0}:${localRematch?.signature ?? initialRouteSignature}`,
    multiplayerEnabled,
    routeSignature,
    sessionId: multiplayer.gameplay?.sessionId,
  });
  // On a party TV the intro slides already contain the route.
  const hideOverview = isPartyTv || (hasTv && !route?.params?.tv);
  const routeOverview = hideOverview ? { ...overview, visible: false, blocksRoll: false } : overview;

  gamePieces.forEach((piece) => {
    if (!pieceRefs.current[piece.id]) pieceRefs.current[piece.id] = React.createRef();
  });

  useEffect(() => {
    let active = true;
    Promise.all([getSettings(), hasCompletedGameplayOnboarding()]).then(([settings, completed]) => {
      if (!active) return;
      setLocalSettings(settings);
      // With a host screen the rules and the route belong there, not on the phones.
      setShowOnboarding(
        route?.params?.devMinotaurFinale
          ? false
          : (route?.params?.tv ? !isPartyTv : !gameData?.tvHost && !completed)
      );
    });
    return () => { active = false; };
  }, []);

  const dismissOnboarding = useCallback(() => {
    setShowOnboarding(false);
    completeGameplayOnboarding();
  }, []);

  useEffect(() => {
    setDevRouteStops(null);
    setLocalRematch(null);
    setPlacementRequest(null);
    setPlacementPosition(null);
  }, [gameData]);

  useEffect(() => {
    if (!multiplayerEnabled) {
      setMultiplayerRouteStops(null);
      return undefined;
    }

    return onValue(ref(db, `games/${gameID}/routeStops`), (snapshot) => {
      if (snapshot.exists()) setMultiplayerRouteStops(snapshot.val());
    });
  }, [gameID, multiplayerEnabled]);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    return () => ScreenOrientation.unlockAsync();
  }, []);

  useEffect(() => {
    const sessionId = multiplayer.gameplay?.sessionId;
    if (!multiplayerEnabled || !sessionId || multiplayerSessionIdRef.current === sessionId) return;

    multiplayerSessionIdRef.current = sessionId;
    activeCarProgressRef.current = 0;
    visualActionIdRef.current = null;
    feedbackEventRef.current = { dice: null, challenge: null, movement: null, result: null, roadblock: null, victory: null };
    setLastRoll(null);
    setRemainingMoves(0);
    setMovingPieceId(null);
    setMoveStartDelay(0);
    setMoveStartLeg(0);
    setPassedLeg(0);
    setIsCarDriving(false);
    setMoveTargets({});
    setCurrentChallenge(null);
    setRoadblocks([]);
  }, [multiplayer.gameplay?.sessionId, multiplayerEnabled]);

  useEffect(() => {
    if (multiplayerEnabled) return;

    activeCarProgressRef.current = 0;
    usedMonumentIdsRef.current = [];
    usedSizeRoundIdsRef.current = [];
    usedPersonalQuestionIdsRef.current = [];
    usedChallengeKeysRef.current = [];
    playedBetaStopIdsByTeamRef.current = {};
    playedChristmasTypesByTeamRef.current = {};
    targetCursorsRef.current = {};
    localSessionIdRef.current = createSessionId();
    setState('waiting');
    setActiveTeamIndex(0);
    setLastRoll(null);
    setRemainingMoves(0);
    setMovingPieceId(null);
    setMoveStartDelay(0);
    setMoveStartLeg(0);
    setPassedLeg(0);
    setIsCarDriving(false);
    setMoveTargets({});
    setCurrentChallenge(null);
    setIsDevDrive(false);
    setLocalRoadblock(null);
    setLocalPendingAction(null);
    setLocalMovementPath(null);
    setLocalTurnNumber(1);
    localRoadblockHistoryRef.current = [];
    localButlerTasksRef.current = {};
    localButlerPlayedRef.current = false;
    setLocalButlerTasks({});
    setLocalButlerResult(null);
    setTeamProgress(createInitialTeamProgress(baseGamePieces, currentTeamMembers));
  }, [baseGamePieces, currentTeamMembers, multiplayerEnabled]);

  useEffect(() => {
    if (!multiplayerEnabled || !multiplayer.gameplay) return;

    const gameplay = multiplayer.gameplay;
    const nextActiveIndex = Math.max(
      gamePieces.findIndex((piece) => piece.id === gameplay.activeTeamId),
      0
    );
    const action = gameplay.currentAction;

    setActiveTeamIndex(nextActiveIndex);
    setTeamProgress(gameplay.teamProgress || createInitialTeamProgress(gamePieces, currentTeamMembers));

    if (gameplay.phase === 'roadblock' && action && gameplay.roadblock) {
      visualActionIdRef.current = `${action.id}:roadblock`;
      activeCarProgressRef.current = routeModel.stopProgress[action.fromLeg] ?? 0;
      setLastRoll(action.value);
      setMoveStartLeg(action.fromLeg);
      setPassedLeg(action.fromLeg);
      setIsCarDriving(false);
      setRemainingMoves(action.targetLeg - action.fromLeg);
      setMovingPieceId(null);
      setMoveTargets((previousTargets) => ({
        ...previousTargets,
        [action.teamId]: action.targetLeg,
      }));
      setCurrentChallenge(null);
      setState('roadblock');
      return;
    }

    if (gameplay.phase === 'moving' && action) {
      const visualActionKey = `${action.id}:moving:${action.detourStep ?? 'main'}:${action.detourSegmentType || 'direct'}`;
      if (visualActionIdRef.current === visualActionKey) return;

      visualActionIdRef.current = visualActionKey;
      activeCarProgressRef.current = action.roadblockChoice === 'detour'
        ? 0
        : (routeModel.stopProgress[action.fromLeg] ?? 0);
      setLastRoll(action.value);
      setMoveStartLeg(action.fromLeg);
      setPassedLeg(action.fromLeg);
      setIsCarDriving(false);
      setRemainingMoves(action.roadblockChoice === 'detour'
        ? Math.max(1, (Number(action.detourStep) || 0) - (Number(action.detourStartStep) || 0))
        : action.targetLeg - action.fromLeg);
      setMovingPieceId(action.teamId);
      setMoveStartDelay(
        action.roadblockChoice && action.detourStartStep === undefined
          ? 0
          : Math.max(0, (Number(action.movementStartsAt) - multiplayer.serverNow()) / 1000)
      );
      setMoveTargets((previousTargets) => ({
        ...previousTargets,
        [action.teamId]: action.targetLeg,
      }));
      setCurrentChallenge(null);
      setState('moving');
      return;
    }

    setIsCarDriving(false);
    setMovingPieceId(gameplay.challengeStopData && !gameplay.challengeStopData.betaSourceStopId ? action?.teamId || null : null);
    setRemainingMoves(0);

    if (gameplay.phase === 'challenge') {
      setLastRoll(action?.value ?? null);
      const challengeStops = gameplay.challengeStopData
        ? [gameplay.challengeStopData]
        : routeModel.countryStops;
      const challengeStopIndex = gameplay.challengeStopData ? 0 : gameplay.challengeStop;
      const challenge = getChallengeForStop(
        challengeStopIndex,
        challengeStops,
        gameplay.challengeId
      );
      setCurrentChallenge({
        ...challenge,
        ...(Number.isFinite(Number(challenge.durationSeconds))
          ? {
              durationSeconds: resolveTimerSeconds(
                challenge.durationSeconds,
                roomRules.challengeTimerPace
              ),
            }
          : {}),
        ...(gameplay.challengeRound || {}),
        ...(gameplay.challengeStopData
          ? { markerPosition: gameplay.challengeStopData.position,
              betaSourceStopId: gameplay.challengeStopData.betaSourceStopId,
              isDetour: !gameplay.challengeStopData.betaSourceStopId }
          : {}),
      });
      setState('challenge');
      return;
    }

    setCurrentChallenge(null);
    setLastRoll(null);
    visualActionIdRef.current = null;
    setState(
      gameplay.phase === 'done'
        ? 'done'
        : gameplay.phase === STARTER_ROLL_PHASE
          ? STARTER_ROLL_PHASE
          : 'waiting'
    );
  }, [
    gamePieces,
    multiplayer.gameplay,
    multiplayerEnabled,
    roomRules.challengeTimerPace,
    routeModel,
  ]);

  useEffect(() => {
    const action = multiplayer.gameplay?.currentAction;
    if (!multiplayerEnabled || multiplayer.gameplay?.phase !== 'moving' || !action?.movementEndsAt) {
      return undefined;
    }

    const delay = Math.max(0, action.movementEndsAt - multiplayer.serverNow()) + 650;
    const timeout = setTimeout(() => {
      multiplayer.completeMovement(action.id).catch((error) => {
        console.log('Unable to finalize synchronized movement', error);
      });
    }, delay);

    return () => clearTimeout(timeout);
  }, [multiplayer.completeMovement, multiplayer.gameplay, multiplayer.serverNow, multiplayerEnabled]);

  const activePiece = gamePieces[activeTeamIndex] || gamePieces[0];
  const activeProgress = teamProgress[activePiece?.id] || { currentLeg: 0, isDone: false };

  useEffect(() => {
    const actionId = multiplayerEnabled
      ? multiplayer.gameplay?.currentAction?.id
      : (lastRoll === null ? null : `local:${localTurnNumber}:${lastRoll}`);
    if (!actionId || feedbackEventRef.current.dice === actionId) return;
    feedbackEventRef.current.dice = actionId;
    feedback.dice();
  }, [feedback, lastRoll, localTurnNumber, multiplayer.gameplay?.currentAction?.id, multiplayerEnabled]);

  useEffect(() => {
    if (state !== 'challenge' || !currentChallenge) return;
    const challengeKey = `${multiplayerEnabled ? multiplayer.gameplay?.turnNumber : localTurnNumber}:${currentChallenge.id}`;
    if (feedbackEventRef.current.challenge !== challengeKey) {
      feedbackEventRef.current.challenge = challengeKey;
      feedback.challenge();
    }
    if (currentChallenge.stage === 'result' && feedbackEventRef.current.result !== challengeKey) {
      feedbackEventRef.current.result = challengeKey;
      feedback.result();
    }
  }, [currentChallenge, feedback, localTurnNumber, multiplayer.gameplay?.turnNumber, multiplayerEnabled, state]);

  useEffect(() => {
    if (state !== 'moving') return;
    const actionId = multiplayerEnabled
      ? multiplayer.gameplay?.currentAction?.id
      : localPendingAction?.id;
    if (!actionId || feedbackEventRef.current.movement === actionId) return;
    feedbackEventRef.current.movement = actionId;
    feedback.movement();
  }, [feedback, localPendingAction?.id, multiplayer.gameplay?.currentAction?.id, multiplayerEnabled, state]);

  const createLocalChallenge = (
    stopIndex,
    pieceId,
    seed,
    { fromLeg = 0, currentTeamProgress = teamProgress, forceType = null } = {}
  ) => {
    const stop = routeStops[stopIndex];
    const players = getTeamPlayers(currentTeamMembers, pieceId);
    if (isPartyEvent(plannedScenario)
      || getBetaRequiredLanding(plannedScenario, routeStops, stopIndex, playedBetaStopIdsByTeamRef.current[pieceId])) {
      const landing = resolveLandingChallenge({
        betaScenario: plannedScenario, actionId: seed,
        current: { sessionId: localSessionIdRef.current, teamProgress: currentTeamProgress, usedChallengeKeys: usedChallengeKeysRef.current,
          usedMonumentIds: usedMonumentIdsRef.current, usedSizeRoundIds: usedSizeRoundIdsRef.current,
          usedPersonalQuestionIds: usedPersonalQuestionIdsRef.current, usedCountryWords: usedCountryWordsRef.current,
          targetCursors: targetCursorsRef.current,
          playedChristmasTypesByTeam: playedChristmasTypesByTeamRef.current,
          playedBetaStopIdsByTeam: playedBetaStopIdsByTeamRef.current, butlerTasks: localButlerTasksRef.current,
          butlerPlayed: localButlerPlayedRef.current },
        difficulty: gameData?.difficulty, monumentPool: getCachedMonumentPool(), players,
        teamMembers: currentTeamMembers,
        requiredTeamIds: gamePieces.map((piece) => piece.id), routeStops, startedAt: Date.now(),
        stopIndex, teamId: pieceId, fromLeg, timerPace: roomRules.challengeTimerPace,
        forceButler: forceType === DRINK_BUTLER_ID,
      });
      const history = landing.history;
      if (history.butlerTasks) {
        localButlerPlayedRef.current = true;
        storeLocalButlerTasks(history.butlerTasks);
      }
      if (history.playedBetaStopIdsByTeam) playedBetaStopIdsByTeamRef.current = history.playedBetaStopIdsByTeam;
      if (history.playedChristmasTypesByTeam) playedChristmasTypesByTeamRef.current = history.playedChristmasTypesByTeam;
      usedChallengeKeysRef.current = history.usedChallengeKeys;
      usedMonumentIdsRef.current = history.usedMonumentIds;
      usedSizeRoundIdsRef.current = history.usedSizeRoundIds;
      usedPersonalQuestionIdsRef.current = history.usedPersonalQuestionIds;
      if (history.usedCountryWords) usedCountryWordsRef.current = history.usedCountryWords;
      targetCursorsRef.current = history.targetCursors;
      const { challenge, challengeRound } = landing;
      return {
        ...challenge,
        ...(Number.isFinite(Number(challenge.durationSeconds))
          ? { durationSeconds: resolveTimerSeconds(challenge.durationSeconds, roomRules.challengeTimerPace) }
          : {}),
        ...challengeRound,
      };
    }
    const isRoadsideDuel = didTriggerRoadsideDuel({
      fromLeg,
      targetLeg: stopIndex,
      teamId: pieceId,
      teamProgress: currentTeamProgress,
    });
    const effectiveForceType = forceType || (isRoadsideDuel ? GEO_GUESSR_CHALLENGE_TYPE : null);
    const landingPlan = getBetaLandingPlan({
      betaScenario: getPlannedScenario(gameData),
      stop,
      stopIndex,
      teamId: pieceId,
    });
    const challengeId = getChallengeIdForStop(stop, seed, {
      teamPlayerCount: Math.max(players.length, 1),
      forceType: effectiveForceType,
      usedChallengeKeys: usedChallengeKeysRef.current,
      plannedChallengeId: landingPlan.plannedChallengeId,
    });
    const challenge = getChallengeForStop(stopIndex, routeStops, challengeId);
    const butler = isRoadsideDuel ? null : getButlerLanding({
      due: isMidGameStop(stopIndex, routeStops.length),
      butlerPlayed: localButlerPlayedRef.current,
      butlerTasks: localButlerTasksRef.current,
      challenge: forceType === DRINK_BUTLER_ID ? {} : challenge,
      force: forceType === DRINK_BUTLER_ID,
      isLastStop: stopIndex >= routeStops.length - 1,
      seed,
      sips: resolvePenaltySips(DRINK_BUTLER_CHALLENGE.penaltySips, gameData?.difficulty),
      teamId: pieceId,
      teamMembers: currentTeamMembers,
    });
    if (butler) {
      localButlerPlayedRef.current = true;
      storeLocalButlerTasks({ ...localButlerTasksRef.current, [pieceId]: butler.task });
      return { ...getChallengeForStop(stopIndex, routeStops, DRINK_BUTLER_ID), ...butler.challengeRound };
    }
    const plannedContent = landingPlan.getContent(challengeId);
    const challengeKey = getChallengeKey(stop, challengeId);
    if (challengeKey) {
      usedChallengeKeysRef.current = [...new Set([...usedChallengeKeysRef.current, challengeKey])];
    }

    if (challenge.type === GEO_GUESSR_CHALLENGE_TYPE) {
      const geoData = getGeoGuessrRound({
        challenge,
        isRoadsideDuel,
        monumentPool: getCachedMonumentPool(),
        requiredTeamIds: gamePieces.map((piece) => piece.id),
        seed,
        startedAt: Date.now(),
        stopCountryId: stop?.id || null,
        usedMonumentIds: usedMonumentIdsRef.current,
        difficulty: gameData?.difficulty,
        timerPace: roomRules.challengeTimerPace,
        plannedContent,
        reservedMonumentIds: landingPlan.reservedMonumentIds,
      });
      if (geoData) {
        usedMonumentIdsRef.current = geoData.nextUsedMonumentIds;
        return {
          ...challenge,
          ...geoData.round,
        };
      }
    }

    if (challenge.type === SIZE_IT_UP_CHALLENGE_TYPE) {
      const sizeData = getSizeItUpRound({
        challenge,
        difficulty: gameData?.difficulty,
        seed,
        startedAt: Date.now(),
        timerPace: roomRules.challengeTimerPace,
        usedRoundIds: usedSizeRoundIdsRef.current,
        plannedContent,
      });
      if (sizeData) {
        usedSizeRoundIdsRef.current = sizeData.nextUsedRoundIds;
        return {
          ...challenge,
          ...sizeData.round,
        };
      }
    }

    if (challenge.type === PERSONAL_MATCH_CHALLENGE_TYPE) {
      const selection = players.length >= 2
        ? selectTeamTargetPlayer({
            players,
            teamId: pieceId,
            role: challenge.targeting?.role || 'respondent',
            targetCursors: targetCursorsRef.current,
            sessionId: localSessionIdRef.current,
          })
        : null;
      const personalData = getPersonalMatchRound({
        challenge,
        difficulty: gameData?.difficulty,
        players,
        seed,
        targetCursor: selection?.targetCursor ?? 0,
        selectedPlayer: selection?.selectedPlayer || null,
        timerPace: roomRules.challengeTimerPace,
        usedQuestionIds: usedPersonalQuestionIdsRef.current,
        plannedContent,
      });
      if (personalData) {
        usedPersonalQuestionIdsRef.current = personalData.nextUsedQuestionIds;
        if (selection) targetCursorsRef.current = selection.nextTargetCursors;
        return {
          ...challenge,
          ...personalData.round,
        };
      }
    }

    const role = challenge.type === COUNTRY_WORD_CHALLENGE_TYPE
      ? (challenge.targeting?.role || 'describer')
      : challenge.targeting?.role;
    const selection = role && (challenge.type !== COUNTRY_WORD_CHALLENGE_TYPE || players.length >= 2)
      ? selectTeamTargetPlayer({
          players,
          teamId: pieceId,
          role,
          targetCursors: targetCursorsRef.current,
          sessionId: localSessionIdRef.current,
        })
      : null;
    const challengeRound = challenge.type === COUNTRY_WORD_CHALLENGE_TYPE
      ? getCountryWordRound(
          challenge,
          players,
          seed,
          gameData?.difficulty,
          roomRules.challengeTimerPace,
          selection?.targetCursor ?? 0,
          plannedContent,
          selection?.selectedPlayer || null
        )
      : role
        ? getTargetedChallengeRound(
            challenge,
            players,
            selection?.targetCursor ?? 0,
            gameData?.difficulty,
            selection?.selectedPlayer || null
          )
        : null;
    if (challengeRound && selection) {
      targetCursorsRef.current = selection.nextTargetCursors;
    }

    return {
      ...challenge,
      ...(Number.isFinite(Number(challenge.durationSeconds))
        ? {
            durationSeconds: resolveTimerSeconds(
              challenge.durationSeconds,
              roomRules.challengeTimerPace
            ),
          }
        : {}),
      ...(challengeRound || {}),
    };
  };

  const resetLocalGame = () => {
    const startWithStarterRoll = isChristmas && gamePieces.length >= 2;
    activeCarProgressRef.current = 0;
    usedMonumentIdsRef.current = [];
    usedSizeRoundIdsRef.current = [];
    usedPersonalQuestionIdsRef.current = [];
    usedCountryWordsRef.current = [];
    usedChallengeKeysRef.current = [];
    playedBetaStopIdsByTeamRef.current = {};
    playedChristmasTypesByTeamRef.current = {};
    targetCursorsRef.current = {};
    localSessionIdRef.current = createSessionId();
    localButlerTasksRef.current = {};
    localButlerPlayedRef.current = false;
    localActivityRoundRef.current = null;
    localOrdinaryResultRef.current = null;
    setLocalButlerTasks({});
    setLocalButlerResult(null);
    setLocalFinale(null);
    setLocalFinaleTeamId(null);
    setDevForceFinale(false);
    setLocalResultSignTurn(null);
    setLocalCardTimerTurn(null);
    setLocalStarterRoll(startWithStarterRoll
      ? createStarterRoll({ teamIds: gamePieces.map((piece) => piece.id) })
      : null);
    setState(startWithStarterRoll ? STARTER_ROLL_PHASE : 'waiting');
    setActiveTeamIndex(0);
    setLastRoll(null);
    setRemainingMoves(0);
    setMovingPieceId(null);
    setMoveStartDelay(0);
    setMoveStartLeg(0);
    setPassedLeg(0);
    setIsCarDriving(false);
    setMoveTargets({});
    setCurrentChallenge(null);
    setIsDevDrive(false);
    setRoadblocks([]);
    setLocalRoadblock(null);
    setLocalPendingAction(null);
    setLocalMovementPath(null);
    setLocalTurnNumber(1);
    localRoadblockHistoryRef.current = [];
    setTeamProgress(createInitialTeamProgress(gamePieces, currentTeamMembers));
  };

  const [localFinale, setLocalFinale] = useState(null);
  const [devForceFinale, setDevForceFinale] = useState(false);
  const minotaurFinale = multiplayerEnabled ? multiplayer.gameplay?.minotaurFinale : localFinale;
  const needsFinale = (
    isChristmas
    || Boolean(multiplayerEnabled && multiplayer.gameplay?.finaleForced)
    || devForceFinale
  ) && !minotaurFinale?.revealed;
  const [localFinaleTeamId, setLocalFinaleTeamId] = useState(null);
  const finaleTeamId = multiplayerEnabled ? multiplayer.localTeamId : (localFinaleTeamId || gamePieces[0]?.id);
  const handleFinaleAction = async (action) => {
    if (multiplayerEnabled) return multiplayer.updateMinotaurFinale(action);
    const snapshot = { phase: state, teamProgress, minotaurFinale: localFinale };
    const next = updateFinale(snapshot, action, finaleTeamId, Date.now(), currentTeamMembers);
    if (next === snapshot) return false;
    setLocalFinale(next.minotaurFinale);
    setTeamProgress(next.teamProgress);
    return true;
  };

  const handleRematch = async () => {
    setLocalFinale(null);
    setLocalFinaleTeamId(null);
    setDevForceFinale(false);
    if (multiplayerEnabled) {
      multiplayer.rematch().catch((error) => console.log('Unable to start rematch', error));
      return;
    }
    const nextStops = isBetaScenario(plannedScenario) || isPartyEvent(plannedScenario)
      ? routeStops
      : await getFreshRouteSnapshotForDuration(
          gameData?.duration || 'long',
          routeStops
        );
    setDevRouteStops(nextStops);
    setLocalRematch((previous) => ({
      number: (previous?.number ?? 0) + 1,
      signature: getOverviewRouteSignature(nextStops),
    }));
    resetLocalGame();
  };

  const returnHome = useCallback(() => {
    navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
  }, [navigation]);

  const handleLeaveGame = useCallback(() => {
    const hostMessage = multiplayerEnabled && multiplayer.isHost
      ? t('game.leave.hostMessage')
      : t('game.leave.playerMessage');
    Alert.alert(t('game.leave.title'), hostMessage, [
      { text: t('game.leave.stay'), style: 'cancel' },
      {
        text: t('game.leave.confirm'),
        style: 'destructive',
        onPress: async () => {
          if (multiplayerEnabled) await multiplayer.leaveGame().catch(() => {});
          returnHome();
        },
      },
    ]);
  }, [multiplayer, multiplayerEnabled, returnHome]);

  const handleTransferHost = useCallback(async (nextHostDeviceID) => {
    try {
      const transferred = await multiplayer.transferHost(nextHostDeviceID);
      if (!transferred) {
        Alert.alert(t('game.transferHost.title'), t('game.transferHost.leaderGone'));
      }
      return transferred;
    } catch (error) {
      console.log('Unable to transfer host', error);
      Alert.alert(t('game.transferHost.title'), t('game.checkConnection'));
      return false;
    }
  }, [multiplayer]);

  const handleReplaceLeader = useCallback(async (replacement) => {
    try {
      const replaced = await multiplayer.replaceTeamLeader(replacement);
      if (!replaced) {
        Alert.alert(t('game.replaceLeader.title'), t('game.replaceLeader.playerGone'));
      }
      return replaced;
    } catch (error) {
      console.log('Unable to replace team leader', error);
      Alert.alert(t('game.replaceLeader.title'), t('game.checkConnection'));
      return false;
    }
  }, [multiplayer]);

  const handleChallengeComplete = () => {
    if (multiplayerEnabled) {
      multiplayer.completeChallenge().catch((error) => {
        console.log('Unable to complete synchronized challenge', error);
      });
      return;
    }

    if (localRoadblock?.choice === 'detour' && localRoadblock.status === 'detourChallenge') {
      if (isChristmas && currentChallenge?.stage !== 'result') return;

      const activeProgressForDetour = teamProgress[activePiece.id] || {};
      const nextTeamProgress = {
        ...teamProgress,
        [activePiece.id]: {
          ...activeProgressForDetour,
          detour: {
            ...(activeProgressForDetour.detour || localRoadblock),
            status: 'pending',
          },
        },
      };
      const nextActiveTeamIndex = getNextActiveTeamIndex(
        gamePieces,
        nextTeamProgress,
        activeTeamIndex
      );
      setTeamProgress(nextTeamProgress);
      setCurrentChallenge(null);
      setLocalMovementPath(null);
      setLocalPendingAction(null);
      setLocalRoadblock(null);
      setMovingPieceId(null);
      setIsCarDriving(false);
      setLastRoll(null);
      if (nextActiveTeamIndex === null) {
        setState('done');
        return;
      }
      setActiveTeamIndex(nextActiveTeamIndex);
      setLocalTurnNumber((turn) => turn + 1);
      setState('waiting');
      return;
    }

    const stopIndex = teamProgress[activePiece.id]?.currentLeg;
    if (getBetaRequiredLanding(getPlannedScenario(gameData), routeStops, stopIndex, playedBetaStopIdsByTeamRef.current[activePiece.id])) {
      setCurrentChallenge(createLocalChallenge(stopIndex, activePiece.id, `local-required-${Date.now()}`, { fromLeg: stopIndex }));
      return;
    }
    const nextActiveTeamIndex = getNextActiveTeamIndex(gamePieces, teamProgress, activeTeamIndex);
    setCurrentChallenge(null);
    if (nextActiveTeamIndex === null) {
      setState('done');
      return;
    }
    setLastRoll(null);
    setActiveTeamIndex(nextActiveTeamIndex);
    setLocalTurnNumber((turn) => turn + 1);
    setState('waiting');
  };

  const handleCancelAutoAdvance = () => {
    if (multiplayerEnabled) {
      multiplayer.cancelAutoAdvance().catch((error) => {
        console.log('Unable to cancel synchronized auto-advance', error);
      });
      return;
    }
    setCurrentChallenge((challenge) => challenge
      ? { ...challenge, autoAdvanceCancelled: true }
      : challenge);
  };

  const localActivityRoundRef = useRef(null);
  const localOrdinaryResultRef = useRef(null);
  const handleChallengeAction = (action) => {
    if (multiplayerEnabled) {
      return multiplayer.updateChallenge(action).catch((error) => {
        console.log('Unable to update synchronized challenge', error);
        return false;
      });
    }

    if (!currentChallenge) return;
    const actionType = typeof action === 'object' && action !== null ? action.type : action;

    if (currentChallenge.type === QUIZ_CHALLENGE_TYPE || currentChallenge.type === PARTY_ACTIVITY_TYPE) {
      const roundId = currentChallenge.quizRoundId || currentChallenge.activityRoundId;
      const latest = localActivityRoundRef.current;
      const round = latest?.roundId === roundId ? latest.challenge : currentChallenge;
      const applyAction = currentChallenge.type === QUIZ_CHALLENGE_TYPE ? applyQuizAction : applyPartyActivityAction;
      const changes = applyAction({
        round, action, teamId: activePiece?.id, teamProgress, teamMembers: currentTeamMembers,
        teamIds: gamePieces.map(({ id }) => id), voterTeamId: action?.voterTeamId, now: Date.now(),
      });
      if (!changes) return false;
      localActivityRoundRef.current = { roundId, challenge: changes.challengeRound };
      setTeamProgress(changes.teamProgress);
      setCurrentChallenge(changes.challengeRound);
      return true;
    }

    if (currentChallenge.type === GEO_GUESSR_CHALLENGE_TYPE) {
      const requiredTeamIds = Array.isArray(currentChallenge.requiredTeamIds) && currentChallenge.requiredTeamIds.length
        ? currentChallenge.requiredTeamIds
        : gamePieces.map((piece) => piece.id);

      if (actionType === 'startPinning' && currentChallenge.stage === 'photo') {
        setCurrentChallenge({
          ...currentChallenge,
          stage: 'pinning',
          pinStartedAt: Date.now(),
          activePinTeamIndex: 0,
        });
        return;
      }

      if (actionType === 'submitPin' && currentChallenge.stage === 'pinning') {
        const currentPinIndex = Number(currentChallenge.activePinTeamIndex) || 0;
        const pinTeamId = action?.teamId || requiredTeamIds[currentPinIndex] || activePiece?.id;
        const pos = action?.position;
        if (!pinTeamId || !pos) return;

        const cleanPos = { x: Number(pos.x), y: Number(pos.y) };
        const nextGuesses = {
          ...(currentChallenge.guesses || {}),
          [pinTeamId]: {
            x: cleanPos.x,
            y: cleanPos.y,
            distanceKm: calculateBoardDistanceKm(cleanPos, currentChallenge.targetPosition),
            lockedAt: Date.now(),
          },
        };

        const nextPinIndex = currentPinIndex + 1;
        if (nextPinIndex < requiredTeamIds.length) {
          setCurrentChallenge({
            ...currentChallenge,
            guesses: nextGuesses,
            activePinTeamIndex: nextPinIndex,
            pinStartedAt: Date.now(),
          });
          return;
        }

        const evaluation = evaluateGeoGuessrGuesses({
          guesses: nextGuesses,
          requiredTeamIds,
          targetPosition: currentChallenge.targetPosition,
          seed: `local-eval-${Date.now()}`,
          autoFillMissing: true,
        });
        const pointsAwarded = Number(currentChallenge.successPoints) || 15;

        setTeamProgress((progress) => {
          const next = { ...progress };
          evaluation.winnerTeamIds.forEach((winnerId) => {
            const prev = next[winnerId] || {};
            const nextChallengePoints = (Number(prev.challengePoints) || 0) + pointsAwarded;
            next[winnerId] = {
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
              const prev = next[teamId] || {};
              const playerDrinks = createPlayerDrinkLedger(
                currentTeamMembers,
                teamId,
                prev.playerDrinks,
                prev.drinks
              );
              next[teamId] = {
                ...prev,
                playerDrinks: addDrinksToTeam(playerDrinks, penaltySips),
              };
              delete next[teamId].drinks;
            }
          });
          return next;
        });

        setCurrentChallenge({
          ...currentChallenge,
          stage: 'result',
          guesses: evaluation.guesses,
          winnerTeamIds: evaluation.winnerTeamIds,
          bestDistanceKm: evaluation.bestDistanceKm,
          pointsAwarded,
          drinkAwardId: `local:${localTurnNumber}:geo-penalty`,
          resultAt: Date.now(),
        });
        return;
      }

      if ((actionType === 'timeoutPinning' || actionType === 'finalizePinning') && currentChallenge.stage === 'pinning') {
        const evaluation = evaluateGeoGuessrGuesses({
          guesses: currentChallenge.guesses || {},
          requiredTeamIds,
          targetPosition: currentChallenge.targetPosition,
          seed: `local-eval-${Date.now()}`,
          autoFillMissing: true,
        });
        const pointsAwarded = Number(currentChallenge.successPoints) || 15;

        setTeamProgress((progress) => {
          const next = { ...progress };
          evaluation.winnerTeamIds.forEach((winnerId) => {
            const prev = next[winnerId] || {};
            const nextChallengePoints = (Number(prev.challengePoints) || 0) + pointsAwarded;
            next[winnerId] = {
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
              const prev = next[teamId] || {};
              const playerDrinks = createPlayerDrinkLedger(
                currentTeamMembers,
                teamId,
                prev.playerDrinks,
                prev.drinks
              );
              next[teamId] = {
                ...prev,
                playerDrinks: addDrinksToTeam(playerDrinks, penaltySips),
              };
              delete next[teamId].drinks;
            }
          });
          return next;
        });

        setCurrentChallenge({
          ...currentChallenge,
          stage: 'result',
          guesses: evaluation.guesses,
          winnerTeamIds: evaluation.winnerTeamIds,
          bestDistanceKm: evaluation.bestDistanceKm,
          pointsAwarded,
          drinkAwardId: `local:${localTurnNumber}:geo-penalty`,
          resultAt: Date.now(),
        });
      }
      return;
    }

    if (currentChallenge.type === SIZE_IT_UP_CHALLENGE_TYPE) {
      if (currentChallenge.stage !== 'playing') return;
      const deadline = Number(currentChallenge.startedAt)
        + (Number(currentChallenge.durationSeconds) || 30) * 1000;
      if (actionType !== 'timeoutSizeEstimate' && Date.now() >= deadline) return;
      if (actionType === 'updateSizeEstimate') {
        setCurrentChallenge({
          ...currentChallenge,
          estimatedRatio: clampSizeEstimate(action?.estimatedRatio),
          estimateUpdatedAt: Date.now(),
        });
        return;
      }
      if (!['submitSizeEstimate', 'timeoutSizeEstimate'].includes(actionType)) return;
      if (actionType === 'timeoutSizeEstimate') {
        if (Date.now() < deadline) return;
      }

      const evaluation = evaluateSizeEstimate({
        accuracyThresholdPercent: currentChallenge.accuracyThresholdPercent,
        estimatedRatio: Number.isFinite(Number(action?.estimatedRatio))
          ? Number(action.estimatedRatio)
          : currentChallenge.estimatedRatio,
        trueRatio: currentChallenge.trueRatio,
      });
      const resultActionId = `local:${localTurnNumber}:size-it-up`;
      const pointsAwarded = getOrdinaryChristmasPoints(plannedScenario, evaluation.passed, false);
      const drinkRule = evaluation.passed
        ? (currentChallenge.drinkRules?.success || 'none')
        : (currentChallenge.drinkRules?.failure || 'wholeTeam');
      setTeamProgress((progress) => awardChallengePoints(addDrinksByRule({
        amount: getResolvedPenaltySips(currentChallenge, gameData?.difficulty),
        rule: drinkRule,
        teamId: activePiece.id,
        teamMembers: currentTeamMembers,
        teamProgress: progress,
      }), activePiece.id, pointsAwarded));
      setCurrentChallenge({
        ...currentChallenge,
        stage: 'result',
        result: evaluation.passed ? 'passed' : 'failed',
        ...(pointsAwarded !== null ? { pointsAwarded } : {}),
        estimatedRatio: evaluation.estimatedRatio,
        errorPercent: evaluation.errorPercent,
        timedOut: actionType === 'timeoutSizeEstimate',
        resultActionId,
        drinkAwardId: drinkRule !== 'none' ? resultActionId : null,
        resultAt: Date.now(),
      });
      return;
    }

    if (currentChallenge.type === PERSONAL_MATCH_CHALLENGE_TYPE) {
      if (actionType === 'startPersonalAnswering' && currentChallenge.stage === 'handoff') {
        setCurrentChallenge({ ...currentChallenge, stage: 'answering' });
        return;
      }

      if (actionType === 'submitPersonalAnswer' && currentChallenge.stage === 'answering') {
        if (action?.answerIndex === null || action?.answerIndex === undefined) return;
        const selectedAnswerIndex = Number(action.answerIndex);
        if (!Number.isInteger(selectedAnswerIndex) || selectedAnswerIndex < 0 || selectedAnswerIndex > 3) return;
        setCurrentChallenge({
          ...currentChallenge,
          stage: 'returnPhone',
          selectedAnswerIndex,
        });
        return;
      }

      if (actionType === 'startPersonalGuessing' && currentChallenge.stage === 'returnPhone') {
        setCurrentChallenge({
          ...currentChallenge,
          stage: 'guessing',
          guessStartedAt: Date.now(),
        });
        return;
      }

      const isTimeout = actionType === 'timeoutPersonalGuess';
      if (!['submitPersonalGuess', 'timeoutPersonalGuess'].includes(actionType)
        || currentChallenge.stage !== 'guessing') return;
      const deadline = Number(currentChallenge.guessStartedAt)
        + (Number(currentChallenge.durationSeconds) || 25) * 1000;
      if (isTimeout ? (!deadline || Date.now() < deadline) : Date.now() >= deadline) return;

      if (!isTimeout && (action?.guessIndex === null || action?.guessIndex === undefined)) return;
      const teamGuessIndex = isTimeout ? null : Number(action.guessIndex);
      const evaluation = evaluatePersonalMatchGuess({
        selectedAnswerIndex: currentChallenge.selectedAnswerIndex,
        teamGuessIndex,
      });
      if (!evaluation.isValidAnswer || (!isTimeout && !evaluation.isValidGuess)) return;

      const pointsAwarded = evaluation.matched
        ? (Number(currentChallenge.successPoints) || 10)
        : 0;
      const resultActionId = `local:${localTurnNumber}:personal-match`;
      const drinkRule = evaluation.matched
        ? (currentChallenge.drinkRules?.success || 'target')
        : (currentChallenge.drinkRules?.failure || 'teamExceptTarget');
      setTeamProgress((progress) => {
        const current = progress[activePiece.id] || {};
        const challengePoints = (Number(current.challengePoints) || 0) + pointsAwarded;
        const withAward = addDrinksByRule({
          amount: getResolvedPenaltySips(currentChallenge, gameData?.difficulty),
          playerId: currentChallenge.selectedPlayerId,
          rule: drinkRule,
          teamId: activePiece.id,
          teamMembers: currentTeamMembers,
          teamProgress: progress,
        });
        const nextActiveProgress = withAward[activePiece.id] || current;
        return {
          ...withAward,
          [activePiece.id]: {
            ...nextActiveProgress,
            challengePoints,
            score: getTeamScore({
              challengePoints,
              currentLeg: current.currentLeg,
              finishPosition: current.finishPosition,
            }),
          },
        };
      });
      setCurrentChallenge({
        ...currentChallenge,
        stage: 'result',
        teamGuessIndex,
        result: evaluation.matched ? 'matched' : (isTimeout ? 'timeout' : 'missed'),
        pointsAwarded,
        resultActionId,
        drinkAwardId: resultActionId,
        resultAt: Date.now(),
      });
      return;
    }

    if (currentChallenge.type !== COUNTRY_WORD_CHALLENGE_TYPE) {
      const ordinaryResult = String(actionType || '').toLowerCase();
      if (!['completed', 'failed'].includes(ordinaryResult) || currentChallenge.stage !== 'playing') {
        return;
      }
      if (localOrdinaryResultRef.current === currentChallenge) return;
      localOrdinaryResultRef.current = currentChallenge;
      const succeeded = ordinaryResult === 'completed';
      const pointsAwarded = getOrdinaryChristmasPoints(plannedScenario, succeeded, currentChallenge.isDetour);
      const drinkRule = succeeded
        ? currentChallenge.drinkRules?.success
        : currentChallenge.drinkRules?.failure;
      setTeamProgress((progress) => awardChallengePoints(addDrinksByRule({
        amount: getResolvedPenaltySips(currentChallenge, gameData?.difficulty),
        playerId: currentChallenge.selectedPlayerId,
        rule: drinkRule,
        teamId: activePiece.id,
        teamMembers: currentTeamMembers,
        teamProgress: progress,
      }), activePiece.id, pointsAwarded));
      setCurrentChallenge({
        ...currentChallenge,
        stage: 'result',
        result: ordinaryResult,
        ...(pointsAwarded !== null ? { pointsAwarded } : {}),
        resultActionId: `local:${localTurnNumber}:${ordinaryResult}`,
        drinkAwardId: drinkRule && drinkRule !== 'none'
          ? `local:${localTurnNumber}:${ordinaryResult}`
          : null,
      });
      return;
    }

    if ((actionType === 'start' || actionType === 'ready') && (currentChallenge.stage === 'intro' || currentChallenge.stage === 'secret')) {
      const startedAt = Date.now();
      setCurrentChallenge({
        ...currentChallenge,
        stage: 'playing',
        startedAt,
        guessStartedAt: startedAt + COUNTRY_WORD_EXPLANATION_SECONDS * 1000,
      });
      return;
    }
    if (actionType === 'dismissInstructions' && currentChallenge.stage === 'playing') {
      const now = Date.now();
      if (Number(currentChallenge.guessStartedAt) > now) {
        setCurrentChallenge({ ...currentChallenge, guessStartedAt: now });
      }
      return;
    }
    if (!['guessed', 'failed', 'timeout'].includes(actionType) || currentChallenge.stage !== 'playing') {
      return;
    }
    const wordStart = Number(currentChallenge.guessStartedAt) || Number(currentChallenge.startedAt);
    const wordDeadline = wordStart
      + (Number(currentChallenge.durationSeconds) || 30) * 1000;
    if (actionType === 'timeout' ? Date.now() < wordDeadline : Date.now() >= wordDeadline) return;

    const guessed = actionType === 'guessed';
    const pointsAwarded = guessed ? (Number(currentChallenge.successPoints) || 10) : 0;
    const penaltySips = getResolvedPenaltySips(currentChallenge, gameData?.difficulty);
    if ((pointsAwarded || penaltySips) && activePiece?.id) {
      setTeamProgress((progress) => {
        const current = progress[activePiece.id] || {};
        const challengePoints = (Number(current.challengePoints) || 0) + pointsAwarded;
        const prevPlayerDrinks = createPlayerDrinkLedger(
          currentTeamMembers,
          activePiece.id,
          current.playerDrinks,
          current.drinks
        );
        const selectedPlayerId = currentChallenge.selectedPlayerId || getTeamPlayers(
          currentTeamMembers,
          activePiece.id
        ).find((player) => player.name === currentChallenge.selectedPlayerName)?.playerId;
        const withAward = addDrinksByRule({
          amount: penaltySips,
          playerId: selectedPlayerId,
          rule: guessed
            ? (currentChallenge.drinkRules?.success || 'teamExceptTarget')
            : (currentChallenge.drinkRules?.failure || 'target'),
          teamId: activePiece.id,
          teamMembers: currentTeamMembers,
          teamProgress: {
            ...progress,
            [activePiece.id]: {
              ...current,
              playerDrinks: prevPlayerDrinks,
            },
          },
        });
        const nextPlayerDrinks = withAward[activePiece.id]?.playerDrinks || prevPlayerDrinks;
        const { drinks: _legacyDrinks, ...currentWithoutLegacyTotal } = current;
        return {
          ...withAward,
          [activePiece.id]: {
            ...currentWithoutLegacyTotal,
            challengePoints,
            playerDrinks: nextPlayerDrinks,
            score: getTeamScore({
              challengePoints,
              currentLeg: current.currentLeg,
              finishPosition: current.finishPosition,
            }),
          },
        };
      });
    }

    setCurrentChallenge({
      ...currentChallenge,
      stage: 'result',
      result: guessed ? 'guessed' : actionType,
      pointsAwarded,
      resultActionId: `local:${localTurnNumber}:${actionType}`,
      drinkAwardId: penaltySips > 0 ? `local:${localTurnNumber}:${actionType}` : null,
      resultAt: Date.now(),
    });
  };

  const handleAdjustDrinks = useCallback(({ teamId, delta = 1, playerId = null } = {}) => {
    if (!teamId || !Number.isFinite(Number(delta)) || Number(delta) === 0) return;

    if (multiplayerEnabled) {
      multiplayer.adjustDrinks({ teamId, delta, playerId }).catch((error) => {
        console.log('Unable to synchronize drink adjustment', error);
      });
      return;
    }

    const safeDelta = Math.round(Number(delta));
    setTeamProgress((progress) => {
      const prevTeam = progress[teamId];
      if (!prevTeam) return progress;

      const prevPlayerDrinks = createPlayerDrinkLedger(
        currentTeamMembers,
        teamId,
        prevTeam.playerDrinks,
        prevTeam.drinks
      );
      const nextPlayerDrinks = playerId
        ? addDrinksToPlayer(prevPlayerDrinks, playerId, safeDelta)
        : addDrinksToTeam(prevPlayerDrinks, safeDelta);
      if (JSON.stringify(nextPlayerDrinks) === JSON.stringify(prevPlayerDrinks)) return progress;
      const { drinks: _legacyDrinks, ...teamWithoutLegacyTotal } = prevTeam;

      return {
        ...progress,
        [teamId]: {
          ...teamWithoutLegacyTotal,
          playerDrinks: nextPlayerDrinks,
        },
      };
    });
  }, [currentTeamMembers, multiplayer, multiplayerEnabled]);

  const handleDiceRollStart = (value) => {
    if (routeOverview.blocksRoll || pendingButlerTask) return;
    if (state === 'waiting' && (!multiplayerEnabled || (multiplayer.canControlTurn && multiplayer.isConnected))) {
      setState('rolling');
      if (hasSyncedThrow && Number.isFinite(Number(value))) {
        requestRoll(value, 'boardDice');
      }
    }
  };

  const startLocalRoll = (value = rollDice(), resultDisplayDelay = 0) => {
    if (!['waiting', 'rolling'].includes(state) || !activePiece || activeProgress.isDone) return;
    if (localButlerTasksRef.current[activePiece.id]) return;

    const safeValue = Math.max(1, Math.min(Math.round(Number(value) || 1), DICE_MAX_RESULT));
    const startLeg = activeProgress.currentLeg;
    const targetLeg = Math.min(startLeg + safeValue, routeModel.finalStopIndex);
    const action = {
      id: `local-roll-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: 'roll',
      teamId: activePiece.id,
      value: safeValue,
      fromLeg: startLeg,
      targetLeg,
      finalStopIndex: routeModel.finalStopIndex,
    };

    if (activeProgress.detour) {
      const detour = activeProgress.detour;
      const startStep = Number(detour.step) || 0;
      const finalStep = (detour.detourStops?.length || 0) + 1;
      const targetStep = Math.min(startStep + safeValue, finalStep);
      const movementPath = createRoadblockDetourSegment({
        event: detour,
        routeModel,
        step: startStep,
        targetStep,
      });
      if (!movementPath) return;
      const detourAction = {
        ...action,
        fromLeg: detour.fromLeg,
        targetLeg: detour.targetLeg,
        roadblockChoice: 'detour',
        detourStartStep: startStep,
        detourStep: targetStep,
        detourSegmentType: targetStep >= finalStep ? 'destination' : 'waypoint',
      };
      activeCarProgressRef.current = 0;
      setLastRoll(safeValue);
      setMoveStartLeg(detour.fromLeg);
      setPassedLeg(detour.fromLeg);
      setIsCarDriving(false);
      setRemainingMoves(targetStep - startStep);
      setMovingPieceId(activePiece.id);
      setMoveStartDelay(resultDisplayDelay);
      setMoveTargets((previousTargets) => ({
        ...previousTargets,
        [activePiece.id]: detour.targetLeg,
      }));
      setLocalMovementPath(movementPath);
      setLocalPendingAction(detourAction);
      setLocalRoadblock({
        ...detour,
        status: 'travelling',
        choice: 'detour',
        detourStep: targetStep,
      });
      setState('moving');
      return;
    }

    activeCarProgressRef.current = routeModel.stopProgress[startLeg] ?? 0;
    setLastRoll(safeValue);
    setMoveStartLeg(startLeg);
    setPassedLeg(startLeg);
    setIsCarDriving(false);
    setRemainingMoves(targetLeg - startLeg);
    setMovingPieceId(activePiece.id);
    setMoveStartDelay(resultDisplayDelay);
    setMoveTargets((previousTargets) => ({ ...previousTargets, [activePiece.id]: targetLeg }));
    setLocalMovementPath(null);

    const localGameplay = {
      activeTeamId: activePiece.id,
      teamProgress,
      turnNumber: localTurnNumber,
      roadblockHistory: localRoadblockHistoryRef.current,
    };
    if (!getBetaRequiredLanding(plannedScenario, routeStops, targetLeg, playedBetaStopIdsByTeamRef.current[activePiece.id])
      && (isChristmas || !isPartyEvent(plannedScenario))
      && shouldTriggerRoadblock({ action, gameplay: localGameplay, christmas: isChristmas })) {
      const event = createRoadblockEvent({
        action,
        christmas: isChristmas,
        gameplay: localGameplay,
        routeModel,
        timerPace: roomRules.challengeTimerPace,
        turnNumber: localTurnNumber,
      });
      if (!event) {
        setLocalPendingAction(null);
        setLocalRoadblock(null);
        setState('moving');
        return;
      }
      localRoadblockHistoryRef.current = [...localRoadblockHistoryRef.current, {
        id: event.id,
        teamId: event.teamId,
        turnNumber: event.turnNumber,
      }].slice(-8);
      const roadblockAction = { ...action, targetLeg: event.targetLeg };
      setRemainingMoves(event.targetLeg - startLeg);
      setMoveTargets((previousTargets) => ({
        ...previousTargets,
        [activePiece.id]: event.targetLeg,
      }));
      setMovingPieceId(null);
      setLocalPendingAction(roadblockAction);
      setLocalRoadblock(event);
      setState('roadblock');
      return;
    }

    setLocalPendingAction(null);
    setLocalRoadblock(null);
    setState('moving');
  };

  const startLocalRoadblockTest = () => {
    if (showOnboarding !== false) return 'Finish onboarding before testing a roadblock.';
    if (state !== 'waiting' || !activePiece) return 'Test a roadblock while waiting for the next roll.';
    if (activeProgress.detour) return 'Finish the active detour before testing another roadblock.';

    const currentLeg = activeProgress.currentLeg;
    const targetLeg = Math.min(currentLeg + 1, routeModel.finalStopIndex);
    if (activeProgress.isDone || targetLeg <= currentLeg) return 'Start a new route to test another roadblock.';
    const action = {
      id: `local-roadblock-test-${currentLeg}-${Date.now()}`,
      type: 'roll',
      teamId: activePiece.id,
      value: 1,
      fromLeg: currentLeg,
      targetLeg,
      finalStopIndex: routeModel.finalStopIndex,
    };
    const event = createRoadblockEvent({
      action,
      allowFallbackDetour: true,
      routeModel,
      timerPace: roomRules.challengeTimerPace,
      turnNumber: localTurnNumber,
    });
    if (!event) return 'No detour is available on this leg. Try from another stop.';

    activeCarProgressRef.current = routeModel.stopProgress[currentLeg] ?? 0;
    setLastRoll(action.value);
    setMoveStartLeg(currentLeg);
    setPassedLeg(currentLeg);
    setIsCarDriving(false);
    setRemainingMoves(1);
    setMovingPieceId(null);
    setMoveStartDelay(0);
    setMoveTargets((previous) => ({ ...previous, [activePiece.id]: action.targetLeg }));
    setLocalMovementPath(null);
    setLocalPendingAction(action);
    setLocalRoadblock(event);
    setState('roadblock');
    return null;
  };

  const handleRoadblockAction = (choice) => {
    if (multiplayerEnabled) {
      multiplayer.resolveRoadblock(choice).catch((error) => {
        console.log('Unable to resolve synchronized roadblock', error);
      });
      return;
    }

    if (!localRoadblock || !localPendingAction) return;
    if (choice === 'challenge' && localRoadblock.status === 'choice') {
      setLocalRoadblock({
        ...localRoadblock,
        status: 'challenge',
        challengeStartedAt: Date.now(),
      });
      return;
    }

    const resolvedAt = Date.now();
    const resolution = getRoadblockResolution(localRoadblock, choice, resolvedAt);
    if (!resolution) return;
    const nextTeamProgress = resolution === 'detour'
      ? {
          ...teamProgress,
          [localPendingAction.teamId]: {
            ...teamProgress[localPendingAction.teamId],
            detour: {
              ...localRoadblock,
              status: 'pending',
              choice: 'detour',
              step: 0,
              detourStep: 0,
              resolvedAt,
            },
          },
        }
      : teamProgress;
    const nextActiveTeamIndex = getNextActiveTeamIndex(
      gamePieces,
      nextTeamProgress,
      activeTeamIndex
    );
    setTeamProgress(nextTeamProgress);
    setLastRoll(null);
    setRemainingMoves(0);
    setMovingPieceId(null);
    setLocalMovementPath(null);
    setLocalPendingAction(null);
    setLocalRoadblock(null);
    if (nextActiveTeamIndex === null) {
      setState('done');
      return;
    }
    setActiveTeamIndex(nextActiveTeamIndex);
    setLocalTurnNumber((turn) => turn + 1);
    setState('waiting');
  };

  const butlerTasks = multiplayerEnabled ? multiplayer.gameplay?.butlerTasks : localButlerTasks;
  // The active team cannot roll while its butler still owes the verdict.
  const pendingButlerTask = getPendingButlerTask({ activeTeamId: activePiece?.id, butlerTasks, phase: state });
  const handleButlerVerdict = (succeeded) => {
    if (multiplayerEnabled) {
      return multiplayer.resolveButler(succeeded).catch((error) => {
        console.log('Unable to synchronize the butler verdict', error);
        return false;
      });
    }
    const verdict = applyButlerVerdict({
      butlerTasks: localButlerTasksRef.current,
      points: getButlerPoints(plannedScenario),
      resolvedAt: Date.now(),
      succeeded,
      teamId: activePiece?.id,
      teamMembers: currentTeamMembers,
      teamProgress,
    });
    if (!verdict) return false;
    storeLocalButlerTasks(verdict.butlerTasks);
    setTeamProgress(verdict.teamProgress);
    setLocalButlerResult(verdict.butlerResult);
    return true;
  };

  const requestRoll = async (value = rollDice(), inputMethod = 'shortcut') => {
    if (routeOverview.blocksRoll || pendingButlerTask) return;
    if (!multiplayerEnabled) {
      startLocalRoll(value, inputMethod === 'boardDice'
        ? (DICE_RESULT_DURATION + DICE_RESULT_EXIT_BUFFER) * getDiceTimingMultiplier(roomRules)
        : 0);
      return;
    }

    if (!multiplayer.canControlTurn || !multiplayer.isConnected) return;
    if (inputMethod === 'shortcut') setState('rolling');
    try {
      const committed = await multiplayer.submitRoll(value, inputMethod);
      if (!committed) setState('waiting');
    } catch (error) {
      console.log('Unable to synchronize dice roll', error);
      setState('waiting');
    }
  };

  const handleBoardDiceRoll = (value) => requestRoll(value, 'boardDice');
  const handleDriveStart = () => setIsCarDriving(true);

  const handleLegPass = (crossedLeg) => {
    const activeTarget = moveTargets[activePiece?.id] ?? activeProgress.currentLeg;
    setPassedLeg(crossedLeg);
    setRemainingMoves(Math.max(activeTarget - crossedLeg, 1));
  };

  const handleMoveComplete = (pieceId, landedLeg) => {
    const activeDevDrive = isDevDrive;
    const forcedChallengeType = devForceChallengeTypeRef.current;
    devForceChallengeTypeRef.current = null;
    if (isDevDrive) {
      setIsDevDrive(false);
    }

    if (multiplayerEnabled) {
      setIsCarDriving(false);
      const action = multiplayer.gameplay?.currentAction;
      const actionId = action?.id;
      multiplayer.completeMovement(actionId).then((committed) => {
        if (!committed && actionId) {
          const remainingMs = Math.max(
            50,
            (Number(action?.movementEndsAt) || 0) - multiplayer.serverNow() + 50
          );
          setTimeout(() => {
            multiplayer.completeMovement(actionId).catch(() => {});
          }, remainingMs);
        }
      }).catch((error) => {
        console.log('Unable to complete synchronized movement', error);
      });
      return;
    }

    const isLocalDetourWaypoint = localRoadblock?.choice === 'detour'
      && localRoadblock.status === 'travelling'
      && localPendingAction?.detourSegmentType === 'waypoint';

    if (isLocalDetourWaypoint) {
      const detourStep = Number(localPendingAction.detourStep) || 0;
      const stop = localRoadblock.detourStops?.[detourStep - 1];
      if (!stop) return;
      const detourPlayers = getTeamPlayers(currentTeamMembers, pieceId);
      const challengeId = getChallengeIdForStop(stop, `detour:${localTurnNumber}:${pieceId}`, {
        teamPlayerCount: Math.max(detourPlayers.length, 1),
        usedChallengeKeys: usedChallengeKeysRef.current,
      });
      const challengeKey = getChallengeKey(stop, challengeId);
      if (challengeKey) {
        usedChallengeKeysRef.current = [...new Set([...usedChallengeKeysRef.current, challengeKey])];
      }
      const rawDetourChallenge = getChallengeForStop(0, [stop], challengeId);
      const detourChallenge = isChristmas || isPartyEvent(plannedScenario)
        ? withPartyRules(rawDetourChallenge)
        : rawDetourChallenge;
      const targetRole = detourChallenge.type === COUNTRY_WORD_CHALLENGE_TYPE
        ? (detourChallenge.targeting?.role || 'describer')
        : detourChallenge.targeting?.role;
      const selection = targetRole
        ? selectTeamTargetPlayer({
            players: detourPlayers,
            teamId: pieceId,
            role: targetRole,
            targetCursors: targetCursorsRef.current,
            sessionId: localSessionIdRef.current,
          })
        : null;
      const detourRound = detourChallenge.type === COUNTRY_WORD_CHALLENGE_TYPE
        ? getCountryWordRound(
            detourChallenge,
            detourPlayers,
            `detour:${localTurnNumber}:${pieceId}`,
            gameData?.difficulty,
            roomRules.challengeTimerPace,
            selection?.targetCursor ?? 0,
            null,
            selection?.selectedPlayer || null
          )
        : targetRole
          ? getTargetedChallengeRound(
            detourChallenge,
            detourPlayers,
            selection?.targetCursor ?? 0,
            gameData?.difficulty,
            selection?.selectedPlayer || null
          )
          : null;
      if (detourRound && selection) {
        targetCursorsRef.current = selection.nextTargetCursors;
      }
      const previousProgress = teamProgress[pieceId] || {};
      setTeamProgress({
        ...teamProgress,
        [pieceId]: {
          ...previousProgress,
          detour: {
            ...(previousProgress.detour || localRoadblock),
            status: 'challenge',
            step: detourStep,
            detourStep,
          },
        },
      });
      setIsCarDriving(false);
      setRemainingMoves(0);
      setLocalRoadblock({ ...localRoadblock, status: 'detourChallenge', detourStep });
      setCurrentChallenge({
        ...detourChallenge,
        ...(detourRound || (isChristmas
          ? {
            stage: 'playing',
            resolvedPenaltySips: getResolvedPenaltySips(detourChallenge, gameData?.difficulty),
            drinkRules: { ...detourChallenge.drinkRules },
          }
          : {})),
        markerPosition: stop.position,
        isDetour: true,
      });
      setState('challenge');
      return;
    }

    const hasFinishedRoute = landedLeg >= routeModel.finalStopIndex;
    const completedRoadblock = Boolean(localPendingAction?.roadblockChoice);
    const isChristmasDetourArrival = isChristmas && localPendingAction?.detourSegmentType === 'destination';
    const finishPosition = hasFinishedRoute ? getFinishPosition(teamProgress) : null;
    const previousProgress = teamProgress[pieceId] || {};
    const { detour: _completedDetour, ...progressWithoutDetour } = previousProgress;
    const challengePoints = Number(previousProgress.challengePoints) || 0;
    const nextTeamProgress = {
      ...teamProgress,
      [pieceId]: {
        ...(localPendingAction?.roadblockChoice === 'detour'
          ? progressWithoutDetour
          : previousProgress),
        currentLeg: hasFinishedRoute ? routeModel.finalStopIndex : landedLeg,
        isDone: hasFinishedRoute,
        challengePoints,
        score: getTeamScore({ challengePoints, currentLeg: landedLeg, finishPosition }),
        finishPosition,
      },
    };
    setTeamProgress(nextTeamProgress);
    setIsCarDriving(false);
    setMovingPieceId(null);
    setRemainingMoves(0);
    setLocalMovementPath(null);
    setLocalPendingAction(null);
    setLocalRoadblock(null);

    const nextActiveTeamIndex = getNextActiveTeamIndex(gamePieces, nextTeamProgress, activeTeamIndex);
    const requiredLanding = getBetaRequiredLanding(getPlannedScenario(gameData), routeStops, landedLeg, playedBetaStopIdsByTeamRef.current[pieceId]);
    const detourActivity = completedRoadblock && hasPartyActivityLanding(plannedScenario, routeStops, landedLeg, pieceId, previousProgress);
    const finishAssignment = hasFinishedRoute && hasFinishAssignment(plannedScenario, routeStops[routeModel.finalStopIndex], pieceId);
    if ((hasFinishedRoute || (completedRoadblock && !isChristmasDetourArrival))
      && !requiredLanding && !detourActivity && !finishAssignment && !activeDevDrive) {
      if (nextActiveTeamIndex === null) {
        setState('done');
        return;
      }
      setLastRoll(null);
      setActiveTeamIndex(nextActiveTeamIndex);
      setLocalTurnNumber((turn) => turn + 1);
      setState('waiting');
      return;
    }

    const challengeSeed = `local-${Date.now()}-${Math.random()}`;
    setCurrentChallenge({
      ...createLocalChallenge(landedLeg, pieceId, challengeSeed, {
        fromLeg: moveStartLeg,
        currentTeamProgress: teamProgress,
        forceType: forcedChallengeType,
      }),
      ...(isChristmasDetourArrival ? { isChristmasDetourArrival } : {}),
    });
    setState('challenge');
  };

  const startDevDriveToStop = (stopIndex, forceType = null) => {
    if (multiplayerEnabled) return;

    const currentActivePiece = gamePieces[activeTeamIndex] || gamePieces[0];
    if (!currentActivePiece) return;

    const targetLeg = Math.min(Math.max(1, stopIndex), routeModel.finalStopIndex);
    const currentProgress = teamProgress[currentActivePiece.id] || { currentLeg: 0, isDone: false };
    const currentLeg = currentProgress.currentLeg ?? 0;

    const startLeg = currentLeg < targetLeg ? currentLeg : Math.max(0, targetLeg - 1);

    if (startLeg === targetLeg) {
      setIsDevDrive(false);
      devForceChallengeTypeRef.current = null;
      const challengeSeed = `dev-${Date.now()}-${Math.random()}`;
      setCurrentChallenge(
        createLocalChallenge(targetLeg, currentActivePiece.id, challengeSeed, {
          fromLeg: startLeg,
          currentTeamProgress: teamProgress,
          forceType,
        })
      );
      setState('challenge');
      return;
    }

    devForceChallengeTypeRef.current = forceType;
    setIsDevDrive(true);

    setTeamProgress((previous) => ({
      ...previous,
      [currentActivePiece.id]: {
        ...(previous[currentActivePiece.id] || {}),
        currentLeg: startLeg,
        isDone: false,
      },
    }));

    activeCarProgressRef.current = routeModel.stopProgress[startLeg] ?? 0;
    setLastRoll(targetLeg - startLeg);
    setMoveStartLeg(startLeg);
    setPassedLeg(startLeg);
    setIsCarDriving(false);
    setRemainingMoves(targetLeg - startLeg);
    setMovingPieceId(currentActivePiece.id);
    setMoveStartDelay(0);
    setMoveTargets((previousTargets) => ({
      ...previousTargets,
      [currentActivePiece.id]: targetLeg,
    }));
    setCurrentChallenge(null);
    setState('moving');
  };

  const handleSkipChallenge = () => {
    if (multiplayerEnabled) {
      if (multiplayer.gameplay?.phase === 'challenge') {
        multiplayer.completeChallenge({ force: true }).catch((error) => {
          console.log('Unable to skip synchronized challenge', error);
        });
        return;
      }
      if (
        multiplayer.gameplay?.phase === 'roadblock'
        && multiplayer.gameplay?.roadblock?.status === 'challenge'
      ) {
        multiplayer.resolveRoadblock('completed').catch((error) => {
          console.log('Unable to skip synchronized roadblock challenge', error);
        });
        return;
      }
      return;
    }

    if (state === 'challenge' || currentChallenge) {
      handleChallengeComplete();
      return;
    }
    if (state === 'roadblock' && localRoadblock?.status === 'challenge') {
      handleRoadblockAction('completed');
    }
  };

  const launchDevMinotaurFinale = () => {
    if (multiplayerEnabled) {
      if (!multiplayer.isHost) return 'Only the host can jump a live room to the Minotaur Finale.';
      if (!multiplayer.isConnected) return 'Wait for the room to reconnect before jumping to the finale.';
      multiplayer.jumpToMinotaurFinale().catch((error) => {
        console.log('Unable to jump live room to Minotaur Finale', error);
      });
      return null;
    }

    const finalStopIndex = routeModel.finalStopIndex;
    setLocalStarterRoll(null);
    setCurrentChallenge(null);
    setLocalRoadblock(null);
    setLocalPendingAction(null);
    setLocalMovementPath(null);
    setMovingPieceId(null);
    setIsCarDriving(false);
    setRemainingMoves(0);
    setLocalFinale(null);
    setLocalFinaleTeamId(gamePieces[0]?.id || null);
    setDevForceFinale(true);
    setTeamProgress((previous) => Object.fromEntries(gamePieces.map((piece, index) => {
      const progress = previous[piece.id] || {};
      const challengePoints = Number(progress.challengePoints) || 30;
      const finishPosition = index + 1;
      const playerDrinks = createPlayerDrinkLedger(
        currentTeamMembers,
        piece.id,
        progress.playerDrinks,
        progress.drinks
      );
      const { detour: _detour, drinks: _legacyDrinks, ...rest } = progress;
      return [piece.id, {
        ...rest,
        currentLeg: finalStopIndex,
        isDone: true,
        challengePoints,
        finishPosition,
        score: getTeamScore({ challengePoints, currentLeg: finalStopIndex, finishPosition }),
        playerDrinks,
      }];
    })));
    setState('done');
    return null;
  };

  const stableDevDriveToStop = useLatestCallback(startDevDriveToStop);
  const stableRoadblockTest = useLatestCallback(startLocalRoadblockTest);
  const stableLaunchMinotaurFinale = useLatestCallback(launchDevMinotaurFinale);
  const initialRoadblockTestStarted = useRef(false);
  const shouldStartRoadblockTest = route?.params?.devRoadblockTest && gameID === 'DEV-INSTANT';
  useEffect(() => {
    if (!shouldStartRoadblockTest || showOnboarding !== false || initialRoadblockTestStarted.current) return;
    initialRoadblockTestStarted.current = true;
    stableRoadblockTest();
  }, [shouldStartRoadblockTest, showOnboarding, stableRoadblockTest]);

  const initialMinotaurFinaleStarted = useRef(false);
  const shouldStartMinotaurFinale = route?.params?.devMinotaurFinale && gameID === 'DEV-INSTANT';
  useEffect(() => {
    if (!shouldStartMinotaurFinale || initialMinotaurFinaleStarted.current) return;
    initialMinotaurFinaleStarted.current = true;
    setShowOnboarding(false);
    stableLaunchMinotaurFinale();
  }, [shouldStartMinotaurFinale, stableLaunchMinotaurFinale]);

  const requestRollRef = useRef(requestRoll);
  requestRollRef.current = requestRoll;
  const handleRestartRef = useRef(handleRematch);
  handleRestartRef.current = handleRematch;
  const handleSkipChallengeRef = useRef(handleSkipChallenge);
  handleSkipChallengeRef.current = handleSkipChallenge;
  const activeProgressRef = useRef(activeProgress);
  activeProgressRef.current = activeProgress;
  const routeModelRef = useRef(routeModel);
  routeModelRef.current = routeModel;

  useEffect(() => {
    if (Platform.OS !== 'web' || multiplayerEnabled
      || isBetaScenario(plannedScenario) || isPartyEvent(plannedScenario)) {
      return undefined;
    }
    return subscribeCountryStops(
      (authoredStops) => {
        setDevRouteStops((currentStops) => {
          if (currentStops?.length >= 2) {
            return mergeRouteStopsWithCatalogue(currentStops, authoredStops);
          }
          if (gameData?.routeStops) {
            return mergeRouteStopsWithCatalogue(
              resolveGameRouteStops(gameData),
              authoredStops
            );
          }
          return getStopsForDuration(authoredStops, gameData?.duration || 'long');
        });
      },
      (error) => {
        console.warn('Unable to subscribe to authored country stops:', error);
      }
    );
  }, [gameData?.duration, gameData?.routeStops, multiplayerEnabled, plannedScenario]);

  useEffect(() => {
    const unsubRoll = devEventBus.on('dev:forceRoll', ({ value }) => {
      requestRollRef.current?.(value, 'shortcut');
    });
    const unsubChallenge = devEventBus.on('dev:testChallenge', ({ stopIndex, forceType }) => {
      if (multiplayerEnabled) return;
      stableDevDriveToStop(stopIndex, forceType || null);
    });
    const unsubSkipChallenge = devEventBus.on('dev:skipChallenge', () => {
      handleSkipChallengeRef.current?.();
    });
    // Local games only: ends the game with sample scores, so the podium can be checked without playing a route.
    const unsubShowPodium = devEventBus.on('dev:showPodium', () => {
      if (multiplayerEnabled) return;
      const finalStopIndex = routeModelRef.current.finalStopIndex;
      setLocalStarterRoll(null);
      setCurrentChallenge(null);
      setDevForceFinale(false);
      setLocalFinale(isChristmas ? { revealed: true } : null);
      setTeamProgress((previous) => Object.fromEntries(Object.entries(previous).map(([teamId, progress], index) => {
        const challengePoints = Number(progress.challengePoints) || (30 - index * 10);
        const finishPosition = index + 1;
        return [teamId, {
          ...progress,
          currentLeg: finalStopIndex,
          isDone: true,
          challengePoints,
          finishPosition,
          score: getTeamScore({ challengePoints, currentLeg: finalStopIndex, finishPosition }),
        }];
      })));
      setState('done');
    });
    const unsubLaunchMinotaurFinale = devEventBus.on('dev:launchMinotaurFinale', ({ onResult } = {}) => {
      if (!navigation.isFocused()) return;
      const message = stableLaunchMinotaurFinale();
      onResult?.(message);
    });
    const unsubSpawnRoadblock = devEventBus.on('dev:spawnRoadblock', (data = {}) => {
      const activeModel = routeModelRef.current;
      const currentLeg = activeProgressRef.current?.currentLeg ?? 0;
      const leg = data.legIndex ?? Math.min(currentLeg + 1, activeModel.finalStopIndex);
      const newRoadblock = createRoadblockOnRoute(activeModel, leg, data.progressAlongLeg ?? 0.5, data);
      setRoadblocks((prev) => {
        const filtered = prev.filter((r) => r.id !== newRoadblock.id);
        return [...filtered, newRoadblock];
      });
    });
    const unsubTestRoadblock = devEventBus.on('dev:testRoadblock', ({ onResult } = {}) => {
      if (multiplayerEnabled || !navigation.isFocused()) return;
      const message = stableRoadblockTest();
      onResult?.(message);
    });
    const unsubClearRoadblocks = devEventBus.on('dev:clearRoadblocks', () => {
      setRoadblocks([]);
    });
    const unsubToggleRoadblock = devEventBus.on('dev:toggleRoadblock', (data = {}) => {
      const activeModel = routeModelRef.current;
      const currentLeg = activeProgressRef.current?.currentLeg ?? 0;
      const leg = data.legIndex ?? Math.min(currentLeg + 1, activeModel.finalStopIndex);
      const targetId = `roadblock-leg-${leg}`;
      setRoadblocks((prev) => {
        const exists = prev.some((r) => r.id === targetId);
        if (exists) {
          return prev.filter((r) => r.id !== targetId);
        }
        return [...prev, createRoadblockOnRoute(activeModel, leg, data.progressAlongLeg ?? 0.5, data)];
      });
    });
    const unsubPlacement = devEventBus.on('dev:beginCountryPlacement', (request) => {
      if (Platform.OS !== 'web' || multiplayerEnabled) return;
      setDevRouteStops((current) => {
        if (current?.length >= 2 && request.countryStops?.length >= 2) {
          const currentById = new Map(current.map((stop) => [stop.id, stop]));
          return request.countryStops.map((stop) => {
            const existing = currentById.get(stop.id);
            if (existing && (Number(existing.updatedAt) || 0) >= (Number(stop.updatedAt) || 0)) {
              return existing;
            }
            return stop;
          });
        }
        return request.countryStops || current || null;
      });
      setPlacementRequest(request);
      setPlacementPosition(null);
    });
    const unsubRestart = devEventBus.on('dev:restart', () => {
      setRoadblocks([]);
      handleRestartRef.current?.();
    });
    return () => {
      unsubRoll();
      unsubChallenge();
      unsubSkipChallenge();
      unsubShowPodium();
      unsubLaunchMinotaurFinale();
      unsubSpawnRoadblock();
      unsubTestRoadblock();
      unsubClearRoadblocks();
      unsubToggleRoadblock();
      unsubPlacement();
      unsubRestart();
    };
  }, [isChristmas, multiplayerEnabled, navigation, routeStops, stableDevDriveToStop, stableLaunchMinotaurFinale, stableRoadblockTest]);

  const handleMapPointSelected = async (point) => {
    if (!placementRequest || !point) return;
    const position = {
      x: Number(point.x.toFixed(2)),
      y: Number(point.y.toFixed(2)),
    };
    if (placementRequest.mode === 'move' && placementRequest.stop?.id) {
      const stopId = placementRequest.stop.id;
      const updatedAt = Date.now();
      setDevRouteStops((current) => {
        const baseStops = current?.length >= 2 ? current : routeStops;
        return baseStops.map((stop) => (
          stop.id === stopId
            ? { ...stop, position, positionVersion: COUNTRY_POSITION_VERSION, updatedAt }
            : stop
        ));
      });
      setPlacementRequest(null);
      try {
        await updateCountryStop(stopId, { position, positionVersion: COUNTRY_POSITION_VERSION, updatedAt });
      } catch (saveError) {
        console.warn('Unable to persist updated country stop position:', saveError);
      }
      return;
    }
    setPlacementPosition(position);
  };

  const stableDiceRollStart = useLatestCallback(handleDiceRollStart);
  const stableBoardDiceRoll = useLatestCallback(handleBoardDiceRoll);
  const stableDriveStart = useLatestCallback(handleDriveStart);
  const stableLegPass = useLatestCallback(handleLegPass);
  const stableMoveComplete = useLatestCallback(handleMoveComplete);
  const activeDetour = teamProgress[activePiece?.id]?.detour || null;
  const roadblockEvent = (multiplayerEnabled ? multiplayer.gameplay?.roadblock : localRoadblock)
    || activeDetour;
  useEffect(() => {
    if (state !== 'roadblock' || !roadblockEvent?.id) return;
    const eventKey = `${roadblockEvent.id}:${roadblockEvent.status || 'choice'}`;
    if (feedbackEventRef.current.roadblock === eventKey) return;
    feedbackEventRef.current.roadblock = eventKey;
    feedback.roadblock();
  }, [feedback, roadblockEvent?.id, roadblockEvent?.status, state]);

  const movementPath = multiplayerEnabled
    ? multiplayer.gameplay?.currentAction?.movementPath
    : localMovementPath;
  const movementRouteModel = useMemo(
    () => movementPath?.stops?.length >= 2 ? createRoadblockRouteModel(movementPath) : null,
    [movementPath]
  );
  const detourRouteModels = useMemo(() => Object.fromEntries(
    Object.entries(teamProgress).flatMap(([teamId, progressEntry]) => {
      const detour = progressEntry?.detour;
      if (!detour?.detourStops?.length) return [];
      const path = createRoadblockMovementPath({ event: detour, routeModel, type: 'detour' });
      return path?.stops?.length >= 2
        ? [[teamId, createRoadblockRouteModel(path)]]
        : [];
    })
  ), [routeModel, teamProgress]);
  const detourPreviewPath = useMemo(() => (
    roadblockEvent?.detourStops?.length
      ? createRoadblockMovementPath({ event: roadblockEvent, routeModel, type: 'detour' })
      : null
  ), [roadblockEvent, routeModel]);
  const detourPreviewModel = useMemo(
    () => detourPreviewPath?.stops?.length >= 2 ? createRoadblockRouteModel(detourPreviewPath) : null,
    [detourPreviewPath]
  );
  const liveRoadblock = useMemo(() => (
    roadblockEvent && roadblockEvent.choice !== 'challenge'
      ? createRoadblockOnRoute(
          routeModel,
          roadblockEvent.obstacleLeg || Math.min(roadblockEvent.fromLeg + 1, roadblockEvent.targetLeg),
          roadblockEvent.progressAlongLeg ?? 0.48,
          {
            id: roadblockEvent.id,
            detourDirection: getDetourDirection({ event: roadblockEvent, routeModel }),
          }
        )
      : null
  ), [roadblockEvent, routeModel]);
  const isDetourActive = Boolean(
    roadblockEvent && (
      state === 'roadblock' ||
      roadblockEvent.choice === 'detour' ||
      roadblockEvent.status === 'travelling' ||
      roadblockEvent.status === 'detourChallenge'
    )
  );
  const detourStep = Number(roadblockEvent?.detourStep) || 0;
  const activeMovementAction = multiplayerEnabled
    ? multiplayer.gameplay?.currentAction
    : localPendingAction;
  const detourCurrentLeg = state === 'roadblock'
    ? 0
    : state === 'moving'
      ? (Number(activeMovementAction?.detourStartStep) || 0)
      : detourStep;
  const detourTargetLeg = state === 'roadblock'
    ? 1
    : state === 'moving'
      ? detourStep
      : Math.min(detourStep + 1, (detourPreviewModel?.finalStopIndex ?? 3));
  const visibleRoadblocks = useMemo(
    () => liveRoadblock ? [...roadblocks.filter((item) => item.id !== liveRoadblock.id), liveRoadblock] : roadblocks,
    [liveRoadblock, roadblocks]
  );
  const focusedPiece = activePiece || getFocusedPiece(gamePieces, teamProgress);
  const focusedProgress = teamProgress[focusedPiece?.id] || { currentLeg: 0, isDone: false };
  const currentLeg = focusedProgress.currentLeg;
  const moveTargetLeg = state === 'moving'
    ? (moveTargets[activePiece?.id] ?? currentLeg)
    : null;
  const pathRevealDuration = isDevDrive
    ? 0.25
    : getPathRevealDuration(
        movementRouteModel
          ? 1
          : (moveTargetLeg !== null ? Math.max(0, moveTargetLeg - moveStartLeg) : 0)
      ) * getDiceTimingMultiplier(roomRules);
  const cameraMode = localSettings.cameraFollow && state === 'moving' && isCarDriving
    ? 'follow'
    : 'done';
  const parkAtMovementEnd = state === 'challenge'
    && roadblockEvent?.choice === 'detour'
    && roadblockEvent.status === 'detourChallenge';
  const targetRef = pieceRefs.current[focusedPiece?.id];
  const hudCurrentLeg = state === 'moving' ? passedLeg : currentLeg;
  const fromName = routeModel.stopNames[hudCurrentLeg];
  const toName = routeModel.stopNames[Math.min(
    state === 'moving' && moveTargetLeg !== null ? moveTargetLeg : hudCurrentLeg + 1,
    routeModel.stopNames.length - 1
  )];
  const progress = `${currentLeg + 1} / ${routeModel.finalStopIndex + 1}`;
  const partyActions = useParty({
    enabled: isPartyRoom, gameID, gameplay: multiplayer.gameplay,
    isHost: multiplayer.isHost, teamMembers: currentTeamMembers,
  });
  const party = isPartyRoom ? multiplayer.gameplay?.party : null;
  const gift = party?.gift || null;
  const replayThrow = hasSyncedThrow || isPartyTv;
  const hostThrow = useHostThrow(replayThrow ? multiplayer.gameplay?.currentAction : null, multiplayer.serverNow);
  const isThrowInProgress = hostThrow || (hasSyncedThrow && state === 'rolling');
  const turnNumber = multiplayer.gameplay?.turnNumber;
  const betResult = party?.betResult && party.betResult.turnNumber === turnNumber && state === 'challenge'
    ? party.betResult.bets || []
    : null;
  const getLabel = (teamId) => gamePieces.find((piece) => piece.id === teamId)?.label || teamId;
  // Real player names are never translated; only the stored stand-in for a missing performer is.
  const getPlayerName = (name) => (name === UNKNOWN_PERFORMER_NAME ? tc(name) : name);
  const getRoleLabel = (role) => (CHALLENGE_TARGET_ROLES.includes(role) ? t(`game.roles.${role}`) : role);
  const isQuizChallenge = currentChallenge?.type === QUIZ_CHALLENGE_TYPE;
  const usesResultSign = isPartyRoom || isChristmas;
  const verdict = state === 'challenge' && (usesResultSign || isQuizChallenge)
    ? getResultVerdict(currentChallenge, getLabel)
    : null;
  const hasVerdict = verdict !== null;
  const ownBet = multiplayer.gameplay?.bets?.[multiplayer.localTeamId];
  const hasOwnBet = ownBet?.turnNumber === turnNumber;
  // Waiting teams get the betting panel except while they participate (and during Synchroon-Slok once the timer starts).
  const showBetPanel = isPartyRoom && !route?.params?.tv && state === 'challenge' && multiplayer.isTeamLeader
    && multiplayer.localTeamId !== activePiece?.id
    && !hasVerdict
    && currentChallenge?.type !== GEO_GUESSR_CHALLENGE_TYPE
    && (currentChallenge?.activityKind !== SYNCHRONIZED_SIP || currentChallenge?.stage === 'ready')
    && (hasOwnBet || canBet(multiplayer.gameplay, multiplayer.localTeamId));
  // Cards that reveal an answer keep it on the table until the active team taps Show Result.
  const revealsAnswer = revealsOnCard(currentChallenge);
  const resultSignUnlocked = multiplayerEnabled
    ? multiplayer.gameplay?.resultSignTurn === turnNumber
    : localResultSignTurn === localTurnNumber;
  const showResultSign = hasVerdict && (!revealsAnswer || resultSignUnlocked);
  const betTeams = gamePieces
    .filter((piece) => multiplayer.gameplay?.bets?.[piece.id]?.turnNumber === turnNumber)
    .map((piece) => piece.label);
  const introPending = isPartyRoom && Boolean(multiplayer.gameplay) && !multiplayer.isLoading
    && (turnNumber || 1) === 1 && !multiplayer.gameplay.introDone
    && (state === 'waiting' || state === STARTER_ROLL_PHASE);
  const waitingForHostIntro = introPending && hasTv && !isPartyTv;
  const showIntroDeck = introPending && isPartyTv;
  const activeStarterRoll = multiplayerEnabled
    ? multiplayer.gameplay?.starterRoll
    : localStarterRoll;
  const showStarterRoll = state === STARTER_ROLL_PHASE
    && Boolean(activeStarterRoll)
    && !introPending
    && !waitingForHostIntro
    && (!multiplayerEnabled || !multiplayer.isLoading);
  const handleStarterRoll = ({ teamId } = {}) => {
    if (multiplayerEnabled) {
      return multiplayer.submitStarterRoll({ teamId }).catch((error) => {
        console.log('Unable to submit starter roll', error);
        return false;
      });
    }
    const next = applyStarterRoll({
      gameplay: {
        phase: STARTER_ROLL_PHASE,
        sessionId: localSessionIdRef.current,
        starterRoll: localStarterRoll,
      },
      teamId,
      value: rollRandomStarterDie(),
      now: Date.now(),
      localMode: true,
    });
    if (!next) return false;
    setLocalStarterRoll(next.starterRoll);
    return true;
  };
  const handleStarterAdvance = ({ force = false } = {}) => {
    if (multiplayerEnabled) {
      return multiplayer.advanceStarterRoll({ force }).catch((error) => {
        console.log('Unable to advance starter roll', error);
        return false;
      });
    }
    const next = advanceStarterRoll({
      gameplay: {
        phase: STARTER_ROLL_PHASE,
        starterRoll: localStarterRoll,
      },
      now: Date.now(),
      force,
    });
    if (!next) return false;
    if (next.phase === 'waiting') {
      const winnerIndex = Math.max(gamePieces.findIndex((piece) => piece.id === next.activeTeamId), 0);
      setActiveTeamIndex(winnerIndex);
      setLocalStarterRoll(null);
      setState('waiting');
    } else {
      setLocalStarterRoll(next.starterRoll);
    }
    return true;
  };
  const [routeSlideOpen, setRouteSlideOpen] = useState(false);
  const showRouteFlight = showIntroDeck && routeSlideOpen;
  const isTurnWaiting = state === 'waiting' && !multiplayer.isLoading && !gift && !introPending;
  const turnSignShowing = useTurnSign({
    active: isPartyRoom && (isPartyTv || hasTv) && isTurnWaiting,
    turnKey: `${multiplayer.gameplay?.sessionId}:${turnNumber}`,
  });
  const tvSignShowing = isPartyTv && turnSignShowing;
  const allPartyPlayerCount = isPartyRoom
    ? gamePieces.reduce((count, piece) => count + getTeamPlayers(currentTeamMembers, piece.id).length, 0)
    : 0;
  const giftedPlayerCount = Array.isArray(party?.gifted) ? party.gifted.length : 0;
  const waitingForFinalGifts = isPartyRoom && (
    Boolean(gift) || (allPartyPlayerCount > 0 && giftedPlayerCount < allPartyPlayerCount)
  );
  useEffect(() => {
    if (state !== 'done' || needsFinale || waitingForFinalGifts) return;
    const victoryKey = multiplayerEnabled
      ? (multiplayer.gameplay?.sessionId || 'multiplayer')
      : `local:${gameData?.createdAt || 'game'}`;
    if (feedbackEventRef.current.victory === victoryKey) return;
    feedbackEventRef.current.victory = victoryKey;
    feedback.victory();
  }, [feedback, gameData?.createdAt, multiplayer.gameplay?.sessionId, multiplayerEnabled, needsFinale, state, waitingForFinalGifts]);
  const canRoll = state === 'waiting'
    && !gift
    && !pendingButlerTask
    && !turnSignShowing
    && !waitingForHostIntro
    && !routeOverview.blocksRoll
    && !activeProgress.isDone
    && (!multiplayerEnabled || (multiplayer.canControlTurn && multiplayer.isConnected));
  const movingStop = placementRequest?.mode === 'move' ? placementRequest.stop : null;
  const movingStopIndex = movingStop
    ? routeStops.findIndex((stop) => stop.id === movingStop.id)
    : -1;

  return (
    <View style={styles.container}>
      <GameScene
        activeCarProgressRef={activeCarProgressRef}
        cameraMode={cameraMode}
        canvasStyle={styles.canvas}
        currentLeg={currentLeg}
        diceEnabled={canRoll && !placementRequest}
        fastDiceAnimations={roomRules.fastDiceAnimations}
        diceVisible={!placementRequest && state !== 'roadblock'}
        getNow={multiplayerEnabled ? multiplayer.serverNow : Date.now}
        holdCamera={isThrowInProgress}
        hostThrow={replayThrow}
        submitOnThrow={hasSyncedThrow}
        detourRouteModels={detourRouteModels}
        activeDetourTeamId={activeDetour ? activePiece?.id : null}
        driving={state === 'moving'}
        gamePieces={gamePieces}
        moveFromLeg={moveStartLeg}
        moveStartDelay={moveStartDelay}
        moveTargetLeg={moveTargetLeg ?? currentLeg}
        movingMarkerIndex={movingStopIndex}
        movingMarkerStop={movingStop}
        movingPieceId={movingPieceId}
        moveTargets={moveTargets}
        movementRouteModel={movementRouteModel}
        parkAtMovementEnd={parkAtMovementEnd}
        paused={(routeOverview.visible || (showIntroDeck && !showRouteFlight)) && boardMapReady}
        onCanvasCreated={handleBoardCanvasCreated}
        onMapFrame={handleBoardMapFrame}
        onDiceRollStart={stableDiceRollStart}
        onDiceRoll={stableBoardDiceRoll}
        onDriveStart={stableDriveStart}
        onLegPass={stableLegPass}
        onMoveComplete={stableMoveComplete}
        pathRevealDuration={pathRevealDuration}
        placementActive={Boolean(placementRequest) && !placementPosition}
        onMapPointSelected={handleMapPointSelected}
        pieceRefs={pieceRefs.current}
        roadblocks={visibleRoadblocks}
        detourPreviewModel={detourPreviewModel}
        detourPreviewSelected={roadblockEvent?.choice === 'detour'}
        showDetourPreview={isDetourActive}
        showRouteFlight={showRouteFlight}
        isRoadblockState={state === 'roadblock'}
        detourCurrentLeg={detourCurrentLeg}
        detourTargetLeg={detourTargetLeg}
        rollAction={multiplayerEnabled ? multiplayer.gameplay?.currentAction : null}
        targetRef={targetRef}
        teamProgress={teamProgress}
        routeModel={routeModel}
        vehicleInMotion={isCarDriving}
      />

      <Snowfall />
      {/* The challenge card and road sign need the full screen; during a throw the menu would give away the roll. */}
      {state !== 'challenge' && state !== STARTER_ROLL_PHASE && !isThrowInProgress && !tvSignShowing && !showIntroDeck ? (
        <GameHud
          activeTeamColor={activePiece?.color}
          activeTeamId={activePiece?.id}
          activeTeamLabel={activePiece?.label}
          activeTeamScore={activeProgress.score || 0}
          canRematch={!multiplayerEnabled || multiplayer.isHost}
          fromName={fromName}
          gamePieces={gamePieces}
          isDetour={Boolean(activeDetour || (roadblockEvent && roadblockEvent.choice === 'detour'))}
          lastRoll={lastRoll}
          onAdjustDrinks={handleAdjustDrinks}
          onLeaveGame={handleLeaveGame}
          onRematch={handleRematch}
          podium
          progress={progress}
          rankByPoints={isChristmas}
          remainingMoves={remainingMoves}
          routeStopNames={routeModel.stopNames}
          state={state}
          teamMembers={currentTeamMembers}
          teamProgress={teamProgress}
          toName={toName}
          totalStops={routeModel.finalStopIndex + 1}
          turnNumber={multiplayerEnabled ? (multiplayer.gameplay?.turnNumber || 1) : localTurnNumber}
        />
      ) : null}
      {state !== 'done' && !showRouteFlight ? (
        <ButlerOverlay
          activeTeamId={activePiece?.id}
          canHostJudge={multiplayerEnabled && multiplayer.isHost && !isPartyTv}
          gamePieces={gamePieces}
          large={isPartyTv}
          localPlayerId={multiplayerEnabled ? multiplayer.localPlayerId : null}
          onVerdict={handleButlerVerdict}
          passDevice={!multiplayerEnabled}
          paused={turnSignShowing || Boolean(gift) || showIntroDeck || state === STARTER_ROLL_PHASE}
          pendingTask={pendingButlerTask}
          result={multiplayerEnabled ? multiplayer.gameplay?.butlerResult : localButlerResult}
          tasks={butlerTasks}
        />
      ) : null}
      {state === 'done' && needsFinale && !waitingForFinalGifts ? (
        <MinotaurFinale hapticFeedback={localSettings.hapticFeedback} finale={minotaurFinale} pieces={gamePieces} teamId={finaleTeamId} onSelectTeam={multiplayerEnabled ? null : setLocalFinaleTeamId}
          canPlay={!multiplayerEnabled || (multiplayer.isTeamLeader && !isPartyTv)}
          canStart={!multiplayerEnabled || multiplayer.isHost}
          getNow={multiplayerEnabled ? multiplayer.serverNow : Date.now} onAction={handleFinaleAction} />
      ) : null}
      {state === 'done' && !needsFinale && !waitingForFinalGifts ? (
        <PodiumSign
          canRematch={!multiplayerEnabled || multiplayer.isHost}
          gamePieces={gamePieces}
          isTv={isPartyTv}
          onLeaveGame={isPartyTv ? undefined : handleLeaveGame}
          onRematch={isPartyTv ? undefined : handleRematch}
          rankByPoints={isChristmas}
          teamMembers={currentTeamMembers}
          teamProgress={teamProgress}
        />
      ) : null}
      {showRouteFlight ? null : (
        <ConnectionOverlay
          activeLeader={multiplayerEnabled ? multiplayer.activeLeader : null}
          canClaimHost={multiplayerEnabled && multiplayer.canClaimHost}
          castButton={isPartyRoom && multiplayer.isHost && !isPartyTv
            ? <CastButton connected={hasTv} gameID={gameID} size={18} />
            : null}
          fullscreenButton={!multiplayerEnabled || multiplayer.isHost || Boolean(route?.params?.tv)
            ? <FullscreenButton size={16} showLabel />
            : null}
          connectedPlayers={multiplayerEnabled ? multiplayer.connectedPlayers : []}
          isConnected={!multiplayerEnabled || multiplayer.isConnected}
          isHost={multiplayerEnabled && multiplayer.isHost}
          isLoading={multiplayerEnabled && multiplayer.isLoading}
          isOpen={connectionMenuOpen}
          isRoomExpired={multiplayerEnabled && multiplayer.isRoomExpired}
          leaders={multiplayerEnabled ? multiplayer.leaders : []}
          localDeviceID={multiplayerEnabled ? multiplayer.deviceID : null}
          onLeave={handleLeaveGame}
          onToggle={() => setConnectionMenuOpen((open) => !open)}
          onReturnHome={returnHome}
          onReplaceLeader={handleReplaceLeader}
          onTransferHost={handleTransferHost}
          presenceLoaded={!multiplayerEnabled || multiplayer.presenceLoaded}
          roomCode={multiplayerEnabled ? gameID : null}
          roomMeta={multiplayerEnabled ? multiplayer.roomMeta : {}}
        />
      )}
      <RaceProgressTracker
        activeTeamId={activePiece?.id}
        canRoll={canRoll}
        gamePieces={gamePieces}
        isConnected={!multiplayerEnabled || multiplayer.isConnected}
        onRoll={() => requestRoll()}
        routeModel={routeModel}
        teamProgress={teamProgress}
        visible={state === 'waiting' && !tvSignShowing && !showIntroDeck && (!multiplayerEnabled || !multiplayer.isLoading)}
      />
      <TurnHandoff
        activeTeamColor={activePiece?.color}
        activeTeamId={activePiece?.id}
        activeTeamLabel={activePiece?.label || t('game.team')}
        isConnected={!multiplayerEnabled || multiplayer.isConnected}
        localTeamId={multiplayer.localTeamId}
        multiplayerEnabled={multiplayerEnabled}
        visible={state === 'waiting' && !isPartyTv && !turnSignShowing && !waitingForHostIntro && (!multiplayerEnabled || !multiplayer.isLoading) && !showOnboarding && !routeOverview.blocksRoll}
      />
      {isPartyTv && isTurnWaiting ? (
        <TurnSign
          key={turnNumber}
          signShowing={turnSignShowing}
          teamColor={activePiece?.color}
          teamLabel={activePiece?.label || t('game.team')}
          vehicleImage={activePiece?.model.image}
        />
      ) : null}
      <RoadblockOverlay
        canChoose={!multiplayerEnabled || multiplayer.canControlTurn}
        canFinalizeTimeout={!multiplayerEnabled || (
          multiplayer.isConnected && !multiplayer.isRoomExpired
        )}
        event={roadblockEvent}
        getNow={multiplayerEnabled ? multiplayer.serverNow : Date.now}
        large={isPartyTv}
        onAction={handleRoadblockAction}
        teamLabel={activePiece?.label}
        visible={state === 'roadblock'}
      />
      <ChallengePopup
        // In a party the result sign stays up until the active team taps Next Turn.
        autoAdvance={roomRules.autoAdvance && !usesResultSign}
        canComplete={!multiplayerEnabled || multiplayer.canControlTurn}
        canFinalizeTimeout={!multiplayerEnabled || (
          multiplayer.isConnected && !multiplayer.isRoomExpired
        )}
        challenge={currentChallenge}
        difficulty={gameData?.difficulty}
        gamePieces={gamePieces}
        getNow={multiplayerEnabled ? multiplayer.serverNow : Date.now}
        isHost={!multiplayerEnabled || multiplayer.isHost}
        isHostScreen={Boolean(route?.params?.tv)}
        isTeamLeader={!multiplayerEnabled || multiplayer.isTeamLeader}
        localPlayerId={multiplayer.localPlayerId}
        localTeamId={multiplayerEnabled ? multiplayer.localTeamId : activePiece?.id}
        multiplayerEnabled={multiplayerEnabled}
        activeTeamId={activePiece?.id}
        teamLabel={activePiece?.label}
        teamMembers={currentTeamMembers}
        teamPlayers={getTeamPlayers(currentTeamMembers, activePiece?.id)}
        visible={state === 'challenge' && !showBetPanel && !showResultSign}
        party={usesResultSign ? {
          betCount: isPartyRoom ? betTeams.length : null,
          large: Boolean(route?.params?.tv),
          onShowResultSign: revealsAnswer
            ? (isPartyRoom ? partyActions.showResultSign : () => setLocalResultSignTurn(localTurnNumber))
            : null,
          onStartTimer: isPartyRoom
            ? partyActions.startTimer
            : () => setLocalCardTimerTurn(localTurnNumber),
          timerStarted: isPartyRoom
            ? multiplayer.gameplay?.cardTimer === turnNumber
            : localCardTimerTurn === localTurnNumber,
          turnNumber: isPartyRoom ? turnNumber : localTurnNumber,
        } : null}
        onChallengeAction={handleChallengeAction}
        onCancelAutoAdvance={handleCancelAutoAdvance}
        onComplete={handleChallengeComplete}
        pieceRefs={pieceRefs.current}
        routeModel={routeModel}
      />
      <GameOnboarding onDismiss={dismissOnboarding} visible={showOnboarding === true} />
      <RoutePreview
        boardMapReady={boardMapReady}
        duration={gameData.duration}
        isChristmas={isChristmas}
        onClose={routeOverview.dismiss}
        routeModel={routeModel}
        visible={routeOverview.visible}
      />
      {showIntroDeck ? (
        <IntroDeck
          canSkip={multiplayer.isHost}
          onDone={partyActions.endIntro}
          onRouteSlide={setRouteSlideOpen}
          stopCount={routeStops.length}
        />
      ) : null}
      {showStarterRoll ? (
        <StarterRollOverlay
          gamePieces={gamePieces}
          getNow={multiplayerEnabled ? multiplayer.serverNow : Date.now}
          isHost={!multiplayerEnabled || multiplayer.isHost}
          isTeamLeader={!multiplayerEnabled || multiplayer.isTeamLeader}
          large={isPartyTv}
          localMode={!multiplayerEnabled}
          localTeamId={multiplayerEnabled ? multiplayer.localTeamId : null}
          onAdvance={handleStarterAdvance}
          onRoll={handleStarterRoll}
          starterRoll={activeStarterRoll}
          teamMembers={currentTeamMembers}
        />
      ) : null}
      {placementRequest && (
        <CountryStopPlacementForm
          mode={placementRequest.mode}
          position={placementPosition}
          stop={placementRequest.stop}
          onCancel={() => {
            setPlacementRequest(null);
            setPlacementPosition(null);
          }}
          onSaved={(newStop) => {
            if (newStop) setDevRouteStops((current) => [
              ...(current?.length >= 2 ? current : routeStops),
              newStop,
            ]);
            setPlacementRequest(null);
            setPlacementPosition(null);
          }}
        />
      )}
      {waitingForHostIntro ? (
        <View pointerEvents="box-none" style={styles.hostIntro}>
          <Text style={styles.hostIntroText}>{t('game.hostIntro.copy')}</Text>
          {multiplayer.isHost ? (
            <Pressable accessibilityRole="button" onPress={partyActions.endIntro} style={styles.hostIntroSkip}>
              <Text style={styles.hostIntroSkipText}>{t('game.hostIntro.skip')}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {showResultSign ? (
        <ResultSign
          key={currentChallenge.quizRoundId || (multiplayerEnabled ? turnNumber : localTurnNumber)}
          autoAdvanceAt={!usesResultSign && roomRules.autoAdvance && !currentChallenge.autoAdvanceCancelled
            ? currentChallenge.resultAt : undefined}
          drinks={getResultDrinks({
            bets: betResult || [], challenge: currentChallenge, difficulty: gameData?.difficulty, getLabel, teamId: activePiece?.id,
          })}
          detail={verdict.detail}
          eyebrow={[
            currentChallenge.type === GEO_GUESSR_CHALLENGE_TYPE ? t('game.placeDuel') : activePiece?.label || t('game.team'),
            Number.isFinite(currentChallenge.pointsAwarded)
              ? t('game.pointsAwarded', {
                  count: Math.abs(currentChallenge.pointsAwarded),
                  points: `${currentChallenge.pointsAwarded > 0 ? '+' : ''}${currentChallenge.pointsAwarded}`,
                })
              : '',
            [getRoleLabel(currentChallenge.targetRole), getPlayerName(currentChallenge.selectedPlayerName)].filter(Boolean).join(' '),
          ].filter(Boolean).join(' · ')}
          getNow={multiplayerEnabled ? multiplayer.serverNow : Date.now}
          onCancelAutoAdvance={handleCancelAutoAdvance}
          onNext={!route?.params?.tv && (!multiplayerEnabled || multiplayer.canControlTurn)
            ? handleChallengeComplete : undefined}
          success={verdict.success}
          vehicleImage={(gamePieces.find((piece) => piece.id === verdict.winnerTeamId) || activePiece)?.model.image}
          verdict={verdict.verdict}
        />
      ) : null}
      {showBetPanel ? (
        <BetPanel
          activeTeamColor={activePiece?.color}
          activeTeamLabel={activePiece?.label || t('game.team')}
          bet={hasOwnBet ? ownBet : null}
          categoryPicker={currentChallenge?.stage === 'playing' && currentChallenge?.activityKind === HIVE_MIND
            ? (currentChallenge.hiveCategoryPicker || getHiveCategoryPicker({
              teamMembers: currentTeamMembers,
              teamIds: gamePieces.map((piece) => piece.id),
              teamId: activePiece?.id,
              offset: currentChallenge.hiveMisses || 0,
            }))?.name || null
            : null}
          challengeTitle={(currentChallenge?.title ? tc(currentChallenge.title) : t('game.challenge'))
            .replace(/\{targetPlayerName\}/g, getPlayerName(currentChallenge?.selectedPlayerName) || t('game.player'))}
          onBet={(success, sips) => partyActions.bet({ teamId: multiplayer.localTeamId, success, sips })}
          performer={currentChallenge?.activityKind === SYNCHRONIZED_SIP
            ? t('hud.bet.wholeTeam')
            : getPlayerName(currentChallenge?.selectedPlayerName)}
        />
      ) : null}
      {route?.params?.tv && !showIntroDeck ? (
        <TvPanel
          betTeams={betTeams}
          roomCode={gameID}
        />
      ) : null}
      {gift ? (
        <GiftMoment
          key={gift.number}
          canConfirm={(Boolean(gift.teamId) && multiplayer.localTeamId === gift.teamId)
            || (multiplayer.isHost && isBotOnlyTeam(currentTeamMembers, gift.teamId))}
          canOverride={multiplayer.isHost}
          gift={gift}
          large={isPartyTv}
          names={gamePieces.flatMap((piece) => getTeamPlayers(currentTeamMembers, piece.id)).map((player) => player.name)}
          onDone={partyActions.confirmGift}
          showName={isPartyTv || (multiplayer.isHost && !hasTv)}
          teamColor={gamePieces.find((piece) => piece.id === gift.teamId)?.color}
          teamLabel={gamePieces.find((piece) => piece.id === gift.teamId)?.label || gift.teamId}
        />
      ) : null}
      <RotateHint />
    </View>
  );
};

const styles = StyleSheet.create({
  hostIntro: {
    position: 'absolute', alignSelf: 'center', top: '40%', maxWidth: '80%', padding: 14,
    backgroundColor: '#FFF1CD', borderColor: '#223144', borderWidth: 2, borderRadius: 12,
  },
  hostIntroText: { fontFamily: 'dogicapixelbold', fontSize: 12, lineHeight: 20, color: '#223144', textAlign: 'center' },
  hostIntroSkip: {
    alignSelf: 'center', marginTop: 12, paddingHorizontal: 16, paddingVertical: 12,
    backgroundColor: '#1BA39C', borderColor: '#223144', borderWidth: 2, borderRadius: 9,
  },
  hostIntroSkipText: { fontFamily: 'dogicapixelbold', fontSize: 10, color: '#FFFFFF' },
  container: { flex: 1, backgroundColor: '#223144' },
  canvas: { flex: 1, backgroundColor: 'transparent' },
});

export default GameScreen;
