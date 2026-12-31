import { DRINK_BUTLER_KIND } from '../constants/drinkButler';
import {
  ScrollView,
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as THREE from 'three';
import CityLandmark from './CityLandmark';
import GeoGuessrDuelView from './GeoGuessrDuelView';
import SizeItUpView from './SizeItUpView';
import PersonalMatchView from './PersonalMatchView';
import QuizView from './QuizView';
import { fitText, LINE_HEIGHT } from '../fitText';
import WordResult from './WordResult';
import { getDrinkRecipientNames } from '../drinkLedger';
import { getSipSyncTarget } from '../partyActivity';
import PartyActivityView from './PartyActivityView';
import {
  CHARADES, HIVE_MIND, HIVE_MIND_MAX_SCORED_ATTEMPTS, PARTY_ACTIVITIES, PARTY_ACTIVITY_TYPE, SYNCHRONIZED_SIP,
} from '../constants/partyActivities';
import { QUIZ_CHALLENGE_TYPE } from '../constants/quiz';
import {
  getGeoPhotoDeadline,
  getGeoPlayerPinDeadline,
  getGeoRoundDeadline,
} from '../geoGuessrRound';
import { setOverviewCameraPose } from '../constants/camera';
import {
  COUNTRY_WORD_EXPLANATION_SECONDS,
  GEO_GUESSR_CHALLENGE_TYPE,
  GEO_GUESSR_MAX_PENALTY_SIPS,
  GEO_GUESSR_MIN_PENALTY_SIPS,
  GEO_GUESSR_PHOTO_SECONDS,
  GEO_GUESSR_PIN_SECONDS,
  getChallengeTimer,
  getCountryFlag,
  getPenaltyTag,
  getResolvedPenaltySips,
  PERSONAL_MATCH_CHALLENGE_TYPE,
  SIZE_IT_UP_CHALLENGE_TYPE,
} from '../constants/challenges';
import useAutoAdvance from '../hooks/useAutoAdvance';
import SantaHat from '../../shared/christmas/SantaHat';
import CardTimer from './CardTimer';
import HostZoom, { HostFit, useHostViewport } from './HostZoom';
import SnowCap from '../../shared/christmas/SnowCap';
import { useTranslation } from '../../shared/i18n/useTranslation';
import { UNKNOWN_PERFORMER_NAME } from '../partyActivity';

const CARD_BACK_LOGO = require('../../../assets/icons/splash-icon-light.png');
// Reference phone (landscape 844 x 390): card is 75% wide and 85% tall.
const PHONE_CARD_WIDTH = 0.75;
const PHONE_CARD_HEIGHT = 0.85;
const PHONE_CARD_RATIO = (PHONE_CARD_WIDTH * 844) / (PHONE_CARD_HEIGHT * 390);
const EASY_EASE = Easing.bezier(0.42, 0, 0.58, 1);

const projectionCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
const projectedPoint = new THREE.Vector3();
const projectionLookAt = new THREE.Vector3();

const getMarkerScreenOffset = (routeModel, stopIndex, markerPosition, pieceRefs, width, height) => {
  const stopPosition = markerPosition
    || routeModel.route[stopIndex]
    || routeModel.route[1]
    || routeModel.route[0];
  if (!stopPosition || !width || !height) {
    return { x: 0, y: 0 };
  }

  projectionCamera.aspect = width / height;
  setOverviewCameraPose({
    aspect: width / height,
    cameraPosition: projectionCamera.position,
    lookAt: projectionLookAt,
    pieceRefs,
    targetPosition: stopPosition,
  });
  projectionCamera.lookAt(projectionLookAt);
  projectionCamera.updateProjectionMatrix();
  projectionCamera.updateMatrixWorld(true);

  projectedPoint.copy(stopPosition).project(projectionCamera);

  // Detour stops can sit outside the main-route overview used for this projection.
  // Keep the card's launch point on-screen so an Android tablet never has to
  // animate a large hardware layer in from a very distant projected position.
  const projectedX = Number.isFinite(projectedPoint.x) ? projectedPoint.x : 0;
  const projectedY = Number.isFinite(projectedPoint.y) ? projectedPoint.y : 0;

  return {
    x: THREE.MathUtils.clamp(projectedX, -0.92, 0.92) * (width * 0.5),
    y: -THREE.MathUtils.clamp(projectedY, -0.92, 0.92) * (height * 0.5),
  };
};

// A phone scrolls text that does not fit; the host screen draws it smaller instead.
const TextArea = ({ children, fit, top, ...scrollProps }) => (
  fit ? <HostFit top={top}>{children}</HostFit> : <ScrollView {...scrollProps}>{children}</ScrollView>
);

// Card size: on a phone it takes 75% of the screen width and 85% of its height.
// Larger screens keep that same landscape rectangle (the phone's aspect ratio)
// instead of stretching, scaled to fit inside the same 75% x 90% box.
export const getChallengeCardSize = ({ width, height, insets, hostDisplay = false }) => {
  // The host screen is read from a distance, so its card takes nearly the whole screen.
  if (hostDisplay) return { cardWidth: width * 0.92, cardHeight: height * 0.93 };
  if (Math.min(width, height) < 600) {
    return {
      cardWidth: width * PHONE_CARD_WIDTH,
      cardHeight: Math.min(height * PHONE_CARD_HEIGHT, height - insets.top - insets.bottom - 8),
    };
  }
  const cardHeight = Math.min(height * PHONE_CARD_HEIGHT, (width * PHONE_CARD_WIDTH) / PHONE_CARD_RATIO, 520);
  return { cardWidth: cardHeight * PHONE_CARD_RATIO, cardHeight };
};

const CARD_SHADOW = 8;
const CARD_BORDER = 4;
const STUB_WIDTH = 210;
const STUB_WIDTH_COMPACT = 168;
// Left border and horizontal padding of the stub.
const STUB_EDGES = 4 + 26 + 14;
const STUB_EDGES_COMPACT = 4 + 22 + 10;

const PERFORATION_DASHES = Array.from({ length: 14 });

const Perforation = () => (
  <View style={styles.perforation} pointerEvents="none">
    {PERFORATION_DASHES.map((_, index) => (
      <View key={`dash-${index}`} style={styles.perforationDash} />
    ))}
  </View>
);

const FlagStrip = ({ country }) => {
  const flag = getCountryFlag(country);

  return (
    <View style={styles.flagStrip} pointerEvents="none">
      {flag.stripes.map((color, index) => (
        <View
          key={`flag-${index}`}
          style={{ flex: flag.stripeWeights?.[index] ?? 1, backgroundColor: color }}
        />
      ))}
    </View>
  );
};

const BACK_STRIPES = ['#1BA39C', '#FFF1CD', '#E8412F'];
const COUNTRY_WORD_RULE_KEYS = [
  'challenge.word.ruleDescribe',
  'challenge.word.ruleNoPart',
  'challenge.word.ruleNoRhyme',
  'challenge.word.ruleBeatClock',
];

const CardBack = ({ compact, style }) => {
  const { t } = useTranslation();
  return (
  <Animated.View pointerEvents="none" style={[styles.cardBackOverlay, style]}>
    <View style={styles.cardBackShadow} />
    <View style={styles.cardBackFace}>
      <View style={[styles.cardBackStrip, styles.cardBackStripLeft]}>
        {BACK_STRIPES.map((color) => (
          <View key={`l-${color}`} style={{ flex: 1, backgroundColor: color }} />
        ))}
      </View>
      <View style={[styles.cardBackStrip, styles.cardBackStripRight]}>
        {BACK_STRIPES.map((color) => (
          <View key={`r-${color}`} style={{ flex: 1, backgroundColor: color }} />
        ))}
      </View>
      <View style={[styles.cardBackStud, styles.studTopLeft]} />
      <View style={[styles.cardBackStud, styles.studTopRight]} />
      <View style={[styles.cardBackStud, styles.studBottomLeft]} />
      <View style={[styles.cardBackStud, styles.studBottomRight]} />

      <View style={[styles.logoHalo, compact && styles.logoHaloCompact]}>
        <Image
          source={CARD_BACK_LOGO}
          style={[styles.cardBackLogo, compact && styles.cardBackLogoCompact]}
          resizeMode="contain"
        />
      </View>
      <Text style={[styles.cardBackBrand, compact && styles.cardBackBrandCompact]}>
        {'TIPSY\nTRAVELLER'}
      </Text>
      <View style={styles.cardBackTag}>
        <Text style={styles.cardBackTagText}>{t('challenge.card.backTag')}</Text>
      </View>
    </View>
  </Animated.View>
  );
};

const ChallengePopup = ({
  activeTeamId,
  autoAdvance = false,
  canComplete: canControlChallenge = true,
  canFinalizeTimeout = canControlChallenge,
  challenge,
  difficulty = 'easy',
  gamePieces = [],
  getNow = Date.now,
  isHost = false,
  isHostScreen,
  isTeamLeader = true,
  localPlayerId,
  localTeamId = 'team1',
  multiplayerEnabled = false,
  onChallengeAction,
  onCancelAutoAdvance,
  onComplete,
  party = null,
  pieceRefs,
  routeModel,
  teamLabel,
  teamMembers,
  teamPlayers = [],
  visible,
}) => {
  const { t, tc } = useTranslation();
  const insets = useSafeAreaInsets();
  // On the host screen the whole popup is laid out smaller and drawn larger.
  const isHostDisplay = Boolean(isHostScreen ?? party?.large);
  const { width, height, zoom: hostZoom } = useHostViewport(isHostDisplay);
  const compact = height < 430;
  // The smallest phones: only the instructions and the buttons get a fixed place.
  const tight = compact && width < 600;
  const fly = useRef(new Animated.Value(0)).current;
  const flip = useRef(new Animated.Value(0)).current;
  const tear = useRef(new Animated.Value(0)).current;
  const [tearing, setTearing] = useState(false);
  const [ready, setReady] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(30);
  const [geoClock, setGeoClock] = useState(getNow);
  const [explanationSeconds, setExplanationSeconds] = useState(COUNTRY_WORD_EXPLANATION_SECONDS);
  const [dismissingExplanation, setDismissingExplanation] = useState(false);
  const timeoutReportedRef = useRef(false);
  const challengeActionRef = useRef(onChallengeAction);
  challengeActionRef.current = onChallengeAction;
  // Keyed on content, not object identity, so a parent re-render cannot restart the card animations.
  const challengeKey = challenge
    ? `${challenge.betaSourceStopId || ''}:${challenge.stopIndex}:${challenge.title}:${challenge.monumentId || challenge.sizeRoundId || challenge.personalQuestionId || ''}`
    : '';

  const snapFromBet = challenge?.type === PARTY_ACTIVITY_TYPE
    && challenge?.activityKind === SYNCHRONIZED_SIP
    && challenge?.stage === 'playing'
    && !Boolean(isHostScreen ?? party?.large)
    && localTeamId !== activeTeamId;

  useLayoutEffect(() => {
    if (!visible) {
      fly.setValue(0);
      flip.setValue(0);
      tear.setValue(0);
      setTearing(false);
      setReady(false);
      return;
    }

    tear.setValue(0);
    setTearing(false);
    setReady(false);

    let cancelled = false;
    let flySequence = null;

    if (snapFromBet) {
      // Transitioning straight out of BetPanel: keep the dark backdrop solid and unfold in place.
      fly.setValue(1);
      flip.setValue(0.5);
      flySequence = Animated.timing(flip, {
        toValue: 1,
        duration: 260,
        easing: EASY_EASE,
        useNativeDriver: true,
      });
      flySequence.start(({ finished }) => {
        if (!cancelled && finished) setReady(true);
      });
      return () => {
        cancelled = true;
        if (flySequence) flySequence.stop();
      };
    }

    fly.setValue(0);
    flip.setValue(0);

    // Wait two frames so the card tree is mounted and laid out before the opening
    // animation starts; otherwise its first frames are spent on layout work.
    let secondFrame = null;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        if (cancelled) return;
        flySequence = Animated.sequence([
          Animated.timing(fly, {
            toValue: 1,
            duration: 860,
            easing: EASY_EASE,
            useNativeDriver: true,
          }),
          Animated.delay(120),
          Animated.timing(flip, {
            toValue: 1,
            duration: 780,
            easing: EASY_EASE,
            useNativeDriver: true,
          }),
        ]);

        flySequence.start(({ finished }) => {
          if (finished) setReady(true);
        });
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(firstFrame);
      if (secondFrame !== null) cancelAnimationFrame(secondFrame);
      if (flySequence) flySequence.stop();
    };
  }, [challengeKey, flip, fly, tear, visible]);

  const isCountryWordChallenge = challenge?.type === 'countryWordGuess';
  const isGeoGuessrChallenge = challenge?.type === GEO_GUESSR_CHALLENGE_TYPE;
  const isSizeItUpChallenge = challenge?.type === SIZE_IT_UP_CHALLENGE_TYPE;
  const isPersonalMatchChallenge = challenge?.type === PERSONAL_MATCH_CHALLENGE_TYPE;
  const isQuizChallenge = challenge?.type === QUIZ_CHALLENGE_TYPE;
  const isPartyActivity = challenge?.type === PARTY_ACTIVITY_TYPE;
  const isCharadesActivity = isPartyActivity && challenge?.activityKind === CHARADES;
  const isHiveMindActivity = isPartyActivity && challenge?.activityKind === HIVE_MIND;
  const isSynchronizedSip = isPartyActivity && challenge?.activityKind === SYNCHRONIZED_SIP;
  const isSipHostDisplay = isSynchronizedSip && isHostDisplay;
  const canComplete = canControlChallenge && !isSipHostDisplay;
  const sharedStage = challenge?.stage || (
    isGeoGuessrChallenge ? 'photo' : (isCountryWordChallenge || isPersonalMatchChallenge) ? 'result' : 'playing'
  );
  const challengeDuration = Number(challenge?.durationSeconds)
    || (isSynchronizedSip ? PARTY_ACTIVITIES[SYNCHRONIZED_SIP].durationSeconds : 30);
  const photoDuration = Number(challenge?.photoDurationSeconds) || GEO_GUESSR_PHOTO_SECONDS;
  const pinDuration = Number(challenge?.pinDurationSeconds) || GEO_GUESSR_PIN_SECONDS;
  const geoRoundId = isGeoGuessrChallenge ? challenge?.geoRoundId : null;
  const hasPersonalGeoTimer = Boolean(geoRoundId && sharedStage === 'photo');
  const geoPlayer = hasPersonalGeoTimer ? challenge.geoPlayers?.[localPlayerId] : null;
  const geoPinStartedAt = geoPlayer?.pinStartedAt;
  const photoDeadline = hasPersonalGeoTimer ? getGeoPhotoDeadline(challenge) : 0;
  const pinDeadline = geoPlayer ? getGeoPlayerPinDeadline(challenge, geoPlayer) : 0;
  const geoDeadline = hasPersonalGeoTimer ? getGeoRoundDeadline(challenge) : 0;
  const isTvGeoSpectator = hasPersonalGeoTimer && isHostDisplay && !geoPlayer;
  let challengeStage = sharedStage;
  if (hasPersonalGeoTimer) {
    if (isTvGeoSpectator) challengeStage = 'photo';
    else if (!geoPlayer || geoPlayer.guess || geoClock >= pinDeadline) challengeStage = 'waiting';
    else if (geoPlayer.pinStartedAt || geoClock >= photoDeadline) challengeStage = 'pinning';
  }
  const geoRemainingSeconds = Math.max(0, Math.ceil(
    ((isTvGeoSpectator ? geoDeadline : (challengeStage === 'photo' ? photoDeadline : pinDeadline)) - geoClock) / 1000
  ));

  useEffect(() => {
    if (!visible || !hasPersonalGeoTimer) return undefined;
    let pending = false;
    const update = () => {
      const now = getNow();
      const deadline = isTvGeoSpectator
        ? geoDeadline
        : (pinDeadline && !geoPinStartedAt && now < photoDeadline ? photoDeadline : pinDeadline);
      const secondsLeft = (time) => Math.max(0, Math.ceil((deadline - time) / 1000));
      setGeoClock((previous) => {
        if (!isTvGeoSpectator && previous < photoDeadline && now >= photoDeadline) return now;
        return secondsLeft(previous) === secondsLeft(now) ? previous : now;
      });
      if (now >= geoDeadline && canFinalizeTimeout && !pending) {
        pending = true;
        Promise.resolve(challengeActionRef.current?.({ type: 'timeoutPinning', roundId: geoRoundId }))
          .finally(() => { pending = false; });
      }
    };
    update();
    const interval = setInterval(update, 250);
    return () => clearInterval(interval);
  }, [
    canFinalizeTimeout, geoDeadline, geoPinStartedAt, geoRoundId, getNow,
    hasPersonalGeoTimer, isTvGeoSpectator, photoDeadline, pinDeadline, visible,
  ]);

  useEffect(() => {
    timeoutReportedRef.current = false;

    if (!visible) {
      setRemainingSeconds(challengeDuration);
      return undefined;
    }

    if (hasPersonalGeoTimer) return undefined;

    if (isGeoGuessrChallenge && (challengeStage === 'photo' || challengeStage === 'pinning')) {
      const activeDuration = challengeStage === 'photo' ? photoDuration : pinDuration;
      const startedAt = challengeStage === 'photo'
        ? (Number(challenge?.photoStartedAt) || getNow())
        : (Number(challenge?.pinStartedAt) || getNow());

      const updateGeoTimer = () => {
        const elapsedSeconds = Math.max(0, getNow() - startedAt) / 1000;
        const nextRemaining = Math.max(0, Math.ceil(activeDuration - elapsedSeconds));
        setRemainingSeconds(nextRemaining);
        if (nextRemaining === 0 && canFinalizeTimeout && !timeoutReportedRef.current) {
          timeoutReportedRef.current = true;
          challengeActionRef.current?.({
            type: challengeStage === 'photo' ? 'startPinning' : 'timeoutPinning',
          });
        }
      };

      updateGeoTimer();
      const interval = setInterval(updateGeoTimer, 250);
      return () => clearInterval(interval);
    }

    if (isSizeItUpChallenge && challengeStage === 'playing') {
      const startedAt = Number(challenge?.startedAt) || getNow();
      const updateSizeTimer = () => {
        const elapsedSeconds = Math.max(0, getNow() - startedAt) / 1000;
        setRemainingSeconds(Math.max(0, Math.ceil(challengeDuration - elapsedSeconds)));
      };
      updateSizeTimer();
      const interval = setInterval(updateSizeTimer, 250);
      return () => clearInterval(interval);
    }

    if (isPersonalMatchChallenge && challengeStage === 'guessing') {
      const startedAt = Number(challenge?.guessStartedAt) || getNow();
      const updatePersonalTimer = () => {
        const elapsedSeconds = Math.max(0, getNow() - startedAt) / 1000;
        const nextRemaining = Math.max(0, Math.ceil(challengeDuration - elapsedSeconds));
        setRemainingSeconds(nextRemaining);
        if (nextRemaining === 0 && canFinalizeTimeout && !timeoutReportedRef.current) {
          timeoutReportedRef.current = true;
          challengeActionRef.current?.({ type: 'timeoutPersonalGuess' });
        }
      };
      updatePersonalTimer();
      const interval = setInterval(updatePersonalTimer, 250);
      return () => clearInterval(interval);
    }

    if ((isCharadesActivity || isSynchronizedSip) && challengeStage === 'playing') {
      const startedAt = Number(challenge?.startedAt) || getNow();
      const deadline = startedAt + challengeDuration * 1000;
      let pending = false;
      const updateActivityTimer = () => {
        const now = getNow();
        const nextRemaining = Math.min(
          challengeDuration,
          Math.max(0, Math.ceil((deadline - now) / 1000))
        );
        setRemainingSeconds(nextRemaining);
        if (isCharadesActivity && now >= deadline && canFinalizeTimeout && !pending) {
          pending = true;
          Promise.resolve(challengeActionRef.current?.({
            type: 'timeoutCharades',
            roundId: challenge?.activityRoundId,
          })).finally(() => { pending = false; });
        }
      };
      updateActivityTimer();
      const interval = setInterval(updateActivityTimer, 150);
      return () => clearInterval(interval);
    }

    if (!isCountryWordChallenge || challengeStage !== 'playing') {
      setRemainingSeconds(challengeDuration);
      setExplanationSeconds(COUNTRY_WORD_EXPLANATION_SECONDS);
      return undefined;
    }

    const startedAt = Number(challenge.startedAt) || getNow();
    const explicitGuessStart = Number(challenge.guessStartedAt);
    const hasExplicitGuessStart = Number.isFinite(explicitGuessStart) && explicitGuessStart > 0;
    const guessStartedAt = hasExplicitGuessStart ? explicitGuessStart : startedAt;
    const explanationEndsAt = hasExplicitGuessStart
      ? guessStartedAt
      : startedAt + COUNTRY_WORD_EXPLANATION_SECONDS * 1000;
    const deadline = guessStartedAt + challengeDuration * 1000;

    const updateTimer = () => {
      const now = getNow();
      const nextExplanation = Math.max(0, Math.ceil((explanationEndsAt - now) / 1000));
      const nextRemaining = Math.min(
        challengeDuration,
        Math.max(0, Math.ceil((deadline - now) / 1000))
      );
      setRemainingSeconds(nextRemaining);
      setExplanationSeconds(nextExplanation);
      if (now >= deadline && canFinalizeTimeout && !timeoutReportedRef.current) {
        timeoutReportedRef.current = true;
        challengeActionRef.current?.('timeout');
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 250);
    return () => clearInterval(interval);
  }, [
    canComplete,
    canFinalizeTimeout,
    challenge?.activePinTeamIndex,
    challenge?.activityRoundId,
    challenge?.guessStartedAt,
    challenge?.photoStartedAt,
    challenge?.pinStartedAt,
    challenge?.startedAt,
    challengeDuration,
    challengeStage,
    getNow,
    hasPersonalGeoTimer,
    isCharadesActivity,
    isCountryWordChallenge,
    isGeoGuessrChallenge,
    isPersonalMatchChallenge,
    isSizeItUpChallenge,
    isSynchronizedSip,
    photoDuration,
    pinDuration,
    visible,
  ]);

  const countsDownToNextTurn = visible && autoAdvance && canComplete
    && challengeStage === 'result' && !challenge?.autoAdvanceCancelled
    && (isCountryWordChallenge || isGeoGuessrChallenge || isSizeItUpChallenge || isPersonalMatchChallenge || isPartyActivity);
  const autoAdvanceSeconds = useAutoAdvance({
    resultAt: countsDownToNextTurn ? Number(challenge?.resultAt) : undefined,
    getNow,
    onComplete,
  });

  const activeWordPerformer = canComplete && !isHostDisplay;
  const canDismissExplanation = activeWordPerformer || (isHostDisplay && isHost);

  useEffect(() => {
    setDismissingExplanation(false);
  }, [challengeKey, challengeStage, challenge?.guessStartedAt, visible]);

  const handleDismissExplanation = useCallback(async () => {
    if (dismissingExplanation || !canDismissExplanation) return;
    setDismissingExplanation(true);
    try {
      await challengeActionRef.current?.('dismissInstructions');
    } finally {
      setDismissingExplanation(false);
    }
  }, [canDismissExplanation, dismissingExplanation]);

  const handleComplete = useCallback(() => {
    if (party?.onShowResultSign) {
      party.onShowResultSign();
      return;
    }
    if (tearing) return;
    setTearing(true);
    Animated.timing(tear, {
      toValue: 1,
      duration: 720,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) onComplete?.();
    });
  }, [onComplete, party, tear, tearing]);

  if (!visible || !challenge) return null;

  const markerOffset = getMarkerScreenOffset(
    routeModel,
    challenge.stopIndex,
    challenge.markerPosition,
    pieceRefs,
    width,
    height
  );
  const launchTiltDeg = markerOffset.x >= 0 ? '16deg' : '-16deg';
  const midArcY = markerOffset.y * 0.35 - 48;

  const backdropAnimatedStyle = {
    opacity: fly.interpolate({
      inputRange: [0, 0.7, 1],
      outputRange: [0, 0.85, 1],
    }),
  };

  const flyWrapperStyle = {
    opacity: fly.interpolate({
      inputRange: [0, 0.02, 1],
      outputRange: [0, 1, 1],
    }),
    transform: [
      {
        translateX: fly.interpolate({
          inputRange: [0, 0.75, 1],
          outputRange: [markerOffset.x, markerOffset.x * 0.06, 0],
        }),
      },
      {
        translateY: fly.interpolate({
          inputRange: [0, 0.55, 1],
          outputRange: [markerOffset.y, midArcY, 0],
        }),
      },
      {
        scale: fly.interpolate({
          inputRange: [0, 0.65, 1],
          outputRange: [0.06, 0.82, 1],
        }),
      },
      {
        rotateZ: fly.interpolate({
          inputRange: [0, 0.65, 1],
          outputRange: [launchTiltDeg, '0deg', '0deg'],
        }),
      },
    ],
  };

  // A scaleX "card turn" instead of rotateY: it needs no perspective or backface
  // culling, which render unreliably on Android and some iOS GPUs.
  const backFaceAnimatedStyle = {
    opacity: flip.interpolate({
      inputRange: [0, 0.49, 0.5, 1],
      outputRange: [1, 1, 0, 0],
    }),
    transform: [
      {
        scaleX: flip.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [1, 0.01, 0.01],
        }),
      },
    ],
  };

  const frontFaceAnimatedStyle = {
    opacity: flip.interpolate({
      inputRange: [0, 0.49, 0.5, 1],
      outputRange: [0, 0, 1, 1],
    }),
    transform: [
      {
        scaleX: flip.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [0.01, 0.01, 1],
        }),
      },
    ],
  };

  const tearStubStyle = {
    transform: [
      {
        translateX: tear.interpolate({ inputRange: [0, 0.18, 1], outputRange: [0, -10, -210] }),
      },
      {
        translateY: tear.interpolate({ inputRange: [0, 0.18, 1], outputRange: [0, -8, 320] }),
      },
      {
        rotate: tear.interpolate({ inputRange: [0, 0.18, 1], outputRange: ['0deg', '-5deg', '-34deg'] }),
      },
    ],
  };
  const tearBodyStyle = {
    transform: [
      {
        translateX: tear.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 6, 150] }),
      },
      {
        translateY: tear.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 4, 380] }),
      },
      {
        rotate: tear.interpolate({ inputRange: [0, 0.3, 1], outputRange: ['0deg', '2deg', '16deg'] }),
      },
    ],
  };
  const skippedPhoneHandoff = (isPersonalMatchChallenge || isCountryWordChallenge)
    && challengeStage === 'result' && !challenge.result;
  let timer = isQuizChallenge || isPersonalMatchChallenge || isSynchronizedSip || skippedPhoneHandoff ? null : getChallengeTimer(challenge);
  if (hasPersonalGeoTimer) {
    timer = challengeStage === 'waiting' ? null : t('challenge.units.seconds', { seconds: String(geoRemainingSeconds).padStart(2, '0') });
  } else if (
    (isCountryWordChallenge && challengeStage === 'playing')
    || (isCharadesActivity && challengeStage === 'playing')
    || (isGeoGuessrChallenge && (challengeStage === 'photo' || challengeStage === 'pinning'))
    || (isSizeItUpChallenge && challengeStage === 'playing')
    || (isPersonalMatchChallenge && challengeStage === 'guessing')
  ) {
    timer = t('challenge.units.seconds', { seconds: String(remainingSeconds).padStart(2, '0') });
  } else if ((isGeoGuessrChallenge || isSizeItUpChallenge) && challengeStage === 'result') {
    timer = t('challenge.card.revealed');
  }
  const partySeconds = party ? parseInt(timer, 10) || 0 : 0;
  // A timed party card gets its verdict buttons once the team has started the clock.
  const waitsForStart = partySeconds > 0 && !party.timerStarted;
  const resolvedPenaltySips = skippedPhoneHandoff ? 0 : getResolvedPenaltySips(challenge, difficulty);
  const replaceTargetName = (value) => String(value || '').replace(
    /\{targetPlayerName\}/g,
    challenge.selectedPlayerName || t('challenge.card.selectedPlayer')
  );
  // Display copies only: keys, timers and actions keep using the source challenge.
  // The Drink Butler card names its butler, so its text is interface text.
  const isButlerCard = challenge.kind === DRINK_BUTLER_KIND;
  const challengeTitle = isButlerCard ? t('challenge.butler.cardTitle') : replaceTargetName(tc(challenge.title));
  const challengePrompt = isButlerCard
    ? (localPlayerId && localPlayerId === challenge.butlerPlayerId
      ? t('challenge.butler.cardYou', { team: teamLabel })
      : t('challenge.butler.cardPrompt', {
        name: challenge.butlerName,
        team: gamePieces.find((piece) => piece.id === challenge.butlerTeamId)?.label || '',
      }))
    : replaceTargetName(tc(challenge.prompt));
  const getRoleLabel = (role) => (
    ['player', 'describer', 'performer', 'judge', 'captain', 'respondent'].includes(role)
      ? t(`challenge.roles.${role}`)
      : tc(role)
  );
  const getDrinkRuleCopy = (rule) => {
    const amount = t('challenge.units.sips', { count: resolvedPenaltySips });
    if (rule === 'target') return t('challenge.drink.target', { name: challenge.selectedPlayerName || t('challenge.card.selectedPlayerCap'), amount });
    if (rule === 'teamExceptTarget') return t('challenge.drink.teamExceptTarget', { name: challenge.selectedPlayerName || t('challenge.card.selectedPlayer'), amount });
    if (rule === 'opponents') return t('challenge.drink.opponents', { amount });
    if (rule === 'wholeTeam') return t('challenge.drink.wholeTeam', { amount });
    return t('challenge.drink.none');
  };
  // In a party this card shows the answer first; Show Result then brings up the sign with the Next Turn button.
  const waitsForSign = Boolean(party) && challengeStage === 'result'
    && Boolean((isGeoGuessrChallenge && challenge.guesses) || (isSizeItUpChallenge && challenge.result));
  const canFinishChallenge = canComplete
    && ((!challenge.stage && !isCountryWordChallenge && !isGeoGuessrChallenge && !isSizeItUpChallenge && !isPersonalMatchChallenge && !isQuizChallenge && !isPartyActivity)
      || challengeStage === 'result');
  const missionCode = challenge.code
    ? t('challenge.card.missionCode', { code: `${challenge.code}-${String(challenge.stopIndex).padStart(2, '0')}` })
    : t('challenge.card.mission');
  const expandedInteractive = (isGeoGuessrChallenge && challengeStage === 'pinning')
    || (isSizeItUpChallenge && challengeStage === 'playing');
  const expandedGeoResult = isGeoGuessrChallenge && challengeStage === 'result';
  const overlayPaddingTop = expandedInteractive
    ? Math.max(4, insets.top + 4)
    : expandedGeoResult
      ? Math.max(8, insets.top + 6)
      : Math.max(12, insets.top + 8);
  const overlayPaddingBottom = expandedInteractive
    ? Math.max(4, insets.bottom + 4)
    : expandedGeoResult
      ? Math.max(8, insets.bottom + 6)
      : Math.max(12, insets.bottom + 8);
  const overlayPaddingLeft = expandedInteractive
    ? Math.max(6, insets.left + 4)
    : expandedGeoResult
      ? Math.max(10, insets.left + 8)
      : Math.max(14, insets.left + 8);
  const overlayPaddingRight = expandedInteractive
    ? Math.max(6, insets.right + 4)
    : expandedGeoResult
      ? Math.max(10, insets.right + 8)
      : Math.max(14, insets.right + 8);
  let { cardWidth, cardHeight } = getChallengeCardSize({ width, height, insets, hostDisplay: isHostDisplay });
  if (expandedInteractive) {
    cardWidth = Math.max(320, width - insets.left - insets.right - 12);
    cardHeight = Math.max(220, height - insets.top - insets.bottom - 8);
  } else if (expandedGeoResult) {
    const maxWidth = Math.max(320, width - overlayPaddingLeft - overlayPaddingRight);
    const maxHeight = Math.max(220, height - overlayPaddingTop - overlayPaddingBottom);
    const isLargeScreen = Math.min(width, height) >= 600;
    cardWidth = Math.max(cardWidth, isLargeScreen ? Math.min(maxWidth, width * 0.9) : maxWidth);
    cardHeight = Math.max(cardHeight, isLargeScreen ? Math.min(maxHeight, height * 0.9) : maxHeight);
  }
  const roomy = cardHeight >= 280;
  // Outside party games the card also holds the handoff and the penalty, so it needs small text sooner.
  const smallPrompt = tight || (compact && (!roomy || (!party && width < 700)));
  const failureCopy = t('challenge.card.failure', { rule: getDrinkRuleCopy(challenge?.drinkRules?.failure || 'wholeTeam') });
  const landmarkWidth = Math.max(96, Math.min(160, cardHeight * 0.36));
  // Long names such as United Kingdom wrap to two lines instead of being cut off.
  const countrySize = compact ? 16 : 20;
  const countryName = fitText(String(tc(challenge?.country) || '').toUpperCase(), {
    max: countrySize,
    width: (compact ? STUB_WIDTH_COMPACT - STUB_EDGES_COMPACT : STUB_WIDTH - STUB_EDGES),
    height: countrySize * LINE_HEIGHT * 2,
  });

  // Every card ends under the same verdict band. Place Duel and Size Challenge draw it
  // themselves, above their map or size comparison.
  const isResultCard = challengeStage === 'result';
  const usesWordResult = isResultCard
    && !isGeoGuessrChallenge
    && !isSizeItUpChallenge
    && (!isPartyActivity || isCharadesActivity || isHiveMindActivity || isSynchronizedSip);
  const resultBand = isResultCard ? {
    height: cardHeight - CARD_SHADOW - CARD_BORDER * 2,
    width: cardWidth - CARD_SHADOW - CARD_BORDER - (compact ? STUB_WIDTH_COMPACT : STUB_WIDTH),
  } : null;
  const isExplaining = isCountryWordChallenge
    && challengeStage === 'playing'
    && explanationSeconds > 0;

  const renderResult = () => {
    const playerName = challenge.selectedPlayerName;
    const points = (awarded) => (awarded ? challenge.pointsAwarded || challenge.successPoints || 10 : 0);
    const getDrinkers = (rule) => {
      const names = getDrinkRecipientNames({
        playerId: challenge.selectedPlayerId,
        playerName,
        rule,
        teamId: activeTeamId,
        teamLabels: Object.fromEntries(gamePieces.map((piece) => [piece.id, piece.label])),
        teamMembers,
      });
      // A local game has no player names: the team as a whole drinks.
      return names.length || !['wholeTeam', 'teamExceptTarget'].includes(rule) ? names : [teamLabel || t('challenge.card.teamFallback')];
    };
    let result;

    if (isCountryWordChallenge) {
      const success = challenge.result === 'guessed';
      result = {
        success,
        title: success ? t('challenge.word.guessedTitle') : t('challenge.word.notGuessedTitle'),
        detail: challenge.secretWord ? t('challenge.word.theWord', { word: tc(challenge.secretWord) }) : null,
        points: points(success),
        drinkers: getDrinkers(success
          ? (challenge.drinkRules?.success || 'teamExceptTarget')
          : (challenge.drinkRules?.failure || 'target')),
      };
    } else if (isCharadesActivity) {
      const success = challenge.result === 'completed';
      result = {
        success,
        title: success ? t('challenge.party.charadesGuessed') : t('challenge.party.charadesTimeUp'),
        detail: challenge.activityWord ? t('challenge.word.theWord', { word: tc(challenge.activityWord) }) : null,
        points: success ? Number(challenge.pointsAwarded) || 0 : 0,
        drinkers: [],
        sips: resolvedPenaltySips,
      };
    } else if (isSynchronizedSip) {
      const success = challenge.result === 'completed';
      const syncTarget = getSipSyncTarget(teamPlayers.length);
      const targetSummary = syncTarget.required < syncTarget.total
        ? t('challenge.party.sipTargetPartial', syncTarget)
        : t('challenge.party.sipTargetAll', syncTarget);
      const juryVotes = (challenge.sipJuryTeamIds || [])
        .filter((id) => typeof challenge.sipVotes?.[id] === 'boolean')
        .map((id) => {
          const label = gamePieces.find((piece) => piece.id === id)?.label || id;
          return `${label} · ${challenge.sipVotes[id] ? t('challenge.party.yes') : t('challenge.party.no')}`;
        });
      result = {
        success,
        title: success ? t('challenge.party.syncTitle') : t('challenge.party.syncFailTitle'),
        detail: juryVotes.join('   /   ') || (success ? t('challenge.party.syncDetail', { target: targetSummary }) : null),
        points: challenge.pointsAwarded ?? 0,
        drinkers: getDrinkers('wholeTeam'),
        // One sip per player either way; without a count the card hides the names.
        sips: 1,
        drinkHeading: success ? t('challenge.party.syncHeadingTaken') : t('challenge.party.syncHeadingExtra'),
      };
    } else if (isHiveMindActivity) {
      const success = challenge.result === 'completed';
      const misses = Number(challenge.hiveMisses) || 0;
      const attempts = misses + 1;
      result = {
        success,
        title: success ? t('challenge.party.hiveTitle') : t('challenge.party.hiveNoPoints'),
        detail: success
          ? t('challenge.party.hiveMatchAt', { attempt: attempts })
          : t('challenge.party.hiveMatchLate', { attempt: attempts, max: HIVE_MIND_MAX_SCORED_ATTEMPTS }),
        points: success ? Number(challenge.pointsAwarded) || 0 : 0,
        drinkers: misses > 0 ? getDrinkers('wholeTeam') : [],
        sips: misses,
      };
    } else if (isPersonalMatchChallenge) {
      const success = challenge.result === 'matched';
      const options = Array.isArray(challenge.personalQuestionOptions) ? challenge.personalQuestionOptions : [];
      const answer = tc(options[Number(challenge.selectedAnswerIndex)]) || t('challenge.match.unknown');
      const guess = Number.isInteger(challenge.teamGuessIndex) ? tc(options[challenge.teamGuessIndex]) : null;
      result = {
        success,
        title: success ? t('challenge.match.perfectMatch') : t('challenge.match.notAMatch'),
        detail: success
          ? t('challenge.match.answerDetail', { answer })
          : t('challenge.match.answerGuessDetail', { answer, guess: guess || t('challenge.match.timeRanOut') }),
        points: points(success),
        drinkers: getDrinkers(success
          ? (challenge.drinkRules?.success || 'target')
          : (challenge.drinkRules?.failure || 'teamExceptTarget')),
      };
    } else {
      const success = challenge.result === 'completed';
      result = {
        success,
        title: success ? t('challenge.card.completedTitle') : t('challenge.card.failedTitle'),
        detail: challengeTitle,
        points: challenge.pointsAwarded ?? null,
        drinkers: getDrinkers(success ? challenge.drinkRules?.success : (challenge.drinkRules?.failure || 'wholeTeam')),
      };
    }

    return (
      <WordResult
        sips={resolvedPenaltySips}
        {...result}
        {...resultBand}
      />
    );
  };

  const renderCountryWordContent = () => {
    if (skippedPhoneHandoff) {
      return (
        <View style={styles.wordCenteredContent}>
          <Text style={[styles.title, compact && styles.titleCompact, roomy && styles.titleRoomy]}>{t('challenge.word.skippedTitle')}</Text>
          <Text style={[styles.prompt, compact && styles.promptCompact, roomy && styles.promptRoomy]}>
            {t('challenge.word.skippedCopy')}
          </Text>
        </View>
      );
    }

    if (!activeWordPerformer && challengeStage !== 'result') {
      if (challengeStage === 'playing') {
        return (
          <View style={styles.wordCenteredContent}>
            <Text style={[styles.title, compact && styles.titleCompact, roomy && styles.titleRoomy, styles.wordWatchTitle]}>
              {isExplaining
                ? t('challenge.word.getReady')
                : challenge.selectedPlayerName
                  ? t('challenge.word.isDescribing', { name: challenge.selectedPlayerName.toUpperCase() })
                  : t('challenge.word.guessTheWord')}
            </Text>
            <Text style={[styles.countdown, isHostDisplay && styles.countdownHost]}>
              {`00:${String(remainingSeconds).padStart(2, '0')}`}
            </Text>
            <Text style={[styles.prompt, compact && styles.promptCompact, roomy && styles.promptRoomy, styles.wordWatchPrompt]}>
              {isExplaining
                ? t('challenge.word.readInstructions')
                : t('challenge.word.guessBeforeTime')}
            </Text>
          </View>
        );
      }

      return (
        <TextArea
          fit={isHostDisplay}
          style={styles.textScroll}
          contentContainerStyle={styles.wordWatchScrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.title, compact && styles.titleCompact, roomy && styles.titleRoomy]}>
            {t('challenge.word.passPhoneTitle')}
          </Text>
          {challengeTitle ? <Text style={[styles.inProgressName, roomy && styles.inProgressNameRoomy]}>{challengeTitle}</Text> : null}
          <Text style={[styles.prompt, compact && styles.promptCompact, roomy && styles.promptRoomy]}>
            {challenge.selectedPlayerName
              ? t('challenge.word.passPhoneCopy', { name: challenge.selectedPlayerName })
              : t('challenge.word.watchReadyCopy')}
          </Text>
          <View style={[styles.hostRulesBox, compact && styles.hostRulesBoxCompact]}>
            <View style={styles.explanationBadge}>
              <Text style={styles.explanationBadgeText}>{t('challenge.word.howItWorks')}</Text>
            </View>
            <View style={styles.explanationList}>
              {COUNTRY_WORD_RULE_KEYS.map((rule) => (
                <View key={rule} style={styles.explanationItem}>
                  <Text style={styles.bulletPoint}>▸</Text>
                  <Text
                    style={[
                      styles.explanationText,
                      compact && styles.explanationTextCompact,
                      isHostDisplay && styles.explanationTextHost,
                    ]}
                  >
                    {t(rule)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
          {challenge.selectedPlayerName ? (
            <View style={styles.wordStatusChip}>
              <Text style={styles.wordStatusChipText}>
                {t('challenge.word.waitingForName', { name: challenge.selectedPlayerName.toUpperCase() })}
              </Text>
            </View>
          ) : null}
        </TextArea>
      );
    }

    if (challengeStage === 'intro' || challengeStage === 'secret') {
      return (
        <View style={styles.wordCenteredContent}>
          <Text style={[styles.title, compact && styles.titleCompact, roomy && styles.titleRoomy]}>{t('challenge.word.passPhoneTitle')}</Text>
          <Text style={[styles.prompt, compact && styles.promptCompact, roomy && styles.promptRoomy]}>
            {t('challenge.word.passPhoneCopy', { name: challenge.selectedPlayerName })}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('challenge.word.startLabel', { name: challenge.selectedPlayerName })}
            style={({ pressed }) => [styles.wordActionButton, pressed && styles.completeButtonPressed]}
            onPress={() => onChallengeAction?.('start')}
          >
            <Text style={styles.wordActionText}>{t('challenge.card.start')}</Text>
          </Pressable>
        </View>
      );
    }

    if (challengeStage === 'playing') {
      return (
        <View style={styles.wordCenteredContent}>
          <Text style={[styles.title, compact && styles.titleCompact, roomy && styles.titleRoomy]}>
            {isExplaining ? t('challenge.word.getReady') : t('challenge.word.guessTheWord')}
          </Text>
          <View style={styles.secretWordBox}>
            <Text style={styles.secretWord}>
              {isExplaining ? '••••••••••' : tc(challenge.secretWord)}
            </Text>
          </View>
          <Text style={styles.wordRules}>
            {isExplaining
              ? t('challenge.word.readInstructions')
              : t('challenge.word.describeRule')}
          </Text>
          <Text style={styles.countdown}>{`00:${String(remainingSeconds).padStart(2, '0')}`}</Text>
          <View style={styles.wordResultActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('challenge.word.markGuessedLabel')}
              disabled={isExplaining}
              style={({ pressed }) => [
                styles.wordActionButton,
                styles.guessedButton,
                isExplaining && styles.completeButtonDisabled,
                pressed && !isExplaining && styles.completeButtonPressed,
              ]}
              onPress={() => onChallengeAction?.('guessed')}
            >
              <Text style={styles.wordActionText}>{t('challenge.word.guessed')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('challenge.word.markNotGuessedLabel')}
              disabled={isExplaining}
              style={({ pressed }) => [
                styles.wordActionButton,
                styles.failedButton,
                isExplaining && styles.completeButtonDisabled,
                pressed && !isExplaining && styles.completeButtonPressed,
              ]}
              onPress={() => onChallengeAction?.('failed')}
            >
              <Text style={styles.wordActionText}>{t('challenge.word.notGuessed')}</Text>
            </Pressable>
          </View>
        </View>
      );
    }

    return null;
  };

  const popup = (
    <View
      style={[
        styles.overlay,
        {
          paddingTop: overlayPaddingTop,
          paddingBottom: overlayPaddingBottom,
          paddingLeft: overlayPaddingLeft,
          paddingRight: overlayPaddingRight,
        },
      ]}
      pointerEvents="auto"
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.backdropDim, backdropAnimatedStyle]}
      />
      <Animated.View
        renderToHardwareTextureAndroid={!ready || tearing}
        shouldRasterizeIOS={!ready || tearing}
        style={[styles.cardShadow, { width: cardWidth, height: cardHeight }, flyWrapperStyle]}
      >
        <Animated.View
          pointerEvents={ready ? 'auto' : 'none'}
          style={[styles.frontFace, frontFaceAnimatedStyle]}
        >
          <View style={[styles.scrollContent, expandedInteractive && styles.scrollContentExpanded]}>
            <Animated.View
              renderToHardwareTextureAndroid={tearing}
              style={[
                styles.stubWrap,
                compact && styles.stubWrapCompact,
                expandedInteractive && styles.stubWrapHidden,
                tearStubStyle,
              ]}
            >
              <View pointerEvents="none" style={styles.stubShadow} />
              <View style={[styles.stub, compact && styles.stubCompact]}>
              <FlagStrip country={challenge.country} />
              <Perforation />
              <SnowCap />
              <ScrollView style={styles.stubScroll} contentContainerStyle={styles.stubContent}>
                <Text numberOfLines={1} style={styles.stubLabel}>
                  {isQuizChallenge ? t('challenge.card.typeQuiz') : isGeoGuessrChallenge && challenge.roadsideDuel
                    ? t('challenge.card.typeRoadsideDuel')
                    : isGeoGuessrChallenge
                      ? t('challenge.card.typePlaceDuel')
                      : isSizeItUpChallenge
                        ? t('challenge.card.typeSize')
                        : isPersonalMatchChallenge
                          ? t('challenge.card.typeMatch')
                          : isCharadesActivity
                            ? t('challenge.card.typeCharades')
                            : isHiveMindActivity
                              ? t('challenge.card.typeHiveMind')
                              : isSynchronizedSip ? t('challenge.card.typeSyncSip') : t('challenge.card.typeCountry')}
                </Text>
                {challenge.landmark ? (
                  <View style={styles.landmark}>
                    <CityLandmark name={challenge.landmark} width={landmarkWidth} />
                  </View>
                ) : null}
                <Text
                  allowFontScaling={false}
                  numberOfLines={countryName.lines}
                  style={[styles.country, { fontSize: countryName.fontSize, lineHeight: countryName.fontSize * LINE_HEIGHT }]}
                >
                  {countryName.text}
                </Text>
                {challenge.city ? <Text style={styles.city}>{tc(challenge.city)}</Text> : null}
                {challenge.landmark ? null : <View style={styles.stubSpacer} />}
                <View style={styles.teamBadge}>
                  <Text style={styles.teamBadgeText}>{teamLabel}</Text>
                </View>
              </ScrollView>
              {!isSipHostDisplay && (
                <View style={styles.buttonWrap}>
                  {autoAdvanceSeconds !== null ? (
                    <View style={styles.autoAdvanceRow}>
                      <Text style={styles.autoAdvanceText}>{t('challenge.card.nextTurnIn', { seconds: autoAdvanceSeconds })}</Text>
                      {canComplete ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('challenge.card.cancelAutoAdvanceLabel')}
                          onPress={onCancelAutoAdvance}
                          style={({ pressed }) => [
                            styles.cancelAutoAdvanceButton,
                            pressed && styles.completeButtonPressed,
                          ]}
                        >
                          <Text style={styles.cancelAutoAdvanceText}>{t('challenge.card.cancel')}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={canFinishChallenge
                      ? (party?.onShowResultSign
                        ? t('challenge.card.showResultLabel')
                        : (challenge.isDetour
                          ? t('challenge.card.completeDetourLabel')
                          : t('challenge.card.completeNextTurnLabel')))
                      : canComplete
                        ? t('challenge.card.completeFirstLabel')
                        : t('challenge.card.waitingToCompleteLabel', { team: teamLabel })}
                    disabled={!canFinishChallenge || tearing || !ready}
                    onPress={handleComplete}
                    style={({ pressed }) => [
                      styles.completeButton,
                      !canFinishChallenge && styles.completeButtonDisabled,
                      pressed && styles.completeButtonPressed,
                    ]}
                  >
                    <Text style={styles.completeButtonText}>
                      {canFinishChallenge
                        ? (party?.onShowResultSign
                          ? t('challenge.card.showResult')
                          : (challenge.isDetour ? t('challenge.card.continueDetour') : t('challenge.card.nextTurn')))
                        : canComplete && (isPersonalMatchChallenge || isCharadesActivity || isHiveMindActivity || isSynchronizedSip)
                          ? t('challenge.card.inProgress')
                          : waitsForSign ? t('challenge.card.theAnswer') : t('challenge.card.watching')}
                    </Text>
                    {canFinishChallenge || waitsForSign ? null : (
                      <Text style={styles.completeButtonSubText}>{canComplete ? t('challenge.card.finishChallenge') : t('challenge.card.waitingFor', { team: teamLabel })}</Text>
                    )}
                  </Pressable>
                </View>
              )}
              </View>
              <SantaHat width={52} rotate={-22} style={{ left: -18, top: -20 }} />
            </Animated.View>

            <Animated.View
              renderToHardwareTextureAndroid={tearing}
              style={[styles.bodyWrap, tearBodyStyle]}
            >
              <View pointerEvents="none" style={[styles.bodyShadow, expandedInteractive && styles.bodyShadowExpanded]} />
              <View style={[styles.body, compact && styles.bodyCompact, expandedInteractive && styles.bodyExpanded, usesWordResult && styles.bodyFlush]}>
              <SnowCap />
              {isResultCard ? null : (
                <View style={styles.bodyHeader}>
                  {tight ? null : <Text style={styles.missionCode}>{missionCode}</Text>}
                  {isGeoGuessrChallenge ? (
                    <View style={styles.penaltySummaryChip}>
                      <Text style={styles.penaltySummaryText}>
                        {t('challenge.card.penaltyRange', {
                          min: GEO_GUESSR_MIN_PENALTY_SIPS,
                          max: GEO_GUESSR_MAX_PENALTY_SIPS,
                        })}
                      </Text>
                    </View>
                  ) : !isQuizChallenge && resolvedPenaltySips > 0 ? (
                    <View style={styles.penaltySummaryChip}>
                      <Text style={styles.penaltySummaryText}>
                        {t('challenge.card.penalty', { count: resolvedPenaltySips })}
                      </Text>
                    </View>
                  ) : null}
                  {timer ? (
                    <View style={styles.timerChip}>
                      <Text style={styles.timerChipText}>{timer}</Text>
                    </View>
                  ) : null}
                </View>
              )}
              {usesWordResult ? renderResult() : isGeoGuessrChallenge ? (
                <GeoGuessrDuelView
                  resultBand={resultBand}
                  key={geoRoundId || challengeKey}
                  canComplete={canComplete}
                  challenge={challenge}
                  compact={compact}
                  gamePieces={gamePieces}
                  isSpectatorDisplay={isTvGeoSpectator}
                  isTeamLeader={isTeamLeader}
                  localTeamId={localTeamId}
                  multiplayerEnabled={multiplayerEnabled}
                  onChallengeAction={onChallengeAction}
                  hidesDrinks={waitsForSign}
                  personalTimer={hasPersonalGeoTimer}
                  personalPinLocked={Boolean(geoPlayer?.guess)}
                  personalSpectator={hasPersonalGeoTimer && !geoPlayer}
                  remainingSeconds={hasPersonalGeoTimer ? geoRemainingSeconds : remainingSeconds}
                  stage={challengeStage}
                />
              ) : isSizeItUpChallenge ? (
                <SizeItUpView
                  hidesDrinks={waitsForSign}
                  resultBand={resultBand}
                  canComplete={canComplete && !isHostDisplay}
                  canFinalizeTimeout={canFinalizeTimeout}
                  challenge={challenge}
                  compact={compact}
                  getNow={getNow}
                  onChallengeAction={onChallengeAction}
                  remainingSeconds={remainingSeconds}
                  showLiveEstimate={isHostDisplay}
                />
              ) : isPersonalMatchChallenge ? (
                <PersonalMatchView
                  canComplete={canComplete}
                  challengeTitle={challengeTitle}
                  challenge={challenge}
                  compact={compact}
                  isHostScreen={isHostDisplay}
                  onChallengeAction={onChallengeAction}
                  penaltySips={resolvedPenaltySips}
                  stage={challengeStage}
                />
              ) : isQuizChallenge ? (
                <QuizView key={challenge.quizRoundId} challenge={challenge} canComplete={canComplete && ready}
                  gamePieces={gamePieces} hidden={Boolean(party?.large)} onChallengeAction={onChallengeAction} teamLabel={teamLabel} />
              ) : isPartyActivity ? (
                <PartyActivityView key={challenge.activityRoundId} activeTeamId={activeTeamId}
                  betCount={party?.betCount ?? null} challenge={challenge}
                  canComplete={canComplete} canVote={isTeamLeader && canFinalizeTimeout} getNow={getNow}
                  isHost={isHost} ready={ready}
                  compact={compact} gamePieces={gamePieces} isHostScreen={isHostDisplay}
                  localTeamId={localTeamId} missionCode={missionCode} multiplayerEnabled={multiplayerEnabled}
                  onAction={onChallengeAction} remainingSeconds={remainingSeconds}
                  teamMembers={teamMembers} />
              ) : isCountryWordChallenge ? renderCountryWordContent() : (
                <>
                  {/* Only the text scrolls, so the outcome buttons stay on screen on a small phone. */}
                  <TextArea fit={isHostDisplay} top style={styles.textScroll} showsVerticalScrollIndicator>
                  {challenge.selectedPlayerName && party ? (
                    <Text style={styles.missionCode}>{t('challenge.card.performer', { name: challenge.selectedPlayerName === UNKNOWN_PERFORMER_NAME ? tc(challenge.selectedPlayerName) : challenge.selectedPlayerName })}</Text>
                  ) : challenge.selectedPlayerName && canComplete ? (
                    <View style={[styles.phoneHandoff, compact && styles.phoneHandoffCompact]}>
                      <Text style={styles.phoneHandoffLabel}>{tight ? t('challenge.card.passTo') : t('challenge.card.passPhoneTo')}</Text>
                      <Text style={[styles.phoneHandoffName, compact && styles.phoneHandoffNameCompact]}>{challenge.selectedPlayerName.toUpperCase()}</Text>
                      {compact ? null : (
                        <Text style={styles.phoneHandoffRole}>
                          {t('challenge.card.roleForChallenge', { role: String(getRoleLabel(challenge.targetRole || 'player')).toUpperCase() })}
                        </Text>
                      )}
                    </View>
                  ) : null}
                  {/* A phone in landscape is both compact and roomy: keep the text small enough to fit. */}
                  <Text style={[styles.title, compact ? styles.titleCompact : roomy && styles.titleRoomy, tight && styles.titleTight]}>{challengeTitle}</Text>
                  <Text style={[styles.prompt, smallPrompt && styles.promptCompact, !compact && roomy && styles.promptRoomy]}>{challengePrompt}</Text>
                  {tight && !party ? (
                    <Text style={[styles.penaltyText, styles.penaltyTextCompact, styles.penaltyTextTight]}>{failureCopy}</Text>
                  ) : null}
                  </TextArea>
                  {partySeconds > 0 ? (
                    <CardTimer
                      key={party.turnNumber}
                      canStart={canComplete}
                      large={party.large}
                      onStart={party.onStartTimer}
                      onTimeout={canComplete && challenge?.stage ? () => onChallengeAction?.('FAILED') : undefined}
                      seconds={partySeconds}
                      started={party.timerStarted}
                    />
                  ) : null}
                  {/* On a phone the penalty is in the header; the instructions need the room. */}
                  {(!party && !tight) || party?.large ? (
                    <View style={[styles.penaltyBox, compact && styles.penaltyBoxCompact]}>
                      {compact ? null : (
                        <View style={styles.penaltyTag}>
                          <Text style={styles.penaltyTagText}>{getPenaltyTag(challenge, difficulty)}</Text>
                        </View>
                      )}
                      <Text style={[styles.penaltyText, compact && styles.penaltyTextCompact]}>
                        {failureCopy}
                      </Text>
                    </View>
                  ) : null}
                  {challenge?.stage && !waitsForStart ? (
                    <View style={styles.wordResultActions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('challenge.card.markCompletedLabel')}
                        disabled={!canComplete}
                        style={({ pressed }) => [
                          styles.wordActionButton,
                          tight && styles.wordActionButtonTight,
                          styles.guessedButton,
                          !canComplete && styles.completeButtonDisabled,
                          pressed && canComplete && styles.completeButtonPressed,
                        ]}
                        onPress={() => onChallengeAction?.('COMPLETED')}
                      >
                        <Text style={styles.wordActionText}>{t('challenge.card.completed')}</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('challenge.card.markFailedLabel')}
                        disabled={!canComplete}
                        style={({ pressed }) => [
                          styles.wordActionButton,
                          tight && styles.wordActionButtonTight,
                          styles.failedButton,
                          !canComplete && styles.completeButtonDisabled,
                          pressed && canComplete && styles.completeButtonPressed,
                        ]}
                        onPress={() => onChallengeAction?.('FAILED')}
                      >
                        <Text style={styles.wordActionText}>{t('challenge.card.failed')}</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </>
              )}
              </View>
            </Animated.View>
          </View>
          {isExplaining && (
            <View style={styles.explanationOverlay} pointerEvents="auto">
              <View style={styles.explanationDim} />
              <View
                style={[
                  styles.explanationModalWrap,
                  compact && styles.explanationModalWrapCompact,
                  isHostDisplay && styles.explanationModalWrapHost,
                ]}
              >
                <View style={styles.explanationShadow} />
                <View
                  style={[
                    styles.explanationCard,
                    compact && styles.explanationCardCompact,
                    isHostDisplay && styles.explanationCardHost,
                  ]}
                >
                  <View style={styles.explanationHeader}>
                    <View style={styles.explanationBadge}>
                      <Text style={styles.explanationBadgeText}>{t('challenge.word.rules')}</Text>
                    </View>
                    <Text numberOfLines={1} style={styles.explanationPlayer}>
                      {challenge.selectedPlayerName
                        ? t('challenge.word.playersTurn', { name: challenge.selectedPlayerName.toUpperCase() })
                        : t('challenge.word.yourTurn')}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.explanationTitle,
                      compact && styles.explanationTitleCompact,
                      isHostDisplay && styles.explanationTitleHost,
                    ]}
                  >
                    {t('challenge.word.whatToDo')}
                  </Text>

                  <View style={[styles.explanationList, isHostDisplay && styles.explanationListHost]}>
                    {COUNTRY_WORD_RULE_KEYS.map((rule) => (
                      <View key={rule} style={styles.explanationItem}>
                        <Text style={[styles.bulletPoint, isHostDisplay && styles.bulletPointHost]}>▸</Text>
                        <Text
                          style={[
                            styles.explanationText,
                            compact && styles.explanationTextCompact,
                            isHostDisplay && styles.explanationTextHost,
                          ]}
                        >
                          {t(rule)}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.explanationFooter}>
                    <View style={styles.countdownBadge}>
                      <Text style={styles.countdownBadgeLabel}>{t('challenge.word.revealsIn')}</Text>
                      <Text style={styles.countdownBadgeNumber}>{explanationSeconds}s</Text>
                    </View>
                    {canDismissExplanation ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('challenge.word.skipInstructionsLabel')}
                        disabled={!ready || dismissingExplanation}
                        onPress={handleDismissExplanation}
                        style={({ pressed }) => [
                          styles.explanationDismissButton,
                          compact && styles.explanationDismissButtonCompact,
                          (!ready || dismissingExplanation) && styles.completeButtonDisabled,
                          pressed && ready && !dismissingExplanation && styles.completeButtonPressed,
                        ]}
                      >
                        <Text style={styles.explanationDismissText}>{t('challenge.word.skip')}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>
            </View>
          )}
        </Animated.View>
        {!ready && <CardBack compact={compact} style={backFaceAnimatedStyle} />}
      </Animated.View>
    </View>
  );
  return <HostZoom zIndex={30} zoom={hostZoom}>{popup}</HostZoom>;
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
    elevation: 30,
  },
  cardShadow: {
    alignSelf: 'center',
  },
  frontFace: {
    flex: 1,
  },
  backdropDim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(8, 12, 18, 0.68)',
  },
  cardBackOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  cardBackShadow: {
    position: 'absolute',
    left: 8,
    right: 0,
    top: 8,
    bottom: 0,
    borderRadius: 12,
    backgroundColor: '#111111',
  },
  cardBackFace: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 8,
    bottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 4,
    borderColor: '#111111',
    backgroundColor: '#FFF1CD',
    overflow: 'hidden',
  },
  cardBackStrip: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 9,
  },
  cardBackStripLeft: {
    left: 0,
    borderRightWidth: 3,
    borderRightColor: '#111111',
  },
  cardBackStripRight: {
    right: 0,
    borderLeftWidth: 3,
    borderLeftColor: '#111111',
  },
  cardBackStud: {
    position: 'absolute',
    width: 10,
    height: 10,
    backgroundColor: '#2C3E50',
    borderWidth: 2,
    borderColor: '#111111',
  },
  studTopLeft: { top: 18, left: 28 },
  studTopRight: { top: 18, right: 28 },
  studBottomLeft: { bottom: 18, left: 28 },
  studBottomRight: { bottom: 18, right: 28 },
  logoHalo: {
    width: 128,
    height: 128,
    borderRadius: 64,
    backgroundColor: '#FAF3E0',
    borderWidth: 4,
    borderColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#111111',
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  logoHaloCompact: {
    width: 84,
    height: 84,
    borderRadius: 42,
  },
  cardBackLogo: {
    width: 100,
    height: 100,
  },
  cardBackLogoCompact: {
    width: 64,
    height: 64,
  },
  cardBackBrand: {
    marginTop: 14,
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 22,
    lineHeight: 30,
    textAlign: 'center',
    textShadowColor: '#1BA39C',
    textShadowOffset: { width: 3, height: 3 },
    textShadowRadius: 0,
  },
  cardBackBrandCompact: {
    marginTop: 6,
    fontSize: 15,
    lineHeight: 20,
  },
  cardBackTag: {
    marginTop: 10,
    paddingVertical: 5,
    paddingHorizontal: 14,
    borderRadius: 6,
    backgroundColor: '#1BA39C',
    borderWidth: 3,
    borderColor: '#111111',
    shadowColor: '#111111',
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  cardBackTagText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 9,
    textTransform: 'uppercase',
  },
  stubShadow: {
    position: 'absolute',
    left: 8,
    right: -8,
    top: 8,
    bottom: -8,
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 12,
    backgroundColor: '#111111',
  },
  bodyShadow: {
    position: 'absolute',
    left: 0,
    right: -8,
    top: 8,
    bottom: -8,
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
    backgroundColor: '#111111',
  },
  bodyShadowExpanded: {
    left: 8,
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 12,
  },
  stubWrap: {
    width: STUB_WIDTH,
  },
  stubWrapCompact: {
    width: STUB_WIDTH_COMPACT,
  },
  stubWrapHidden: {
    display: 'none',
  },
  bodyWrap: {
    flex: 1,
  },
  scrollContent: {
    flex: 1,
    paddingRight: 8,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  scrollContentExpanded: {
    paddingRight: 8,
    paddingBottom: 8,
  },
  stub: {
    flex: 1,
    borderWidth: 4,
    borderRightWidth: 0,
    borderColor: '#111111',
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 12,
    overflow: 'hidden',
    paddingTop: 14,
    paddingBottom: 14,
    paddingLeft: 26,
    paddingRight: 14,
    alignItems: 'center',
    backgroundColor: '#2C3E50',
  },
  stubCompact: {
    paddingTop: 10,
    paddingBottom: 10,
    paddingLeft: 22,
    paddingRight: 10,
  },
  stubScroll: {
    flex: 1,
    minHeight: 0,
    alignSelf: 'stretch',
  },
  stubContent: {
    flexGrow: 1,
    alignItems: 'center',
  },
  flagStrip: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 9,
    borderRightWidth: 3,
    borderRightColor: '#111111',
  },
  stubLabel: {
    color: '#FFF1CD',
    fontFamily: 'dogicapixel',
    fontSize: 8,
    lineHeight: 12,
    textTransform: 'uppercase',
  },
  landmark: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 8,
  },
  country: {
    marginTop: 6,
    color: '#FFF1CD',
    fontFamily: 'dogicapixelbold',
    textAlign: 'center',
  },
  city: {
    marginTop: 4,
    color: '#9FB3C8',
    fontFamily: 'dogicapixel',
    fontSize: 9,
    textTransform: 'uppercase',
  },
  stubSpacer: {
    flex: 1,
    minHeight: 8,
  },
  teamBadge: {
    paddingVertical: 5,
    paddingHorizontal: 12,
    backgroundColor: '#FFF1CD',
    borderRadius: 999,
    borderWidth: 3,
    borderColor: '#111111',
  },
  teamBadgeText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 9,
    textTransform: 'uppercase',
  },
  buttonWrap: {
    alignSelf: 'stretch',
    flexShrink: 0,
    marginTop: 10,
  },
  autoAdvanceRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    marginBottom: 5,
  },
  autoAdvanceText: {
    color: '#FFF1CD',
    fontFamily: 'dogicapixelbold',
    fontSize: 9,
  },
  cancelAutoAdvanceButton: {
    backgroundColor: '#FFF1CD',
    borderColor: '#111111',
    borderRadius: 4,
    borderWidth: 2,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  cancelAutoAdvanceText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
  },
  completeButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingTop: 11,
    paddingBottom: 8,
    backgroundColor: '#1BA39C',
    borderRadius: 10,
    borderWidth: 3,
    borderColor: '#111111',
    borderBottomWidth: 7,
  },
  completeButtonPressed: {
    transform: [{ translateY: 2 }],
    opacity: 0.88,
  },
  completeButtonDisabled: {
    opacity: 0.55,
  },
  completeButtonText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  completeButtonSubText: {
    marginTop: 3,
    color: '#111111',
    fontFamily: 'dogicapixel',
    fontSize: 7,
    lineHeight: 11,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  body: {
    flex: 1,
    borderWidth: 4,
    borderLeftWidth: 0,
    borderColor: '#111111',
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
    backgroundColor: '#FFF1CD',
    overflow: 'hidden',
    paddingVertical: 18,
    paddingLeft: 24,
    paddingRight: 20,
  },
  bodyExpanded: {
    borderLeftWidth: 4,
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  bodyCompact: {
    paddingVertical: 12,
    paddingLeft: 18,
    paddingRight: 14,
  },
  bodyFlush: {
    paddingVertical: 0,
    paddingLeft: 0,
    paddingRight: 0,
  },
  bodyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  missionCode: {
    color: '#4A5A6B',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textTransform: 'uppercase',
  },
  phoneHandoff: {
    alignSelf: 'stretch',
    alignItems: 'center',
    backgroundColor: '#FFD700',
    borderWidth: 2,
    borderColor: '#111111',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 8,
  },
  phoneHandoffLabel: {
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    color: '#E8412F',
  },
  phoneHandoffName: {
    fontFamily: 'dogicapixelbold',
    fontSize: 14,
    color: '#111111',
    marginTop: 3,
  },
  phoneHandoffRole: {
    fontFamily: 'dogicapixel',
    fontSize: 7,
    color: '#2C3E50',
    marginTop: 3,
  },
  phoneHandoffCompact: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 10,
    marginTop: 6,
    marginBottom: 0,
    paddingVertical: 4,
  },
  phoneHandoffNameCompact: {
    marginTop: 0,
    fontSize: 11,
  },
  timerChip: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    backgroundColor: '#FAF3E0',
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#111111',
  },
  timerChipText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 9,
    textTransform: 'uppercase',
  },
  penaltySummaryChip: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    backgroundColor: '#FFD166',
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#111111',
  },
  penaltySummaryText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 7,
    textTransform: 'uppercase',
  },
  title: {
    marginTop: 12,
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 20,
    lineHeight: 27,
    textTransform: 'uppercase',
  },
  titleRoomy: {
    marginTop: 16,
    fontSize: 24,
    lineHeight: 32,
  },
  titleCompact: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 21,
  },
  titleTight: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 16,
  },
  prompt: {
    marginTop: 10,
    color: '#111111',
    fontFamily: 'dogicapixel',
    fontSize: 13,
    lineHeight: 21,
  },
  promptRoomy: {
    marginTop: 14,
    fontSize: 15,
    lineHeight: 25,
  },
  promptCompact: {
    marginTop: 6,
    fontSize: 11,
    lineHeight: 17,
  },
  textScroll: { flex: 1, minHeight: 0 },
  bodySpacer: {
    flex: 1,
    minHeight: 12,
  },
  wordCenteredContent: {
    flex: 1,
    justifyContent: 'center',
  },
  wordActionButton: {
    minHeight: 42,
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderBottomWidth: 6,
    borderColor: '#111111',
    borderRadius: 9,
    backgroundColor: '#1BA39C',
  },
  wordActionText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
    textAlign: 'center',
  },
  secretWordBox: {
    marginTop: 12,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: 3,
    borderColor: '#111111',
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
  },
  secretWord: {
    color: '#D71920',
    fontFamily: 'dogicapixelbold',
    fontSize: 18,
    lineHeight: 24,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  wordRules: {
    marginTop: 8,
    color: '#2C3E50',
    fontFamily: 'dogicapixel',
    fontSize: 8,
    lineHeight: 13,
    textAlign: 'center',
  },
  hiddenWord: {
    marginTop: 10,
    color: '#4A5A6B',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textAlign: 'center',
  },
  countdown: {
    marginTop: 8,
    color: '#D71920',
    fontFamily: 'dogicapixelbold',
    fontSize: 30,
    lineHeight: 36,
    textAlign: 'center',
  },
  countdownHost: {
    marginTop: 14,
    fontSize: 52,
    lineHeight: 62,
  },
  wordWatchScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 4,
  },
  wordWatchTitle: {
    textAlign: 'center',
  },
  wordWatchPrompt: {
    textAlign: 'center',
  },
  hostRulesBox: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#FAF3E0',
    borderRadius: 10,
    borderWidth: 3,
    borderColor: '#111111',
    alignItems: 'flex-start',
  },
  hostRulesBoxCompact: {
    marginTop: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderWidth: 2,
  },
  wordStatusChip: {
    alignSelf: 'center',
    marginTop: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#FAF3E0',
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#111111',
  },
  wordStatusChipText: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  wordActionButtonTight: {
    marginTop: 8,
  },
  wordResultActions: {
    flexDirection: 'row',
    gap: 8,
  },
  guessedButton: {
    flex: 1,
  },
  failedButton: {
    flex: 1,
    backgroundColor: '#E8412F',
  },
  inProgressName: {
    marginTop: 10,
    color: '#147A74',
    fontFamily: 'dogicapixelbold',
    fontSize: 12,
    lineHeight: 18,
    textTransform: 'uppercase',
  },
  inProgressNameRoomy: {
    fontSize: 16,
    lineHeight: 24,
  },
  penaltyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#FAF3E0',
    borderRadius: 10,
    borderWidth: 3,
    borderColor: '#111111',
  },
  penaltyBoxCompact: {
    marginTop: 6,
    paddingVertical: 4,
    borderWidth: 2,
  },
  penaltyTextCompact: {
    fontSize: 9,
    lineHeight: 13,
  },
  penaltyTextTight: {
    flex: 0,
    marginTop: 8,
  },
  penaltyTag: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#B3261E',
    borderRadius: 6,
    borderWidth: 3,
    borderColor: '#111111',
  },
  penaltyTagText: {
    color: '#FFFFFF',
    fontFamily: 'dogicapixelbold',
    fontSize: 11,
    textTransform: 'uppercase',
  },
  penaltyText: {
    flex: 1,
    color: '#111111',
    fontFamily: 'dogicapixel',
    fontSize: 11,
    lineHeight: 18,
  },
  perforation: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 4,
    justifyContent: 'space-around',
  },
  perforationDash: {
    width: 4,
    height: 8,
    backgroundColor: '#111111',
  },
  explanationOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  explanationDim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(8, 12, 18, 0.75)',
    borderRadius: 12,
  },
  explanationModalWrap: {
    width: '90%',
    maxWidth: 460,
    maxHeight: '94%',
  },
  explanationModalWrapCompact: {
    width: '92%',
    maxWidth: 440,
    maxHeight: '96%',
  },
  explanationModalWrapHost: {
    width: '92%',
    maxWidth: 560,
    maxHeight: '94%',
  },
  explanationShadow: {
    position: 'absolute',
    top: 6,
    left: 6,
    right: -6,
    bottom: -6,
    backgroundColor: '#111111',
    borderRadius: 12,
  },
  explanationCard: {
    borderRadius: 12,
    borderWidth: 4,
    borderColor: '#111111',
    backgroundColor: '#FFF1CD',
    paddingVertical: 14,
    paddingHorizontal: 18,
    overflow: 'hidden',
  },
  explanationCardCompact: {
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  explanationCardHost: {
    paddingVertical: 18,
    paddingHorizontal: 22,
  },
  explanationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  explanationBadge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    backgroundColor: '#1BA39C',
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#111111',
  },
  explanationBadgeText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textTransform: 'uppercase',
  },
  explanationPlayer: {
    color: '#4A5A6B',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textTransform: 'uppercase',
  },
  explanationTitle: {
    marginTop: 8,
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 14,
    lineHeight: 18,
    textTransform: 'uppercase',
  },
  explanationTitleCompact: {
    marginTop: 5,
    fontSize: 12,
    lineHeight: 16,
  },
  explanationTitleHost: {
    marginTop: 10,
    fontSize: 16,
    lineHeight: 22,
  },
  explanationList: {
    marginTop: 8,
    gap: 4,
  },
  explanationListHost: {
    marginTop: 10,
    gap: 7,
  },
  explanationItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  bulletPoint: {
    color: '#D71920',
    fontFamily: 'dogicapixelbold',
    fontSize: 9,
    lineHeight: 14,
  },
  bulletPointHost: {
    fontSize: 11,
    lineHeight: 18,
  },
  explanationText: {
    flex: 1,
    color: '#111111',
    fontFamily: 'dogicapixel',
    fontSize: 9,
    lineHeight: 14,
  },
  explanationTextCompact: {
    fontSize: 8,
    lineHeight: 12,
  },
  explanationTextHost: {
    fontSize: 11,
    lineHeight: 18,
  },
  explanationFooter: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  explanationDismissButton: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    backgroundColor: '#1BA39C',
    borderRadius: 6,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
  },
  explanationDismissButtonCompact: {
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  explanationDismissText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 9,
    textTransform: 'uppercase',
  },
  countdownBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#FAF3E0',
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#111111',
  },
  countdownBadgeLabel: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textTransform: 'uppercase',
  },
  countdownBadgeNumber: {
    color: '#D71920',
    fontFamily: 'dogicapixelbold',
    fontSize: 14,
    lineHeight: 18,
  },
});

export default ChallengePopup;
