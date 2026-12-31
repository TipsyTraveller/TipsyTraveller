import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isBotOnlyTeam } from '../constants/challenges';
import {
  canHostOverrideStarterRoll,
  STARTER_HOST_OVERRIDE_DELAY_MS,
  STARTER_TIE_PAUSE_MS,
  STARTER_WINNER_AUTO_ADVANCE_MS,
} from '../starterRoll';
import { useTranslation } from '../../shared/i18n/useTranslation';
import HostZoom, { useHostViewport } from './HostZoom';

// Classic 3x3 die pip grids for faces 1..6.
const PIP_LAYOUTS = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DieFace({ value, rolling = false, winner = false, large = false, compact = false }) {
  const size = large ? 96 : compact ? 54 : 68;
  const pipSize = large ? 17 : compact ? 9 : 12;
  const pips = PIP_LAYOUTS[value] || null;
  const wobble = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!rolling) {
      wobble.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wobble, { toValue: 1, duration: 90, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(wobble, { toValue: -1, duration: 90, easing: Easing.linear, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [rolling, wobble]);

  const rotate = wobble.interpolate({ inputRange: [-1, 1], outputRange: ['-10deg', '10deg'] });

  return (
    <Animated.View
      style={[
        styles.die,
        { width: size, height: size, borderRadius: Math.round(size * 0.2) },
        winner && styles.dieWinner,
        !pips && !rolling && styles.dieEmpty,
        { transform: [{ rotate }] },
      ]}
    >
      {pips ? (
        <View style={[styles.pipGrid, { padding: Math.round(size * 0.14) }]}>
          {Array.from({ length: 9 }, (_, cell) => (
            <View key={cell} style={styles.pipCell}>
              {pips.includes(cell) ? (
                <View style={[styles.pip, { width: pipSize, height: pipSize, borderRadius: pipSize / 2 }]} />
              ) : null}
            </View>
          ))}
        </View>
      ) : (
        <Text allowFontScaling={false} style={[styles.diePlaceholder, large && styles.diePlaceholderLarge]}>
          {rolling ? '···' : '?'}
        </Text>
      )}
    </Animated.View>
  );
}

/**
 * Monopoly-style 1-6 opening roll that randomly decides which team starts first.
 * Tied highest teams automatically enter a tie-breaker round until one winner remains.
 */
export default function StarterRollOverlay({
  gamePieces = [],
  getNow = Date.now,
  isHost = false,
  isTeamLeader = false,
  large = false,
  localMode = false,
  localTeamId = null,
  onAdvance,
  onRoll,
  starterRoll,
  teamMembers = {},
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { height, zoom } = useHostViewport(large, true);
  const compact = !large && height < 460;
  const [rollingTeamId, setRollingTeamId] = useState(null);
  const [pending, setPending] = useState(false);
  const [clock, setClock] = useState(() => getNow());
  const advanceRef = useRef(onAdvance);
  advanceRef.current = onAdvance;
  const advancedKeyRef = useRef(null);

  const round = Number(starterRoll?.round) || 1;
  const contenders = useMemo(
    () => (Array.isArray(starterRoll?.contenders) ? starterRoll.contenders : gamePieces.map((p) => p.id)),
    [gamePieces, starterRoll?.contenders]
  );
  const rolls = starterRoll?.rolls || {};
  const winnerTeamId = starterRoll?.winnerTeamId || null;
  const tieContenders = Array.isArray(starterRoll?.tieContenders) ? starterRoll.tieContenders : null;
  const resolvedAt = Number(starterRoll?.resolvedAt) || 0;
  const roundStartedAt = Number(starterRoll?.roundStartedAt || starterRoll?.startedAt) || 0;

  // Tick once when host override delay is reached so silent teams can be rolled by host.
  useEffect(() => {
    if (localMode || !isHost || winnerTeamId || tieContenders) return undefined;
    const target = roundStartedAt + STARTER_HOST_OVERRIDE_DELAY_MS;
    const remaining = target - getNow();
    if (remaining <= 0) {
      setClock(getNow());
      return undefined;
    }
    const timer = setTimeout(() => setClock(getNow()), remaining + 80);
    return () => clearTimeout(timer);
  }, [getNow, isHost, localMode, round, roundStartedAt, tieContenders, winnerTeamId]);

  // Automatically advance ties after a short pause and start gameplay after the winner reveal.
  useEffect(() => {
    if (!winnerTeamId && !tieContenders) return undefined;
    const key = `${round}:${winnerTeamId || tieContenders.join(',')}`;
    if (advancedKeyRef.current === key) return undefined;
    const shouldDrive = localMode || isHost || isTeamLeader;
    if (!shouldDrive) return undefined;
    const waitMs = winnerTeamId ? STARTER_WINNER_AUTO_ADVANCE_MS : STARTER_TIE_PAUSE_MS;
    const delay = Math.max(0, (resolvedAt + waitMs) - getNow()) + 120;
    const timer = setTimeout(() => {
      if (advancedKeyRef.current === key) return;
      advancedKeyRef.current = key;
      Promise.resolve(advanceRef.current?.({ force: false })).catch(() => {
        advancedKeyRef.current = null;
      });
    }, delay);
    return () => clearTimeout(timer);
  }, [getNow, isHost, isTeamLeader, localMode, resolvedAt, round, tieContenders, winnerTeamId]);

  const getLabel = (teamId) => gamePieces.find((piece) => piece.id === teamId)?.label || teamId;
  const hostOverrideReady = !localMode && isHost && canHostOverrideStarterRoll(starterRoll, clock);
  const unrolledContenders = contenders.filter((teamId) => rolls[teamId] == null);
  const nextLocalTeamId = localMode ? unrolledContenders[0] || null : null;
  const canRollOwnTeam = !localMode && !large && isTeamLeader && Boolean(localTeamId)
    && contenders.includes(localTeamId) && rolls[localTeamId] == null && !winnerTeamId && !tieContenders;
  const hostRollableTeams = !localMode && !large && isHost && !winnerTeamId && !tieContenders
    ? unrolledContenders.filter((teamId) => (
      teamId !== localTeamId && (isBotOnlyTeam(teamMembers, teamId) || hostOverrideReady)
    ))
    : [];

  const triggerRoll = async (teamId) => {
    if (pending || !teamId || winnerTeamId || tieContenders) return;
    setPending(true);
    setRollingTeamId(teamId);
    await new Promise((resolve) => setTimeout(resolve, 340));
    try {
      await onRoll?.({ teamId });
    } finally {
      setRollingTeamId(null);
      setPending(false);
    }
  };

  const triggerAdvance = async () => {
    if (pending) return;
    setPending(true);
    try {
      await onAdvance?.({ force: true });
    } finally {
      setPending(false);
    }
  };

  const statusText = winnerTeamId
    ? t('hud.starterRoll.winnerBanner', { team: getLabel(winnerTeamId), roll: rolls[winnerTeamId] })
    : tieContenders
      ? t('hud.starterRoll.tieBanner', { teams: tieContenders.map(getLabel).join(' & ') })
      : large
        ? t('hud.starterRoll.tvPrompt')
        : localMode && nextLocalTeamId
          ? t('hud.starterRoll.localPrompt', { team: getLabel(nextLocalTeamId) })
          : canRollOwnTeam
            ? t('hud.starterRoll.yourTurnPrompt', { team: getLabel(localTeamId) })
            : t('hud.starterRoll.waitingOthers');

  const overlay = (
    <View
      accessibilityViewIsModal
      style={[
        styles.backdrop,
        {
          paddingTop: Math.max(insets.top + 12, 16),
          paddingBottom: Math.max(insets.bottom + 12, 16),
          paddingLeft: Math.max(insets.left + 14, 16),
          paddingRight: Math.max(insets.right + 14, 16),
        },
      ]}
    >
      <View style={[styles.card, large && styles.cardLarge, compact && styles.cardCompact]}>
        <View style={styles.header}>
          <Text allowFontScaling={false} style={[styles.kicker, large && styles.kickerLarge]}>
            {round > 1
              ? t('hud.starterRoll.tiebreakerKicker', { round })
              : t('hud.starterRoll.kicker')}
          </Text>
          <Text allowFontScaling={false} style={[styles.title, large && styles.titleLarge, compact && styles.titleCompact]}>
            {t('hud.starterRoll.title')}
          </Text>
        </View>

        <View style={[styles.teamsRow, large && styles.teamsRowLarge]}>
          {gamePieces.map((piece) => {
            const isContender = contenders.includes(piece.id);
            const rolledValue = rolls[piece.id];
            const isWinner = winnerTeamId === piece.id;
            const isTied = Boolean(tieContenders?.includes(piece.id));
            const isRolling = rollingTeamId === piece.id;
            const clickableInLocal = localMode && isContender && rolledValue == null && !winnerTeamId && !tieContenders;

            return (
              <Pressable
                key={piece.id}
                disabled={!clickableInLocal || pending}
                onPress={clickableInLocal ? () => triggerRoll(piece.id) : undefined}
                style={[
                  styles.teamBox,
                  large && styles.teamBoxLarge,
                  compact && styles.teamBoxCompact,
                  !isContender && styles.teamBoxEliminated,
                  isWinner && styles.teamBoxWinner,
                  isTied && styles.teamBoxTied,
                ]}
              >
                <View style={[styles.teamStripe, { backgroundColor: piece.color || '#1BA39C' }]} />
                <View style={styles.teamInner}>
                  {piece.model?.image && !compact ? (
                    <Image
                      source={piece.model.image}
                      resizeMode="contain"
                      style={[styles.vehicle, large && styles.vehicleLarge]}
                    />
                  ) : null}
                  <Text
                    allowFontScaling={false}
                    numberOfLines={1}
                    style={[styles.teamLabel, large && styles.teamLabelLarge]}
                  >
                    {String(piece.label).toUpperCase()}
                  </Text>
                  <DieFace
                    compact={compact}
                    large={large}
                    rolling={isRolling}
                    value={rolledValue}
                    winner={isWinner}
                  />
                  <Text allowFontScaling={false} style={[styles.teamState, large && styles.teamStateLarge]}>
                    {!isContender
                      ? t('hud.starterRoll.out')
                      : isWinner
                        ? t('hud.starterRoll.startsFirst')
                        : isTied
                          ? t('hud.starterRoll.tied')
                          : rolledValue != null
                            ? t('hud.starterRoll.rolled', { roll: rolledValue })
                            : t('hud.starterRoll.waiting')}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.statusBox, winnerTeamId && styles.statusBoxWinner, tieContenders && styles.statusBoxTie]}>
          <Text allowFontScaling={false} style={[styles.statusText, large && styles.statusTextLarge]}>
            {statusText}
          </Text>
        </View>

        {!large ? (
          <View style={styles.actions}>
            {canRollOwnTeam ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('hud.starterRoll.rollButtonA11y')}
                disabled={pending}
                onPress={() => triggerRoll(localTeamId)}
                style={({ pressed }) => [styles.primaryButton, (pressed || pending) && styles.pressed]}
              >
                <Text allowFontScaling={false} style={styles.primaryButtonText}>
                  {t('hud.starterRoll.rollButton')}
                </Text>
              </Pressable>
            ) : null}

            {localMode && nextLocalTeamId && !winnerTeamId && !tieContenders ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('hud.starterRoll.rollForA11y', { team: getLabel(nextLocalTeamId) })}
                disabled={pending}
                onPress={() => triggerRoll(nextLocalTeamId)}
                style={({ pressed }) => [styles.primaryButton, (pressed || pending) && styles.pressed]}
              >
                <Text allowFontScaling={false} style={styles.primaryButtonText}>
                  {t('hud.starterRoll.rollFor', { team: getLabel(nextLocalTeamId) })}
                </Text>
              </Pressable>
            ) : null}

            {hostRollableTeams.map((teamId) => (
              <Pressable
                key={`host-roll-${teamId}`}
                accessibilityRole="button"
                disabled={pending}
                onPress={() => triggerRoll(teamId)}
                style={({ pressed }) => [styles.secondaryButton, (pressed || pending) && styles.pressed]}
              >
                <Text allowFontScaling={false} style={styles.secondaryButtonText}>
                  {t('hud.starterRoll.hostRollFor', { team: getLabel(teamId) })}
                </Text>
              </Pressable>
            ))}

            {(winnerTeamId || tieContenders) && (localMode || isHost || isTeamLeader) ? (
              <Pressable
                accessibilityRole="button"
                disabled={pending}
                onPress={triggerAdvance}
                style={({ pressed }) => [styles.primaryButton, (pressed || pending) && styles.pressed]}
              >
                <Text allowFontScaling={false} style={styles.primaryButtonText}>
                  {winnerTeamId ? t('hud.starterRoll.startGame') : t('hud.starterRoll.rollAgain')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
  return <HostZoom zIndex={880} zoom={zoom}>{overlay}</HostZoom>;
}

const INK = '#111111';
const NAVY = '#223144';

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 880,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(17, 25, 38, 0.72)',
  },
  card: {
    width: '100%',
    maxWidth: 640,
    backgroundColor: '#FFF1CD',
    borderColor: INK,
    borderWidth: 4,
    borderBottomWidth: 8,
    borderRadius: 16,
    padding: 18,
    gap: 14,
    alignItems: 'center',
  },
  cardLarge: { maxWidth: 1080, padding: 34, gap: 24 },
  cardCompact: { padding: 12, gap: 8 },
  header: { alignItems: 'center', gap: 4 },
  kicker: { fontFamily: 'dogicapixelbold', fontSize: 10, color: '#147A74', letterSpacing: 1 },
  kickerLarge: { fontSize: 16 },
  title: { fontFamily: 'dogicapixelbold', fontSize: 18, color: NAVY, textAlign: 'center' },
  titleLarge: { fontSize: 34 },
  titleCompact: { fontSize: 14 },
  teamsRow: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', justifyContent: 'center' },
  teamsRowLarge: { gap: 22 },
  teamBox: {
    flex: 1,
    backgroundColor: '#FAF3E0',
    borderColor: INK,
    borderWidth: 3,
    borderBottomWidth: 6,
    borderRadius: 12,
    overflow: 'hidden',
  },
  teamBoxLarge: { borderWidth: 4, borderBottomWidth: 8, borderRadius: 16 },
  teamBoxCompact: { borderBottomWidth: 4 },
  teamBoxEliminated: { opacity: 0.42 },
  teamBoxWinner: { borderColor: '#1BA39C', backgroundColor: '#FFF8D6' },
  teamBoxTied: { borderColor: '#D97706', backgroundColor: '#FFF5D6' },
  teamStripe: { height: 8, width: '100%' },
  teamInner: { alignItems: 'center', justifyContent: 'center', padding: 10, gap: 8 },
  vehicle: { width: 58, height: 34 },
  vehicleLarge: { width: 112, height: 64 },
  teamLabel: { fontFamily: 'dogicapixelbold', fontSize: 10, color: NAVY, textAlign: 'center' },
  teamLabelLarge: { fontSize: 18 },
  teamState: { fontFamily: 'dogicapixelbold', fontSize: 8, color: '#4A5A6B', textAlign: 'center' },
  teamStateLarge: { fontSize: 14 },
  die: {
    backgroundColor: '#FFFFFF',
    borderColor: INK,
    borderWidth: 3,
    borderBottomWidth: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dieWinner: { backgroundColor: '#FFD166' },
  dieEmpty: { backgroundColor: '#E9E2CC' },
  pipGrid: { flex: 1, width: '100%', flexDirection: 'row', flexWrap: 'wrap' },
  pipCell: { width: '33.33%', height: '33.33%', alignItems: 'center', justifyContent: 'center' },
  pip: { backgroundColor: NAVY },
  diePlaceholder: { fontFamily: 'dogicapixelbold', fontSize: 22, color: '#6B7280' },
  diePlaceholderLarge: { fontSize: 34 },
  statusBox: {
    alignSelf: 'stretch',
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: '#223144',
    borderColor: INK,
    borderWidth: 3,
    borderRadius: 10,
  },
  statusBoxWinner: { backgroundColor: '#1BA39C' },
  statusBoxTie: { backgroundColor: '#D97706' },
  statusText: { fontFamily: 'dogicapixelbold', fontSize: 11, lineHeight: 18, color: '#FFFFFF', textAlign: 'center' },
  statusTextLarge: { fontSize: 20, lineHeight: 32 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, alignSelf: 'stretch' },
  primaryButton: {
    minHeight: 46,
    paddingHorizontal: 22,
    paddingVertical: 12,
    backgroundColor: '#FFD166',
    borderColor: INK,
    borderWidth: 3,
    borderBottomWidth: 7,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { fontFamily: 'dogicapixelbold', fontSize: 12, color: INK },
  secondaryButton: {
    minHeight: 42,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FAF3E0',
    borderColor: INK,
    borderWidth: 3,
    borderBottomWidth: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: { fontFamily: 'dogicapixelbold', fontSize: 10, color: NAVY },
  pressed: { opacity: 0.72, transform: [{ translateY: 2 }] },
});
