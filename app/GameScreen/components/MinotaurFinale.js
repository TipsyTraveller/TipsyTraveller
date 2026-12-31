import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import {
  FINALE_DURATION_MS,
  FINALE_PREVIEW_MS,
  MAZE_ROUTE,
  MAZE_SYMBOLS,
  finaleComplete,
  mazeConnected,
} from '../minotaurFinale';
import { useTranslation } from '../../shared/i18n/useTranslation';
import MinotaurEscapeScene from './MinotaurEscapeScene';

const ROAR = require('../../../assets/audio/finale/minotaur.wav');
const SYMBOL_KEYS = ['hud.finale.symbols.owl', 'hud.finale.symbols.bolt', 'hud.finale.symbols.amphora'];
const SYMBOL_CELLS = [11, 8, 22];

const safely = (operation) => {
  try {
    const result = operation();
    if (result?.catch) result.catch(() => {});
  } catch {
    // Audio and haptics never block gameplay.
  }
};

export default function MinotaurFinale({
  finale, pieces, teamId, canPlay, canStart, onSelectTeam, onAction,
  getNow = Date.now, hapticFeedback = true, testControls,
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const innerWidth = Math.max(280, width - insets.left - insets.right - 20);
  const innerHeight = Math.max(260, height - insets.top - insets.bottom - 20);
  const compactLandscape = width > height && height < 520;
  const wide = innerWidth >= 680 && (width > height || innerWidth >= 820);

  const [now, setNow] = useState(getNow);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [animationFinished, setAnimationFinished] = useState(false);
  const [wrongCell, setWrongCell] = useState(null);

  const pending = useRef(false);
  const scroll = useRef(null);
  const expiryAttempt = useRef(0);
  const wrongCellTimer = useRef(null);
  const latestAction = useRef(onAction);
  latestAction.current = onAction;
  const player = useAudioPlayer(ROAR);
  const shake = useRef(new Animated.Value(0)).current;
  const lastRoar = useRef(0);
  const lastMistakes = useRef(finale?.teams?.[teamId]?.mistakes || 0);
  const soundPhase = useRef('');
  const previousTeam = useRef(teamId);

  const elapsed = finale ? now - finale.startsAt : -1;
  const complete = finaleComplete(finale);
  const preview = elapsed >= 0 && elapsed < FINALE_PREVIEW_MS && !complete;
  const playing = elapsed >= FINALE_PREVIEW_MS && elapsed < FINALE_DURATION_MS && !complete;
  const team = finale?.teams?.[teamId];
  const isSpectator = !team;
  const piece = pieces.find((item) => item.id === teamId);
  const position = isSpectator ? MAZE_ROUTE[0] : MAZE_ROUTE[team?.step || 0];
  const escaped = Boolean(team && team.step === MAZE_ROUTE.length - 1);
  const showEscape = complete || escaped;
  const escapedPieces = complete
    ? pieces.filter((item) => finale.teams[item.id]?.step === MAZE_ROUTE.length - 1)
    : pieces.filter((item) => item.id === teamId && escaped);
  const escapeKey = escapedPieces.map((item) => item.id).join('-');
  const hasStarted = Boolean(finale);
  const seconds = Math.max(0, Math.ceil((FINALE_DURATION_MS - elapsed) / 1000));
  const countdownSeconds = Math.max(1, Math.ceil(-elapsed / 1000));
  const previewSeconds = Math.max(1, Math.ceil((FINALE_PREVIEW_MS - elapsed) / 1000));
  const showMaze = hasStarted && !complete && !escaped && (
    (!isSpectator && !team.finished) || preview || playing
  );

  const mazeSize = compactLandscape
    ? Math.max(180, Math.min(innerHeight - 104, Math.floor(innerWidth * 0.44), 310))
    : wide
      ? Math.max(220, Math.min(innerHeight - 230, 360))
      : Math.max(220, Math.min(innerWidth - 52, innerHeight - 340, 350));
  const cellFontSize = Math.max(17, Math.min(26, Math.round(mazeSize / 13)));

  useEffect(() => {
    const timer = setInterval(() => setNow(getNow()), 100);
    return () => clearInterval(timer);
  }, [getNow]);

  useEffect(() => {
    expiryAttempt.current = 0;
    soundPhase.current = '';
    lastMistakes.current = finale?.teams?.[teamId]?.mistakes || 0;
    setError('');
    setWrongCell(null);
  }, [finale?.startsAt]);

  useEffect(() => {
    if (complete) setError('');
  }, [complete]);

  useEffect(() => () => {
    if (wrongCellTimer.current) clearTimeout(wrongCellTimer.current);
  }, []);

  const roar = useCallback(({ force = false, minInterval = 3800 } = {}) => {
    if ((!soundEnabled && !force) || Date.now() - lastRoar.current < minInterval) return;
    lastRoar.current = Date.now();
    safely(() => {
      player.volume = 0.65;
      const seek = player.seekTo(0);
      if (seek?.catch) seek.catch(() => {});
      // Keep play in the initiating gesture for browsers with autoplay restrictions.
      player.play();
    });
  }, [player, soundEnabled]);

  useEffect(() => {
    if (!soundEnabled) safely(() => player.pause());
  }, [player, soundEnabled]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') safely(() => player.pause());
    });
    return () => {
      subscription.remove();
      safely(() => player.pause());
    };
  }, [player]);

  useEffect(() => {
    if (showEscape) safely(() => player.pause());
  }, [player, showEscape]);

  const act = useCallback(async (action) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const accepted = await latestAction.current(action);
      if (action.type === 'expire') {
        if (accepted !== false) setError('');
      } else {
        setError(accepted === false ? t('hud.finale.errorRejected') : '');
      }
    } catch {
      if (action.type !== 'expire') setError(t('hud.finale.errorOffline'));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [t]);

  useEffect(() => {
    if (finale && !complete && now >= finale.startsAt + FINALE_DURATION_MS && now - expiryAttempt.current >= 2000) {
      expiryAttempt.current = now;
      act({ type: 'expire' });
    }
  }, [act, complete, finale, now]);

  useEffect(() => {
    const phase = playing && !showEscape ? (seconds <= 10 ? 'danger' : 'running') : 'quiet';
    if (phase !== soundPhase.current && phase !== 'quiet') roar();
    soundPhase.current = phase;
  }, [playing, seconds, roar, showEscape]);

  useEffect(() => {
    if (previousTeam.current !== teamId) {
      previousTeam.current = teamId;
      lastMistakes.current = team?.mistakes || 0;
      setWrongCell(null);
      return;
    }
    if ((team?.mistakes || 0) > lastMistakes.current) {
      roar({ minInterval: 900 });
      if (hapticFeedback) safely(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
      const animation = Animated.sequence(
        [8, -8, 5, -5, 0].map((value) => Animated.timing(shake, {
          toValue: value,
          duration: 55,
          easing: Easing.linear,
          useNativeDriver: Platform.OS !== 'web',
        }))
      );
      animation.start();
    }
    lastMistakes.current = team?.mistakes || 0;
  }, [hapticFeedback, roar, shake, team?.mistakes, teamId]);

  useEffect(() => { setAnimationFinished(false); }, [showEscape, escapeKey]);

  // Safety fallback so "Reveal podium" can never stay locked if the escape animation is interrupted.
  useEffect(() => {
    if (!complete || animationFinished) return undefined;
    const fallback = setTimeout(() => setAnimationFinished(true), 4200);
    return () => clearTimeout(fallback);
  }, [complete, animationFinished, escapeKey]);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [hasStarted, preview, showEscape]);

  const handleCellPress = (cell) => {
    if (!team) return;
    if (cell !== MAZE_ROUTE[team.step + 1]) {
      setWrongCell(cell);
      if (wrongCellTimer.current) clearTimeout(wrongCellTimer.current);
      wrongCellTimer.current = setTimeout(() => setWrongCell(null), 450);
    }
    act({ type: 'move', cell, revision: team.revision });
  };

  const title = complete
    ? t('hud.finale.title.complete')
    : escaped
      ? t('hud.finale.title.escaped')
      : t('hud.finale.title.default');
  const phaseLabel = !finale
    ? t('hud.finale.phase.intro')
    : complete
      ? t('hud.finale.phase.complete')
      : elapsed < 0
        ? t('hud.finale.phase.countdown')
        : preview
          ? t('hud.finale.phase.preview')
          : escaped
            ? t('hud.finale.phase.escaped')
            : t('hud.finale.phase.playing');

  const timerDisplay = preview
    ? String(previewSeconds)
    : elapsed < 0
      ? String(countdownSeconds)
      : String(seconds).padStart(2, '0');

  const timerBlock = hasStarted && !complete && !escaped ? (
    <View style={[styles.timerRow, compactLandscape && styles.timerRowCompact]}>
      <View style={styles.timerCopy}>
        <Text style={styles.teamName} numberOfLines={1}>
          {piece?.label || piece?.name || t('hud.finale.allTeams')}
        </Text>
        <Text style={styles.timerLabel} numberOfLines={1}>
          {preview ? t('hud.finale.timerPreview') : elapsed < 0 ? t('hud.finale.timerReady') : t('hud.finale.timerPlay')}
        </Text>
      </View>
      <Text style={[styles.timer, compactLandscape && styles.timerCompact, playing && seconds <= 10 && styles.danger]}>
        {timerDisplay}
        <Text style={styles.timerUnit}> s</Text>
      </Text>
    </View>
  ) : null;

  const symbolsBlock = team && !team.finished ? (
    <View style={styles.symbols}>
      {SYMBOL_CELLS.map((cell, index) => {
        const collected = MAZE_ROUTE.indexOf(cell) <= team.step;
        return (
          <View
            key={cell}
            style={[
              styles.symbolBadge,
              compactLandscape && styles.symbolBadgeCompact,
              collected && styles.collected,
            ]}
          >
            <Text style={[styles.badgeText, compactLandscape && styles.badgeTextCompact]} numberOfLines={1}>
              {`${MAZE_SYMBOLS[cell]} ${t(SYMBOL_KEYS[index])}${collected ? ' ✓' : ''}`}
            </Text>
          </View>
        );
      })}
    </View>
  ) : null;

  const resultsBlock = hasStarted ? (
    <View style={styles.results}>
      {pieces.map((item) => {
        const result = finale.teams[item.id];
        const found = SYMBOL_CELLS.filter((cell) => MAZE_ROUTE.indexOf(cell) <= (result?.step || 0)).length;
        const statusBase = result?.finished
          ? (result.step === MAZE_ROUTE.length - 1 ? t('hud.finale.statusEscaped') : t('hud.finale.statusExpired'))
          : t('hud.finale.statusProgress', { found });
        const recipients = result?.finished && result.sips > 0 && result.sipRecipients?.length
          ? ` · 🍺 ${result.sipRecipients.join(', ')}`
          : '';
        return (
          <View key={item.id} style={[styles.resultRow, compactLandscape && styles.resultRowCompact]}>
            <View style={[styles.teamDot, { backgroundColor: item.color || '#eac47b' }]} />
            <View style={styles.resultName}>
              <Text style={styles.teamName} numberOfLines={1}>{item.label || item.name || item.id}</Text>
              <Text style={styles.resultStatus} numberOfLines={1}>{`${statusBase}${recipients}`}</Text>
            </View>
            <Text style={[styles.points, compactLandscape && styles.pointsCompact]}>
              {result?.finished ? `+${result.points}` : `${found * 5}`}
            </Text>
            <Text style={styles.sips}>
              {result?.finished ? t('hud.finale.sips', { count: result.sips }) : t('hud.finale.pointsUnit')}
            </Text>
          </View>
        );
      })}
    </View>
  ) : null;

  const teamSelectorBlock = hasStarted && onSelectTeam ? (
    <View style={styles.teamSelector}>
      {pieces.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          onPress={() => onSelectTeam(item.id)}
          style={[styles.teamTab, compactLandscape && styles.teamTabCompact, item.id === teamId && styles.teamTabActive]}
        >
          <Text style={styles.badgeText}>{item.label || item.name || item.id}</Text>
        </Pressable>
      ))}
    </View>
  ) : null;

  const mazeHint = isSpectator
    ? (preview ? t('hud.finale.hintTvPreview') : t('hud.finale.hintTvPlay'))
    : team?.mistakes
      ? t('hud.finale.hintDanger', { sips: Math.min(2, team.mistakes) })
      : preview
        ? t('hud.finale.hintPreview')
        : canPlay
          ? t('hud.finale.hintPlayLeader')
          : t('hud.finale.hintPlayTeam');

  const mazeBlock = showMaze ? (
    <View style={styles.mazeWrap}>
      <Animated.View style={[styles.mazeFrame, compactLandscape && styles.mazeFrameCompact, { transform: [{ translateX: shake }] }]}>
        <View style={[styles.maze, { width: mazeSize, height: mazeSize }]}>
          {Array.from({ length: 25 }, (_, cell) => {
            const neighbors = [cell - 5, cell + 1, cell + 5, cell - 1];
            const routeIndex = MAZE_ROUTE.indexOf(cell);
            const lit = preview && routeIndex >= 0;
            const visited = !isSpectator && !preview && routeIndex >= 0 && routeIndex < (team?.step || 0);
            const isCurrent = !isSpectator && cell === position;
            const isStartMarker = isSpectator && cell === MAZE_ROUTE[0];
            const available = !isSpectator && canPlay && playing && !busy && mazeConnected(position, cell);
            const symbolIdx = SYMBOL_CELLS.indexOf(cell);
            const labelParts = [
              t('hud.finale.cellA11y', { number: cell + 1 }),
              symbolIdx >= 0 ? t(SYMBOL_KEYS[symbolIdx]) : null,
              cell === 24 ? t('hud.finale.cellExitA11y') : null,
            ].filter(Boolean);
            return (
              <Pressable
                key={cell}
                accessibilityRole="button"
                accessibilityLabel={labelParts.join(', ')}
                accessibilityState={{ disabled: !available, selected: isCurrent }}
                disabled={!available}
                onPress={() => handleCellPress(cell)}
                style={({ pressed }) => [
                  styles.cell,
                  {
                    borderTopWidth: mazeConnected(cell, neighbors[0]) ? 0 : 3,
                    borderRightWidth: mazeConnected(cell, neighbors[1]) ? 0 : 3,
                    borderBottomWidth: mazeConnected(cell, neighbors[2]) ? 0 : 3,
                    borderLeftWidth: mazeConnected(cell, neighbors[3]) ? 0 : 3,
                  },
                  visited && styles.visited,
                  lit && styles.lit,
                  isCurrent && styles.current,
                  wrongCell === cell && styles.wrongCell,
                  pressed && available && styles.pressed,
                ]}
              >
                <Text style={[styles.symbol, { fontSize: cellFontSize }]}>
                  {isCurrent || isStartMarker ? '🔥' : MAZE_SYMBOLS[cell] || (cell === 24 ? '↗' : lit ? '•' : '')}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Animated.View>
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.hint, Boolean(team?.mistakes) && styles.danger]}
      >
        {mazeHint}
      </Text>
    </View>
  ) : null;

  const showSceneInStory = (!playing && !preview) || (wide && !compactLandscape) || showEscape;
  const splitMazeWide = wide && showMaze;

  return (
    <View
      accessibilityViewIsModal
      style={[
        styles.backdrop,
        {
          paddingTop: Math.max(insets.top + 6, compactLandscape ? 6 : 12),
          paddingBottom: Math.max(insets.bottom + 6, compactLandscape ? 6 : 12),
          paddingLeft: Math.max(insets.left + 8, compactLandscape ? 8 : 12),
          paddingRight: Math.max(insets.right + 8, compactLandscape ? 8 : 12),
        },
      ]}
    >
      <ScrollView
        ref={scroll}
        style={styles.scroll}
        contentContainerStyle={[styles.panel, compactLandscape && styles.panelCompact]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.topbar, compactLandscape && styles.topbarCompact]}>
          <Text style={styles.location}>{t('hud.finale.location')}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={soundEnabled ? t('hud.finale.soundOnA11y') : t('hud.finale.soundOffA11y')}
            onPress={() => {
              if (!soundEnabled) roar({ force: true, minInterval: 0 });
              setSoundEnabled((value) => !value);
            }}
            style={[styles.soundButton, compactLandscape && styles.soundButtonCompact]}
          >
            <Text style={styles.soundText}>
              {soundEnabled ? t('hud.finale.soundOn') : t('hud.finale.soundOff')}
            </Text>
          </Pressable>
        </View>

        <View style={[styles.body, wide && styles.bodyWide, compactLandscape && styles.bodyCompact]}>
          <View style={[styles.story, wide && styles.storyWide, compactLandscape && styles.storyCompact]}>
            <Text style={styles.eyebrow}>{phaseLabel}</Text>
            <Text style={[styles.title, wide && !compactLandscape && styles.titleWide, compactLandscape && styles.titleCompact]}>
              {title}
            </Text>
            {showSceneInStory ? (
              <MinotaurEscapeScene
                key={escapeKey}
                compact={compactLandscape}
                escaped={showEscape}
                pieces={escapedPieces}
                onComplete={() => setAnimationFinished(true)}
              />
            ) : null}
            {finale && elapsed < 0 && !complete ? (
              <Text style={[styles.countdown, compactLandscape && styles.countdownCompact]}>{countdownSeconds}</Text>
            ) : null}
            {showEscape ? (
              <Text style={styles.copy}>
                {escaped ? t('hud.finale.escapeCopyTeam') : complete ? t('hud.finale.escapeCopyComplete') : ''}
              </Text>
            ) : null}
            {escaped && !complete ? (
              <Text style={styles.waitingTimer}>{t('hud.finale.timerWaiting', { seconds })}</Text>
            ) : null}
            {wide && !compactLandscape && playing && !showEscape ? (
              <Text style={styles.storyHint}>{t('hud.finale.storyHint')}</Text>
            ) : null}
            {splitMazeWide && compactLandscape ? timerBlock : null}
            {splitMazeWide && compactLandscape ? symbolsBlock : null}
            {splitMazeWide ? resultsBlock : null}
          </View>

          <View style={[styles.playArea, wide && styles.playAreaWide, splitMazeWide && { width: mazeSize + 24 }]}>
            {!finale ? (
              <>
                <Text style={[styles.intro, compactLandscape && styles.introCompact]}>{t('hud.finale.introLead')}</Text>
                <View style={[styles.instructions, compactLandscape && styles.instructionsCompact]}>
                  <Text style={styles.instruction}>
                    <Text style={styles.gold}>{t('hud.finale.rulePreviewHighlight')}</Text>
                    {t('hud.finale.rulePreviewBody')}
                  </Text>
                  <Text style={styles.instruction}>
                    <Text style={styles.gold}>{t('hud.finale.rulePlayHighlight')}</Text>
                    {t('hud.finale.rulePlayBody')}
                  </Text>
                  <Text style={styles.instruction}>
                    <Text style={styles.gold}>{t('hud.finale.rulePointsHighlight')}</Text>
                    {t('hud.finale.rulePointsBody')}
                  </Text>
                </View>
                <View style={[styles.penalty, compactLandscape && styles.penaltyCompact]}>
                  <Text style={styles.penaltyText}>{t('hud.finale.penalty')}</Text>
                </View>
                {canStart ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    style={[styles.button, compactLandscape && styles.buttonCompact]}
                    onPress={() => {
                      setSoundEnabled(true);
                      roar({ force: true, minInterval: 0 });
                      act({ type: 'start' });
                    }}
                  >
                    <Text style={styles.buttonText}>
                      {busy ? t('hud.finale.openingGates') : t('hud.finale.openGates')}
                    </Text>
                  </Pressable>
                ) : (
                  <Text style={styles.copy}>{t('hud.finale.waitingHostStart')}</Text>
                )}
              </>
            ) : (
              <>
                {!(splitMazeWide && compactLandscape) ? timerBlock : null}
                {!(splitMazeWide && compactLandscape) ? symbolsBlock : null}
                {showMaze ? (
                  mazeBlock
                ) : (
                  <Text style={[styles.resultHeading, compactLandscape && styles.resultHeadingCompact]}>
                    {complete
                      ? t('hud.finale.resultComplete')
                      : escaped
                        ? t('hud.finale.resultEscaped')
                        : team?.finished
                          ? t('hud.finale.resultExpired')
                          : elapsed < 0
                            ? t('hud.finale.resultCountdown')
                            : t('hud.finale.resultSpectating')}
                  </Text>
                )}
                {teamSelectorBlock}
                {!splitMazeWide ? resultsBlock : null}
                {complete && canStart ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy || !animationFinished}
                    style={[styles.button, compactLandscape && styles.buttonCompact, !animationFinished && styles.disabled]}
                    onPress={() => act({ type: 'reveal' })}
                  >
                    <Text style={styles.buttonText}>
                      {animationFinished ? t('hud.finale.revealPodium') : t('hud.finale.welcomingAthens')}
                    </Text>
                  </Pressable>
                ) : complete ? (
                  <Text style={styles.copy}>{t('hud.finale.waitingHostReveal')}</Text>
                ) : null}
              </>
            )}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          </View>
        </View>
        {testControls}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 890,
    elevation: 89,
    backgroundColor: '#071019f5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { width: '100%', maxWidth: 1050, flexGrow: 0 },
  panel: { padding: 20, borderRadius: 24, backgroundColor: '#101f2a', borderWidth: 1, borderColor: '#7d6540' },
  panelCompact: { padding: 12, borderRadius: 16 },
  topbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 8 },
  topbarCompact: { marginBottom: 8 },
  location: { color: '#91aaa9', fontSize: 10, letterSpacing: 2, fontWeight: '700' },
  soundButton: { paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: '#364956', borderRadius: 20 },
  soundButtonCompact: { paddingVertical: 5, paddingHorizontal: 10 },
  soundText: { color: '#c4cece', fontSize: 11 },
  body: { gap: 16 },
  bodyWide: { flexDirection: 'row', gap: 28, alignItems: 'flex-start' },
  bodyCompact: { gap: 14 },
  story: { gap: 10 },
  storyWide: { flex: 1, paddingTop: 6 },
  storyCompact: { gap: 6, paddingTop: 0 },
  playArea: { gap: 10 },
  playAreaWide: { width: 410 },
  eyebrow: { color: '#e9bd73', fontSize: 10, letterSpacing: 2, fontWeight: '700' },
  title: { color: '#fff2d6', fontSize: 28, lineHeight: 32, fontWeight: '900', letterSpacing: -0.6 },
  titleWide: { fontSize: 38, lineHeight: 42, marginBottom: 6 },
  titleCompact: { fontSize: 20, lineHeight: 23 },
  intro: { color: '#f0e2c9', fontSize: 19, lineHeight: 26, fontWeight: '600' },
  introCompact: { fontSize: 15, lineHeight: 20 },
  copy: { color: '#b8c8cc', lineHeight: 21, marginTop: 4 },
  waitingTimer: { color: '#ffda91', fontSize: 13, fontWeight: '700', marginTop: 2 },
  storyHint: { color: '#92aeb3', fontSize: 14, lineHeight: 22, marginTop: 4 },
  instructions: { gap: 10, marginVertical: 4 },
  instructionsCompact: { gap: 5, marginVertical: 2 },
  instruction: { color: '#bac9cc', fontSize: 13, lineHeight: 20 },
  gold: { color: '#f3cc86', fontWeight: '800' },
  penalty: { padding: 12, borderRadius: 12, backgroundColor: '#2c2926', borderLeftWidth: 3, borderLeftColor: '#cf975e' },
  penaltyCompact: { padding: 8 },
  penaltyText: { color: '#d9c4a6', fontSize: 12, lineHeight: 18 },
  button: { backgroundColor: '#eac47b', borderRadius: 12, paddingVertical: 15, paddingHorizontal: 14, marginTop: 4, alignItems: 'center' },
  buttonCompact: { paddingVertical: 11 },
  buttonText: { color: '#15232c', fontSize: 15, fontWeight: '800' },
  disabled: { opacity: 0.5 },
  countdown: { color: '#ffda91', fontSize: 56, fontWeight: '900', textAlign: 'center' },
  countdownCompact: { fontSize: 38 },
  timerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  timerRowCompact: { marginVertical: 2 },
  timerCopy: { flex: 1 },
  teamName: { color: '#ebdfc9', fontSize: 13, fontWeight: '700' },
  timerLabel: { color: '#91a5ad', fontSize: 11, marginTop: 2 },
  timer: { color: '#ffda91', fontSize: 36, fontWeight: '800', fontVariant: ['tabular-nums'] },
  timerCompact: { fontSize: 28 },
  timerUnit: { fontSize: 14 },
  symbols: { flexDirection: 'row', gap: 6 },
  symbolBadge: { flex: 1, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center', backgroundColor: '#1b2c37', borderRadius: 8, borderWidth: 1, borderColor: '#344650' },
  symbolBadgeCompact: { paddingVertical: 5 },
  collected: { backgroundColor: '#28473e', borderColor: '#6e9a76' },
  badgeText: { color: '#d9d4c6', fontSize: 11, fontWeight: '600' },
  badgeTextCompact: { fontSize: 10 },
  mazeWrap: { alignItems: 'center', gap: 6 },
  mazeFrame: { padding: 10, backgroundColor: '#0a151e', borderWidth: 1, borderColor: '#6f5c3c', borderRadius: 12 },
  mazeFrameCompact: { padding: 6, borderRadius: 10 },
  maze: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#192d3b' },
  cell: { width: '20%', height: '20%', borderColor: '#9a8157', alignItems: 'center', justifyContent: 'center' },
  visited: { backgroundColor: '#293e40' },
  lit: { backgroundColor: '#8b703f' },
  current: { backgroundColor: '#426d71' },
  wrongCell: { backgroundColor: '#7a2d2d' },
  pressed: { backgroundColor: '#5d7f79' },
  symbol: { color: '#ffe2a1' },
  hint: { color: '#a2b7ba', textAlign: 'center', fontSize: 11, lineHeight: 16 },
  danger: { color: '#f6ac91' },
  resultHeading: { color: '#f5d399', fontSize: 19, fontWeight: '700', marginVertical: 8 },
  resultHeadingCompact: { fontSize: 15, marginVertical: 4 },
  results: { gap: 2 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#2c3b42' },
  resultRowCompact: { paddingVertical: 5, gap: 8 },
  resultName: { flex: 1 },
  resultStatus: { color: '#91a6ac', fontSize: 11, marginTop: 2 },
  teamDot: { width: 6, height: 22, borderRadius: 3 },
  points: { color: '#f8d48c', fontSize: 22, fontWeight: '800' },
  pointsCompact: { fontSize: 18 },
  sips: { color: '#a9b8bc', fontSize: 11, minWidth: 52, textAlign: 'right' },
  teamSelector: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  teamTab: { paddingVertical: 8, paddingHorizontal: 10, borderWidth: 1, borderColor: '#334954', borderRadius: 8 },
  teamTabCompact: { paddingVertical: 5, paddingHorizontal: 8 },
  teamTabActive: { backgroundColor: '#3e5355', borderColor: '#d1b073' },
  error: { color: '#ffb49a', fontSize: 12, lineHeight: 18, marginTop: 4 },
});
