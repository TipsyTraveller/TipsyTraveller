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
  finaleComplete,
  getCheckpointStep,
  getMaze,
  mazeCellDistance,
  mazeConnected,
} from '../minotaurFinale';
import { TOURING_CREAM, TOURING_GOLD, TOURING_NAVY, TOURING_TEAL } from '../constants/touringPalette';
import { useTranslation } from '../../shared/i18n/useTranslation';
import MinotaurEscapeScene from './MinotaurEscapeScene';

const ROAR = require('../../../assets/audio/finale/minotaur.wav');
const SYMBOL_KEYS = ['hud.finale.symbols.owl', 'hud.finale.symbols.bolt', 'hud.finale.symbols.amphora'];
// Strict radius-1 Manhattan torchlight: only current tile and immediate neighbors are lit.
const TORCH_RADIUS = 1;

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
  const padX = Math.max(8, insets.left, insets.right);
  const padTop = Math.max(6, insets.top + 4);
  const padBottom = Math.max(6, insets.bottom + 4);
  const innerWidth = Math.max(280, width - padX * 2);
  const innerHeight = Math.max(260, height - padTop - padBottom);
  // Every landscape phone (including notched 667x375 / 800x360) uses the side-by-side 2-column layout.
  const isLandscape = width > height && innerWidth >= 460;
  const compactLandscape = isLandscape && height < 520;
  const wide = isLandscape || innerWidth >= 760;
  const narrowLeft = compactLandscape && innerWidth < 640;
  const isPortraitPhone = !wide && width < 560;

  const [now, setNow] = useState(getNow);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [animationFinished, setAnimationFinished] = useState(false);
  const [wrongCell, setWrongCell] = useState(null);
  const [pushbackNotice, setPushbackNotice] = useState(false);

  const pending = useRef(false);
  const scroll = useRef(null);
  const expiryAttempt = useRef(0);
  const wrongCellTimer = useRef(null);
  const pushbackTimer = useRef(null);
  const latestAction = useRef(onAction);
  latestAction.current = onAction;
  const player = useAudioPlayer(ROAR);
  const shake = useRef(new Animated.Value(0)).current;
  const lastRoar = useRef(0);
  const lastMistakes = useRef(finale?.teams?.[teamId]?.mistakes || 0);
  const soundPhase = useRef('');
  const previousTeam = useRef(teamId);

  const maze = getMaze(finale?.mazeIndex);
  const gridDim = maze.size;
  const totalCells = gridDim * gridDim;
  const exitCell = maze.route[maze.route.length - 1];
  const totalSteps = maze.route.length - 1;

  const elapsed = finale ? now - finale.startsAt : -1;
  const complete = finaleComplete(finale);
  const preview = elapsed >= 0 && elapsed < FINALE_PREVIEW_MS && !complete;
  const playing = elapsed >= FINALE_PREVIEW_MS && elapsed < FINALE_DURATION_MS && !complete;
  const team = finale?.teams?.[teamId];
  const isSpectator = !team;
  const piece = pieces.find((item) => item.id === teamId);
  const position = isSpectator ? maze.route[0] : maze.route[team?.step || 0];
  const checkpointStep = team
    ? Math.max(Number(team.checkpoint) || 0, getCheckpointStep(maze, team.step || 0))
    : 0;
  const checkpointSymbol = checkpointStep > 0 ? maze.symbols[maze.route[checkpointStep]] : null;
  const escaped = Boolean(team && team.step === totalSteps);
  const showEscape = complete || escaped;
  const escapedPieces = complete
    ? pieces.filter((item) => finale.teams[item.id]?.step === totalSteps)
    : pieces.filter((item) => item.id === teamId && escaped);
  const escapeKey = escapedPieces.map((item) => item.id).join('-');
  const hasStarted = Boolean(finale);
  const seconds = Math.max(0, Math.ceil((FINALE_DURATION_MS - elapsed) / 1000));
  const countdownSeconds = Math.max(1, Math.ceil(-elapsed / 1000));
  const previewSeconds = Math.max(1, Math.ceil((FINALE_PREVIEW_MS - elapsed) / 1000));
  const isUrgent = playing && seconds <= 10;
  const showMaze = hasStarted && !complete && !escaped && (
    (!isSpectator && !team.finished) || preview || playing
  );

  // Integer cell size guarantees a crisp 7x7 grid with zero sub-pixel row wrapping on iOS/Android/Web.
  const rawMazeBudget = compactLandscape
    ? Math.min(innerHeight - 54, Math.floor(innerWidth * 0.52), 336)
    : wide
      ? Math.min(innerHeight - 134, Math.floor(innerWidth * 0.48), 420)
      : Math.min(innerWidth - 34, innerHeight - (testControls ? 295 : 225), 364);
  const cellSize = Math.max(28, Math.floor(Math.max(196, rawMazeBudget) / gridDim));
  const mazePixels = cellSize * gridDim;
  const cellFontSize = Math.max(13, Math.min(22, Math.round(cellSize * 0.54)));
  const wallThickness = cellSize >= 44 ? 2.5 : 2;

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
    setPushbackNotice(false);
  }, [finale?.startsAt]);

  useEffect(() => {
    if (complete) setError('');
  }, [complete]);

  useEffect(() => () => {
    if (wrongCellTimer.current) clearTimeout(wrongCellTimer.current);
    if (pushbackTimer.current) clearTimeout(pushbackTimer.current);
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
      setPushbackNotice(false);
      return;
    }
    if ((team?.mistakes || 0) > lastMistakes.current) {
      roar({ minInterval: 900 });
      if (hapticFeedback) safely(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
      setPushbackNotice(true);
      if (pushbackTimer.current) clearTimeout(pushbackTimer.current);
      pushbackTimer.current = setTimeout(() => setPushbackNotice(false), 1800);
      const animation = Animated.sequence(
        [7, -7, 4, -4, 0].map((value) => Animated.timing(shake, {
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

  // Safety fallback so "To the podium" can never stay locked if the escape animation is interrupted.
  useEffect(() => {
    if (!complete || animationFinished) return undefined;
    const fallback = setTimeout(() => setAnimationFinished(true), 4000);
    return () => clearTimeout(fallback);
  }, [complete, animationFinished, escapeKey]);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [hasStarted, preview, showEscape]);

  const handleCellPress = (cell) => {
    if (!team) return;
    if (cell !== maze.route[team.step + 1]) {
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
    ? `${previewSeconds}s`
    : elapsed < 0
      ? `${countdownSeconds}s`
      : `${String(seconds).padStart(2, '0')}s`;

  const accentColor = isUrgent ? '#B94444' : showEscape ? TOURING_TEAL : TOURING_NAVY;
  const splitMazeWide = wide && showMaze;
  const hideTopbarInCompactMaze = compactLandscape && splitMazeWide;

  // Keep sound toggle on the left side of the header so top-right DevPortalButton never covers it.
  const headerRow = (
    <View style={[styles.headerRow, compactLandscape && styles.headerRowCompact]}>
      <View style={styles.headerBadges}>
        <View style={styles.kickerPill}>
          <Text allowFontScaling={false} style={styles.kickerText}>{t('hud.finale.location')}</Text>
        </View>
        {hasStarted ? (
          <View style={styles.mazeNamePill}>
            <Text allowFontScaling={false} style={styles.mazeNameText}>
              {t('hud.finale.mazeTag', { name: maze.name.toUpperCase() })}
            </Text>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={soundEnabled ? t('hud.finale.soundOnA11y') : t('hud.finale.soundOffA11y')}
          onPress={() => {
            if (!soundEnabled) roar({ force: true, minInterval: 0 });
            setSoundEnabled((value) => !value);
          }}
          style={({ pressed }) => [
            styles.soundButton,
            compactLandscape && styles.soundButtonCompact,
            pressed && styles.buttonPressed,
          ]}
        >
          <Text allowFontScaling={false} style={styles.soundText}>
            {soundEnabled ? t('hud.finale.soundOn') : t('hud.finale.soundOff')}
          </Text>
        </Pressable>
      </View>
    </View>
  );

  const timerBlock = hasStarted && !complete && !escaped ? (
    <View style={[
      styles.timerCard,
      preview && styles.timerCardPreview,
      isUrgent && styles.timerCardUrgent,
      compactLandscape && styles.timerCardCompact,
    ]}>
      <View style={styles.timerCopy}>
        <Text allowFontScaling={false} style={styles.timerTeam} numberOfLines={1}>
          {(piece?.label || piece?.name || t('hud.finale.allTeams')).toUpperCase()}
        </Text>
        <Text allowFontScaling={false} style={styles.timerLabel} numberOfLines={1}>
          {preview ? t('hud.finale.timerPreview') : elapsed < 0 ? t('hud.finale.timerReady') : t('hud.finale.timerPlay')}
        </Text>
      </View>
      <View style={[styles.timerPill, preview && styles.timerPillPreview, isUrgent && styles.timerPillUrgent]}>
        <Text allowFontScaling={false} style={[styles.timerValue, compactLandscape && styles.timerValueCompact]}>
          {timerDisplay}
        </Text>
      </View>
    </View>
  ) : null;

  const symbolsBlock = team && !team.finished ? (
    <View style={styles.symbols}>
      {maze.symbolCells.map((cell, index) => {
        const collected = maze.route.indexOf(cell) <= checkpointStep;
        return (
          <View
            key={cell}
            style={[
              styles.symbolBadge,
              compactLandscape && styles.symbolBadgeCompact,
              collected && styles.symbolCollected,
            ]}
          >
            <Text allowFontScaling={false} style={[styles.symbolBadgeText, collected && styles.symbolBadgeTextCollected]} numberOfLines={1}>
              {narrowLeft
                ? `${maze.symbols[cell]}${collected ? ' ✓' : ''}`
                : `${maze.symbols[cell]} ${t(SYMBOL_KEYS[index]).toUpperCase()}${collected ? ' ✓' : ''}`}
            </Text>
          </View>
        );
      })}
    </View>
  ) : null;

  const checkpointBanner = team && !team.finished && playing ? (
    <View style={[styles.statusStrip, pushbackNotice && styles.statusStripDanger]}>
      <Text allowFontScaling={false} style={[styles.statusStripText, pushbackNotice && styles.statusStripTextDanger]} numberOfLines={1}>
        {pushbackNotice
          ? (checkpointSymbol
            ? `🐂 ${t('hud.finale.pushedBackSymbol', { symbol: checkpointSymbol, sips: Math.min(2, team.mistakes) })}`
            : `🐂 ${t('hud.finale.pushedBackStart', { sips: Math.min(2, team.mistakes) })}`)
          : (checkpointSymbol
            ? t('hud.finale.checkpointReached', { symbol: checkpointSymbol, sips: Math.min(2, team.mistakes) })
            : t('hud.finale.checkpointStart', { sips: Math.min(2, team.mistakes) }))}
      </Text>
    </View>
  ) : null;

  // On portrait phones during active play, use a single sleek horizontal strip so the maze never scrolls.
  const compactTeamStrip = hasStarted && isPortraitPhone && showMaze ? (
    <View style={styles.miniStrip}>
      {pieces.map((item) => {
        const result = finale.teams[item.id];
        const bestStep = Math.max(result?.step || 0, Number(result?.checkpoint) || 0);
        const found = maze.symbolCells.filter((cell) => maze.route.indexOf(cell) <= bestStep).length;
        return (
          <View key={item.id} style={styles.miniChip}>
            <View style={[styles.miniDot, { backgroundColor: item.color || TOURING_TEAL }]} />
            <Text allowFontScaling={false} style={styles.miniLabel} numberOfLines={1}>
              {String(item.label || item.name || item.id).slice(0, 6).toUpperCase()}
            </Text>
            <Text allowFontScaling={false} style={styles.miniScore}>
              {result?.finished ? `+${result.points}` : `${found}/3`}
            </Text>
          </View>
        );
      })}
    </View>
  ) : null;

  const resultsBlock = hasStarted ? (
    compactTeamStrip || (
      <View style={[styles.resultsCard, compactLandscape && styles.resultsCardCompact]}>
        {pieces.map((item, idx) => {
          const result = finale.teams[item.id];
          const bestStep = Math.max(result?.step || 0, Number(result?.checkpoint) || 0);
          const found = maze.symbolCells.filter((cell) => maze.route.indexOf(cell) <= bestStep).length;
          const statusBase = result?.finished
            ? (result.step === totalSteps ? t('hud.finale.statusEscaped') : t('hud.finale.statusExpired'))
            : t('hud.finale.statusProgress', { found, step: result?.step || 0, total: totalSteps });
          const recipients = result?.finished && result.sips > 0 && result.sipRecipients?.length
            ? ` · 🍺 ${result.sipRecipients.join(', ')}`
            : '';
          return (
            <View
              key={item.id}
              style={[
                styles.resultRow,
                compactLandscape && styles.resultRowCompact,
                idx === pieces.length - 1 && styles.resultRowLast,
              ]}
            >
              <View style={[styles.teamDot, { backgroundColor: item.color || TOURING_TEAL }]} />
              <View style={styles.resultName}>
                <Text allowFontScaling={false} style={styles.teamName} numberOfLines={1}>
                  {String(item.label || item.name || item.id).toUpperCase()}
                </Text>
                <Text allowFontScaling={false} style={styles.resultStatus} numberOfLines={1}>
                  {`${statusBase}${recipients}`}
                </Text>
              </View>
              <View style={styles.resultScoreCol}>
                <Text allowFontScaling={false} style={[styles.points, compactLandscape && styles.pointsCompact]}>
                  {result?.finished ? `+${result.points}` : `${found * 5}`}
                </Text>
                <Text allowFontScaling={false} style={styles.sips}>
                  {result?.finished ? t('hud.finale.sips', { count: result.sips }) : t('hud.finale.pointsUnit')}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    )
  ) : null;

  const teamSelectorBlock = hasStarted && onSelectTeam ? (
    <View style={styles.teamSelector}>
      {pieces.map((item) => {
        const selected = item.id === teamId;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => onSelectTeam(item.id)}
            style={({ pressed }) => [
              styles.teamTab,
              compactLandscape && styles.teamTabCompact,
              selected && styles.teamTabActive,
              pressed && styles.buttonPressed,
            ]}
          >
            <View style={[styles.teamTabDot, { backgroundColor: item.color || TOURING_TEAL }]} />
            <Text allowFontScaling={false} style={[styles.teamTabText, selected && styles.teamTabTextActive]}>
              {String(item.label || item.name || item.id).toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  ) : null;

  const mazeHint = isSpectator
    ? (preview ? t('hud.finale.hintTvPreview') : t('hud.finale.hintTvPlay'))
    : pushbackNotice
      ? t('hud.finale.hintDanger', { sips: Math.min(2, team?.mistakes || 0) })
      : preview
        ? t('hud.finale.hintPreview')
        : canPlay
          ? t('hud.finale.hintPlayLeader')
          : t('hud.finale.hintPlayTeam');

  const mazeBlock = showMaze ? (
    <View style={styles.mazeWrap}>
      <Animated.View
        style={[
          styles.mazeFrame,
          compactLandscape && styles.mazeFrameCompact,
          { transform: [{ translateX: shake }] },
        ]}
      >
        <View style={[styles.maze, { width: mazePixels, height: mazePixels }]}>
          {Array.from({ length: totalCells }, (_, cell) => {
            const row = Math.floor(cell / gridDim);
            const col = cell % gridDim;
            const topNeighbor = row > 0 ? cell - gridDim : -1;
            const rightNeighbor = col < gridDim - 1 ? cell + 1 : -1;
            const bottomNeighbor = row < gridDim - 1 ? cell + gridDim : -1;
            const leftNeighbor = col > 0 ? cell - 1 : -1;

            const routeIndex = maze.route.indexOf(cell);
            const lit = preview && routeIndex >= 0;
            const visited = !isSpectator && !preview && routeIndex >= 0 && routeIndex < (team?.step || 0);
            const isCurrent = !isSpectator && cell === position;
            const isStartMarker = isSpectator && cell === maze.route[0];
            const isExit = cell === exitCell;
            const available = !isSpectator && canPlay && playing && !busy && mazeConnected(position, cell, maze);

            const symbol = maze.symbols[cell];
            const isUnlockedCheckpoint = Boolean(symbol) && !isSpectator && routeIndex >= 0 && routeIndex <= checkpointStep;
            const symbolVisible = Boolean(symbol) && (preview || isUnlockedCheckpoint || isCurrent);

            // True radius-1 torchlight during play: only current tile, adjacent neighbors, and walked trail show walls.
            const dist = isSpectator ? 99 : mazeCellDistance(position, cell, gridDim);
            const inTorch = !isSpectator && (dist <= TORCH_RADIUS || visited || isCurrent);
            const inFog = playing && !inTorch;

            const showWalls = preview || !playing || inTorch;
            const wallColor = preview
              ? '#D9CEB4'
              : inTorch
                ? '#C9B996'
                : 'rgba(250, 243, 224, 0.06)';

            const borderTopWidth = showWalls
              ? (mazeConnected(cell, topNeighbor, maze) ? 0 : wallThickness)
              : (row === 0 ? wallThickness : 0.5);
            const borderRightWidth = showWalls
              ? (mazeConnected(cell, rightNeighbor, maze) ? 0 : wallThickness)
              : (col === gridDim - 1 ? wallThickness : 0.5);
            const borderBottomWidth = showWalls
              ? (mazeConnected(cell, bottomNeighbor, maze) ? 0 : wallThickness)
              : (row === gridDim - 1 ? wallThickness : 0.5);
            const borderLeftWidth = showWalls
              ? (mazeConnected(cell, leftNeighbor, maze) ? 0 : wallThickness)
              : (col === 0 ? wallThickness : 0.5);

            const symbolIdx = maze.symbolCells.indexOf(cell);
            const labelParts = [
              t('hud.finale.cellA11y', { number: cell + 1 }),
              symbolVisible && symbolIdx >= 0 ? t(SYMBOL_KEYS[symbolIdx]) : null,
              isExit ? t('hud.finale.cellExitA11y') : null,
            ].filter(Boolean);

            const cellGlyph = isCurrent || isStartMarker
              ? '🔥'
              : symbolVisible
                ? symbol
                : isExit
                  ? '🏁'
                  : lit
                    ? '•'
                    : '';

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
                    width: cellSize,
                    height: cellSize,
                    borderColor: wallColor,
                    borderTopWidth,
                    borderRightWidth,
                    borderBottomWidth,
                    borderLeftWidth,
                  },
                  inFog && styles.cellFog,
                  !inFog && !lit && !visited && !isCurrent && styles.cellLitStone,
                  available && !visited && styles.cellReachable,
                  visited && styles.cellVisited,
                  isUnlockedCheckpoint && !preview && !isCurrent && styles.cellCheckpoint,
                  lit && styles.cellGolden,
                  isCurrent && styles.cellCurrent,
                  wrongCell === cell && styles.cellWrong,
                  pressed && available && styles.cellPressed,
                ]}
              >
                <Text
                  allowFontScaling={false}
                  style={[
                    styles.cellGlyph,
                    { fontSize: cellFontSize },
                    lit && cellGlyph === '•' && styles.goldenDot,
                    inFog && isExit && styles.fogExit,
                  ]}
                >
                  {cellGlyph}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Animated.View>
      <View style={[styles.hintPill, pushbackNotice && styles.hintPillDanger]}>
        <Text
          allowFontScaling={false}
          accessibilityLiveRegion="polite"
          style={[styles.hintText, pushbackNotice && styles.hintTextDanger]}
          numberOfLines={2}
        >
          {mazeHint}
        </Text>
      </View>
    </View>
  ) : null;

  const showSceneInStory = (!playing && !preview) || showEscape;
  // Disable ScrollView drag capture during active maze play (unless sandbox test controls need scroll) so tile taps fire instantly on phones.
  const scrollEnabled = !showMaze || Boolean(testControls);

  return (
    <View
      accessibilityViewIsModal
      style={[
        styles.backdrop,
        {
          paddingTop: padTop,
          paddingBottom: padBottom,
          paddingLeft: padX,
          paddingRight: padX,
        },
      ]}
    >
      <View style={[styles.card, { maxHeight: innerHeight }]}>
        <View style={[styles.accentBar, { backgroundColor: accentColor }]} />
        <ScrollView
          ref={scroll}
          style={styles.scroll}
          contentContainerStyle={[styles.panel, compactLandscape && styles.panelCompact]}
          showsVerticalScrollIndicator={false}
          bounces={false}
          scrollEnabled={scrollEnabled}
          keyboardShouldPersistTaps="handled"
        >
          {!hideTopbarInCompactMaze ? headerRow : null}

          <View style={[styles.body, wide && styles.bodyWide, compactLandscape && styles.bodyCompact]}>
            <View style={[styles.story, wide && styles.storyWide, compactLandscape && styles.storyCompact]}>
              {hideTopbarInCompactMaze ? headerRow : null}
              {!isPortraitPhone || !showMaze ? (
                <Text allowFontScaling={false} style={styles.eyebrow}>{phaseLabel}</Text>
              ) : null}
              {!hideTopbarInCompactMaze && (!isPortraitPhone || !showMaze) ? (
                <Text allowFontScaling={false} style={[styles.title, compactLandscape && styles.titleCompact]}>
                  {title}
                </Text>
              ) : null}

              {showSceneInStory ? (
                <MinotaurEscapeScene
                  key={escapeKey}
                  compact={compactLandscape}
                  escaped={showEscape}
                  pieces={escapedPieces}
                  onComplete={() => setAnimationFinished(true)}
                />
              ) : null}

              {!finale ? (
                <Text allowFontScaling={false} style={[styles.introLead, compactLandscape && styles.introLeadCompact]}>
                  {t('hud.finale.introLead')}
                </Text>
              ) : null}

              {finale && elapsed < 0 && !complete ? (
                <View style={styles.countdownBadge}>
                  <Text allowFontScaling={false} style={[styles.countdown, compactLandscape && styles.countdownCompact]}>
                    {countdownSeconds}
                  </Text>
                </View>
              ) : null}

              {showEscape ? (
                <Text allowFontScaling={false} style={styles.copy}>
                  {escaped ? t('hud.finale.escapeCopyTeam') : complete ? t('hud.finale.escapeCopyComplete') : ''}
                </Text>
              ) : null}

              {escaped && !complete ? (
                <View style={styles.waitingBadge}>
                  <Text allowFontScaling={false} style={styles.waitingTimer}>
                    {t('hud.finale.timerWaiting', { seconds })}
                  </Text>
                </View>
              ) : null}

              {splitMazeWide ? timerBlock : null}
              {splitMazeWide ? symbolsBlock : null}
              {splitMazeWide ? checkpointBanner : null}
              {splitMazeWide ? teamSelectorBlock : null}
              {splitMazeWide ? resultsBlock : null}
            </View>

            <View
              style={[
                styles.playArea,
                wide && !splitMazeWide && styles.playAreaWide,
                splitMazeWide && { width: mazePixels + 18, alignItems: 'center' },
              ]}
            >
              {!finale ? (
                <>
                  <View style={[styles.stepsList, compactLandscape && styles.stepsListCompact]}>
                    {[
                      ['hud.finale.step1Title', 'hud.finale.step1Body', TOURING_GOLD],
                      ['hud.finale.step2Title', 'hud.finale.step2Body', TOURING_TEAL],
                      ['hud.finale.step3Title', 'hud.finale.step3Body', TOURING_NAVY],
                    ].map(([titleKey, bodyKey, stripe]) => (
                      <View key={titleKey} style={[styles.stepBox, compactLandscape && styles.stepBoxCompact]}>
                        <View style={[styles.stepStripe, { backgroundColor: stripe }]} />
                        <View style={[styles.stepContent, compactLandscape && styles.stepContentCompact]}>
                          <Text allowFontScaling={false} style={styles.stepTitle}>{t(titleKey)}</Text>
                          <Text allowFontScaling={false} style={styles.stepBody}>{t(bodyKey)}</Text>
                        </View>
                      </View>
                    ))}
                  </View>

                  <View style={[styles.penaltyBox, compactLandscape && styles.penaltyBoxCompact]}>
                    <Text allowFontScaling={false} style={styles.penaltyTitle}>{t('hud.finale.penaltyTitle')}</Text>
                    <Text allowFontScaling={false} style={styles.penaltyText}>{t('hud.finale.penalty')}</Text>
                  </View>

                  {canStart ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      style={({ pressed }) => [
                        styles.primaryButton,
                        compactLandscape && styles.primaryButtonCompact,
                        (pressed || busy) && styles.primaryButtonPressed,
                      ]}
                      onPress={() => {
                        setSoundEnabled(true);
                        roar({ force: true, minInterval: 0 });
                        act({ type: 'start' });
                      }}
                    >
                      <Text allowFontScaling={false} style={styles.primaryButtonText}>
                        {busy ? t('hud.finale.openingGates') : t('hud.finale.openGates')}
                      </Text>
                    </Pressable>
                  ) : (
                    <View style={styles.waitingBox}>
                      <Text allowFontScaling={false} style={styles.waitingBoxText}>{t('hud.finale.waitingHostStart')}</Text>
                    </View>
                  )}
                </>
              ) : (
                <>
                  {!splitMazeWide ? timerBlock : null}
                  {!splitMazeWide ? symbolsBlock : null}
                  {!splitMazeWide && !isPortraitPhone ? checkpointBanner : null}
                  {showMaze ? (
                    mazeBlock
                  ) : (
                    <View style={styles.resultBanner}>
                      <Text allowFontScaling={false} style={styles.resultHeading}>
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
                    </View>
                  )}
                  {!splitMazeWide ? teamSelectorBlock : null}
                  {!splitMazeWide ? resultsBlock : null}
                  {complete && canStart ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy || !animationFinished}
                      style={({ pressed }) => [
                        styles.primaryButton,
                        compactLandscape && styles.primaryButtonCompact,
                        (!animationFinished || busy) && styles.disabledButton,
                        pressed && animationFinished && !busy && styles.primaryButtonPressed,
                      ]}
                      onPress={() => act({ type: 'reveal' })}
                    >
                      <Text allowFontScaling={false} style={styles.primaryButtonText}>
                        {animationFinished ? t('hud.finale.revealPodium') : t('hud.finale.welcomingAthens')}
                      </Text>
                    </Pressable>
                  ) : complete ? (
                    <View style={styles.waitingBox}>
                      <Text allowFontScaling={false} style={styles.waitingBoxText}>{t('hud.finale.waitingHostReveal')}</Text>
                    </View>
                  ) : null}
                </>
              )}
              {error ? (
                <View style={styles.errorBox}>
                  <Text allowFontScaling={false} accessibilityRole="alert" style={styles.errorText}>{error}</Text>
                </View>
              ) : null}
            </View>
          </View>
          {testControls}
        </ScrollView>
      </View>
    </View>
  );
}

const SLATE = '#2C3E50';
const MUTED = '#607285';
const PAPER = '#FAF3E0';
const SURFACE = '#FFFFFF';
const BORDER_SOFT = '#D8CCB2';

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 890,
    elevation: 89,
    backgroundColor: 'rgba(15, 23, 35, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 960,
    backgroundColor: PAPER,
    borderColor: TOURING_NAVY,
    borderWidth: 2.5,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#0F1723',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 14,
  },
  accentBar: { height: 5, width: '100%' },
  scroll: { width: '100%' },
  panel: { padding: 16, gap: 10 },
  panelCompact: { padding: 8, gap: 6 },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerRowCompact: {},
  headerBadges: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 },
  kickerPill: {
    backgroundColor: SLATE,
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  kickerText: { fontFamily: 'dogicapixelbold', fontSize: 7.5, color: TOURING_CREAM, letterSpacing: 0.5 },
  mazeNamePill: {
    backgroundColor: '#EFE4C8',
    borderWidth: 1,
    borderColor: BORDER_SOFT,
    borderRadius: 6,
    paddingVertical: 3.5,
    paddingHorizontal: 7,
  },
  mazeNameText: { fontFamily: 'dogicapixelbold', fontSize: 7, color: SLATE },
  soundButton: {
    backgroundColor: SURFACE,
    borderWidth: 1.5,
    borderColor: BORDER_SOFT,
    borderRadius: 6,
    paddingVertical: 3.5,
    paddingHorizontal: 8,
  },
  soundButtonCompact: { paddingVertical: 3, paddingHorizontal: 6 },
  soundText: { fontFamily: 'dogicapixelbold', fontSize: 7, color: SLATE },
  buttonPressed: { opacity: 0.78 },

  body: { gap: 10 },
  bodyWide: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  bodyCompact: { gap: 10 },
  story: { gap: 7 },
  storyWide: { flex: 1 },
  storyCompact: { gap: 5 },
  playArea: { gap: 8 },
  playAreaWide: { flex: 1.1 },

  eyebrow: { fontFamily: 'dogicapixelbold', fontSize: 8, color: TOURING_TEAL, letterSpacing: 0.4 },
  title: { fontFamily: 'dogicapixelbold', fontSize: 15, lineHeight: 22, color: TOURING_NAVY },
  titleCompact: { fontSize: 12, lineHeight: 17 },
  introLead: { fontFamily: 'dogicapixel', fontSize: 8.5, lineHeight: 15, color: SLATE },
  introLeadCompact: { fontSize: 7.5, lineHeight: 12 },
  copy: { fontFamily: 'dogicapixel', fontSize: 8.5, lineHeight: 15, color: SLATE },

  stepsList: { gap: 6 },
  stepsListCompact: { gap: 4 },
  stepBox: {
    flexDirection: 'row',
    backgroundColor: SURFACE,
    borderWidth: 1.5,
    borderColor: BORDER_SOFT,
    borderRadius: 10,
    overflow: 'hidden',
  },
  stepBoxCompact: { borderRadius: 8 },
  stepStripe: { width: 5 },
  stepContent: { flex: 1, paddingVertical: 7, paddingHorizontal: 10, gap: 3 },
  stepContentCompact: { paddingVertical: 5, paddingHorizontal: 8, gap: 2 },
  stepTitle: { fontFamily: 'dogicapixelbold', fontSize: 8, color: TOURING_NAVY },
  stepBody: { fontFamily: 'dogicapixel', fontSize: 7.5, lineHeight: 13, color: MUTED },

  penaltyBox: {
    backgroundColor: '#F6E4DF',
    borderWidth: 1.5,
    borderColor: '#D6A49B',
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 10,
    gap: 3,
  },
  penaltyBoxCompact: { paddingVertical: 5, paddingHorizontal: 8, gap: 2 },
  penaltyTitle: { fontFamily: 'dogicapixelbold', fontSize: 8, color: '#8F322B' },
  penaltyText: { fontFamily: 'dogicapixel', fontSize: 7.5, lineHeight: 12.5, color: '#6F2A25' },

  primaryButton: {
    minHeight: 44,
    backgroundColor: TOURING_TEAL,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: '#136F6A',
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonCompact: { minHeight: 38, paddingVertical: 8, borderBottomWidth: 4 },
  primaryButtonPressed: { borderBottomWidth: 2, transform: [{ translateY: 2 }] },
  primaryButtonText: { fontFamily: 'dogicapixelbold', fontSize: 10, color: '#FFFFFF', textAlign: 'center' },
  disabledButton: { opacity: 0.5 },

  waitingBox: {
    backgroundColor: '#EFE4C8',
    borderWidth: 1.5,
    borderColor: BORDER_SOFT,
    borderRadius: 9,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  waitingBoxText: { fontFamily: 'dogicapixelbold', fontSize: 8.5, lineHeight: 14, color: SLATE, textAlign: 'center' },

  countdownBadge: {
    alignSelf: 'center',
    minWidth: 72,
    paddingVertical: 8,
    paddingHorizontal: 18,
    backgroundColor: SLATE,
    borderRadius: 12,
    alignItems: 'center',
  },
  countdown: { fontFamily: 'dogicapixelbold', fontSize: 30, color: TOURING_CREAM },
  countdownCompact: { fontSize: 22 },
  waitingBadge: {
    backgroundColor: '#EFE4C8',
    borderWidth: 1,
    borderColor: BORDER_SOFT,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 9,
    alignSelf: 'flex-start',
  },
  waitingTimer: { fontFamily: 'dogicapixelbold', fontSize: 8, color: SLATE },

  timerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: SLATE,
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  timerCardCompact: { paddingVertical: 5, paddingHorizontal: 8 },
  timerCardPreview: { borderWidth: 2, borderColor: TOURING_GOLD },
  timerCardUrgent: { backgroundColor: '#A93D3D' },
  timerCopy: { flex: 1, gap: 2 },
  timerTeam: { fontFamily: 'dogicapixelbold', fontSize: 8.5, color: TOURING_CREAM },
  timerLabel: { fontFamily: 'dogicapixel', fontSize: 7, color: '#B7C7D6' },
  timerPill: {
    backgroundColor: '#1B2836',
    borderRadius: 7,
    paddingVertical: 4,
    paddingHorizontal: 9,
  },
  timerPillPreview: { backgroundColor: '#3A4E63' },
  timerPillUrgent: { backgroundColor: '#7E2B2B' },
  timerValue: { fontFamily: 'dogicapixelbold', fontSize: 15, color: TOURING_CREAM, fontVariant: ['tabular-nums'] },
  timerValueCompact: { fontSize: 13 },

  symbols: { flexDirection: 'row', gap: 5 },
  symbolBadge: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 4,
    alignItems: 'center',
    backgroundColor: SURFACE,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: BORDER_SOFT,
  },
  symbolBadgeCompact: { paddingVertical: 4.5 },
  symbolCollected: { backgroundColor: TOURING_TEAL, borderColor: '#15827C' },
  symbolBadgeText: { fontFamily: 'dogicapixelbold', fontSize: 7, color: SLATE },
  symbolBadgeTextCollected: { color: '#FFFFFF' },

  statusStrip: {
    backgroundColor: '#EFE4C8',
    borderWidth: 1,
    borderColor: BORDER_SOFT,
    borderRadius: 7,
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  statusStripDanger: { backgroundColor: '#F6E4DF', borderColor: '#D6A49B' },
  statusStripText: { fontFamily: 'dogicapixelbold', fontSize: 7, color: SLATE, lineHeight: 11 },
  statusStripTextDanger: { color: '#8F322B' },

  mazeWrap: { alignItems: 'center', gap: 5 },
  mazeFrame: {
    padding: 5,
    backgroundColor: TOURING_NAVY,
    borderWidth: 2,
    borderColor: '#1B2836',
    borderRadius: 11,
  },
  mazeFrameCompact: { padding: 4, borderRadius: 9 },
  maze: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#1E2B38' },
  cell: { alignItems: 'center', justifyContent: 'center' },
  cellFog: { backgroundColor: '#1E2B38' },
  cellLitStone: { backgroundColor: '#2E4052' },
  cellReachable: { backgroundColor: '#395066' },
  cellVisited: { backgroundColor: '#485C5E' },
  cellCheckpoint: { backgroundColor: '#3A6B67' },
  cellGolden: { backgroundColor: '#D9AD52' },
  cellCurrent: { backgroundColor: TOURING_TEAL },
  cellWrong: { backgroundColor: '#B94444' },
  cellPressed: { backgroundColor: '#4D7C7E' },
  cellGlyph: { color: TOURING_CREAM, textAlign: 'center' },
  goldenDot: { color: TOURING_NAVY, fontWeight: '900' },
  fogExit: { opacity: 0.45 },

  hintPill: {
    alignSelf: 'stretch',
    backgroundColor: '#EFE4C8',
    borderWidth: 1,
    borderColor: BORDER_SOFT,
    borderRadius: 7,
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  hintPillDanger: { backgroundColor: '#F6E4DF', borderColor: '#D6A49B' },
  hintText: { fontFamily: 'dogicapixelbold', fontSize: 7, lineHeight: 11, color: SLATE, textAlign: 'center' },
  hintTextDanger: { color: '#8F322B' },

  resultBanner: {
    backgroundColor: SLATE,
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  resultHeading: { fontFamily: 'dogicapixelbold', fontSize: 9.5, lineHeight: 15, color: TOURING_CREAM, textAlign: 'center' },

  miniStrip: {
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'space-between',
    backgroundColor: SURFACE,
    borderWidth: 1.5,
    borderColor: BORDER_SOFT,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  miniChip: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 },
  miniDot: { width: 7, height: 7, borderRadius: 3.5 },
  miniLabel: { fontFamily: 'dogicapixelbold', fontSize: 6.5, color: SLATE, flexShrink: 1 },
  miniScore: { fontFamily: 'dogicapixelbold', fontSize: 7, color: TOURING_TEAL },

  resultsCard: {
    backgroundColor: SURFACE,
    borderWidth: 1.5,
    borderColor: BORDER_SOFT,
    borderRadius: 10,
    paddingHorizontal: 10,
  },
  resultsCardCompact: { paddingHorizontal: 8 },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#ECE2CA',
  },
  resultRowCompact: { paddingVertical: 4.5, gap: 6 },
  resultRowLast: { borderBottomWidth: 0 },
  teamDot: { width: 6, height: 20, borderRadius: 3 },
  resultName: { flex: 1, gap: 2 },
  teamName: { fontFamily: 'dogicapixelbold', fontSize: 8, color: TOURING_NAVY },
  resultStatus: { fontFamily: 'dogicapixel', fontSize: 7, color: MUTED },
  resultScoreCol: { alignItems: 'flex-end', gap: 1 },
  points: { fontFamily: 'dogicapixelbold', fontSize: 12, color: TOURING_TEAL },
  pointsCompact: { fontSize: 10.5 },
  sips: { fontFamily: 'dogicapixelbold', fontSize: 6.5, color: '#8F322B' },

  teamSelector: { flexDirection: 'row', gap: 5, flexWrap: 'wrap' },
  teamTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 8,
    backgroundColor: SURFACE,
    borderWidth: 1.5,
    borderColor: BORDER_SOFT,
    borderRadius: 7,
  },
  teamTabCompact: { paddingVertical: 4, paddingHorizontal: 6 },
  teamTabActive: { backgroundColor: SLATE, borderColor: SLATE },
  teamTabDot: { width: 7, height: 7, borderRadius: 3.5 },
  teamTabText: { fontFamily: 'dogicapixelbold', fontSize: 7, color: SLATE },
  teamTabTextActive: { color: TOURING_CREAM },

  errorBox: {
    backgroundColor: '#F6E4DF',
    borderWidth: 1.5,
    borderColor: '#D6A49B',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  errorText: { fontFamily: 'dogicapixel', fontSize: 7.5, lineHeight: 12, color: '#8F322B', textAlign: 'center' },
});
