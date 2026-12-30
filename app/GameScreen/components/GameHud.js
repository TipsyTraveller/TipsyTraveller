import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTeamPlayers } from '../constants/challenges';
import { getTeamDrinkTotal } from '../drinkLedger';
import { compareTeamStandings } from '../gameplayState';
import { BADGE_OPTIONS } from '../../shared/storage/userSettings';
import SantaHat from '../../shared/christmas/SantaHat';
import SnowCap from '../../shared/christmas/SnowCap';
import { useTranslation } from '../../shared/i18n/useTranslation';

const getBadgeEmoji = (badgeId) => (
  BADGE_OPTIONS.find((badge) => badge.id === badgeId)?.emoji || '🙂'
);

const getShortTeamLabel = (label = '', index = 0) => {
  const match = String(label).match(/(\d+)/);
  if (match) return `T${match[1]}`;
  return String(label).slice(0, 3).toUpperCase() || `T${index + 1}`;
};

const CELEBRATION_COLORS = ['#E8412F', '#FFD700', '#1BA39C', '#FFFFFF', '#6C5CE7'];

const WinnerCelebration = ({ onSkip, winnerLabel }) => {
  const { height } = useWindowDimensions();
  const { t } = useTranslation();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 3400,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    animation.start();
    const timeout = setTimeout(onSkip, 4000);
    return () => {
      animation.stop();
      clearTimeout(timeout);
    };
  }, [onSkip, progress]);

  return (
    <View accessibilityViewIsModal style={styles.celebrationOverlay}>
      {Array.from({ length: 22 }, (_, index) => (
        <Animated.View
          key={index}
          pointerEvents="none"
          style={[
            styles.confetti,
            {
              left: `${(index * 37) % 96}%`,
              backgroundColor: CELEBRATION_COLORS[index % CELEBRATION_COLORS.length],
              transform: [
                { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-80 - (index % 4) * 30, height + 50] }) },
                { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${360 + index * 45}deg`] }) },
              ],
            },
          ]}
        />
      ))}
      <Text style={styles.trophy}>🏆</Text>
      <Text style={styles.celebrationTitle}>{t('hud.winner.title', { team: winnerLabel || t('hud.winner.fallbackTeam') })}</Text>
      <Text style={styles.celebrationSubtitle}>{t('hud.winner.subtitle')}</Text>
      <Pressable accessibilityLabel={t('hud.winner.skipA11y')} onPress={onSkip} style={styles.skipCelebrationButton}>
        <Text style={styles.skipCelebrationText}>{t('hud.winner.viewResults')}</Text>
      </Pressable>
    </View>
  );
};

const GameHud = ({
  activeTeamColor = '#1BA39C',
  activeTeamId,
  activeTeamLabel = 'Team 1',
  canRematch,
  fromName = 'Start',
  gamePieces = [],
  isDetour = false,
  lastRoll,
  onAdjustDrinks,
  onLeaveGame,
  onRematch,
  podium = false,
  progress = '1 / 1',
  rankByPoints = false,
  remainingMoves = 0,
  routeStopNames = [],
  state,
  teamMembers,
  teamProgress = {},
  toName = '',
  totalStops = 1,
  turnNumber = 1,
}) => {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { t, tc, language } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const dismissCelebration = useCallback(() => setShowCelebration(false), []);

  useEffect(() => {
    setShowCelebration(state === 'done');
  }, [state]);

  useEffect(() => {
    if (state === 'done' || state === 'roadblock' || state === 'challenge') {
      setIsExpanded(false);
    }
  }, [state]);

  const standings = useMemo(() => (
    [...gamePieces].sort((left, right) => (
      compareTeamStandings(teamProgress[left.id], teamProgress[right.id], rankByPoints)
    ))
  ), [gamePieces, rankByPoints, teamProgress]);

  const statusLine = useMemo(() => {
    const from = tc(fromName);
    if (state === 'moving') {
      return t('hud.status.moving', { roll: lastRoll ?? '?', from, to: tc(toName), count: remainingMoves });
    }
    if (state === 'challenge') {
      return t('hud.status.challenge', { from });
    }
    if (isDetour) {
      return t('hud.status.detour', { from, progress });
    }
    return t('hud.status.stop', { from, progress });
  }, [fromName, isDetour, language, lastRoll, progress, remainingMoves, state, toName]);

  const maxExpandedHeight = Math.max(210, height - insets.top - insets.bottom - 16);
  const expandedWidth = Math.min(390, Math.max(276, width - insets.left - insets.right - 76));

  return (
    <>
      {state !== 'done' && state !== 'roadblock' && (
        <>
          {isExpanded && (
            <Pressable
              accessibilityLabel={t('hud.scoreboard.closeA11y')}
              onPress={() => setIsExpanded(false)}
              style={styles.backdrop}
            />
          )}

          <View
            pointerEvents="box-none"
            style={[
              styles.hudPositioner,
              {
                left: insets.left + 10,
                top: insets.top + 8,
              },
            ]}
          >
            {!isExpanded ? (
              <Pressable
                accessibilityHint={t('hud.scoreboard.expandHint')}
                accessibilityLabel={t('hud.scoreboard.openA11y', { team: activeTeamLabel, status: statusLine })}
                accessibilityRole="button"
                onPress={() => setIsExpanded(true)}
                style={({ pressed }) => [
                  styles.collapsedCard,
                  pressed && styles.cardPressed,
                ]}
              >
                <View style={styles.collapsedHeaderRow}>
                  <View style={styles.activeTeamWrap}>
                    <View
                      style={[
                        styles.activeTeamDot,
                        { backgroundColor: activeTeamColor || '#1BA39C' },
                      ]}
                    />
                    <Text numberOfLines={1} style={styles.activeTeamTitle}>
                      {activeTeamLabel}
                    </Text>
                    {isDetour && (
                      <View style={styles.detourMiniBadge}>
                        <Text style={styles.detourMiniBadgeText}>{t('hud.detour')}</Text>
                      </View>
                    )}
                  </View>

                  <Text style={styles.expandLabel}>{t('hud.scoreboard.scores')}</Text>
                </View>

                <Text numberOfLines={2} style={styles.statusText}>
                  {statusLine}
                </Text>

                <View style={styles.miniStandingsRow}>
                  {gamePieces.map((piece, index) => {
                    const pieceProgress = teamProgress[piece.id] || {};
                    const isActive = piece.id === activeTeamId;
                    const drinks = getTeamDrinkTotal(pieceProgress.playerDrinks);
                    const score = Number(pieceProgress.score) || 0;

                    return (
                      <View
                        key={piece.id}
                        style={[
                          styles.miniTeamChip,
                          isActive && styles.miniTeamChipActive,
                        ]}
                      >
                        <View
                          style={[
                            styles.miniTeamDot,
                            { backgroundColor: piece.color },
                          ]}
                        />
                        <Text style={styles.miniTeamLabel}>
                          {getShortTeamLabel(piece.label, index)}
                        </Text>
                        <Text style={styles.miniTeamScore}>{score}</Text>
                        <Text
                          style={[
                            styles.miniDrinkText,
                            drinks === 0 && styles.miniDrinkTextMuted,
                          ]}
                        >
                          {`🍺 ${drinks}`}
                        </Text>
                      </View>
                    );
                  })}
                </View>
                <SnowCap inset={8} />
                <SantaHat width={28} rotate={-10} style={{ left: '45%', top: -7 }} />
              </Pressable>
            ) : (
              <View
                style={[
                  styles.expandedCard,
                  {
                    width: expandedWidth,
                    maxHeight: maxExpandedHeight,
                  },
                ]}
              >
                <View style={styles.expandedHeader}>
                  <View style={styles.expandedTitleWrap}>
                    <Text style={styles.expandedTitle}>{t('hud.scoreboard.title')}</Text>
                    <Text style={styles.expandedSubtitle}>
                      {t('hud.scoreboard.turnLine', { turn: turnNumber, team: activeTeamLabel.toUpperCase() })}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityLabel={t('hud.scoreboard.collapseA11y')}
                    accessibilityRole="button"
                    onPress={() => setIsExpanded(false)}
                    style={({ pressed }) => [
                      styles.collapseButton,
                      pressed && styles.controlButtonPressed,
                    ]}
                  >
                    <Text style={styles.collapseButtonText}>{t('hud.scoreboard.close')}</Text>
                  </Pressable>
                </View>

                <View style={styles.activeBanner}>
                  <View
                    style={[
                      styles.activeTeamDot,
                      { backgroundColor: activeTeamColor || '#1BA39C' },
                    ]}
                  />
                  <Text numberOfLines={1} style={styles.activeBannerText}>
                    {statusLine}
                  </Text>
                </View>

                <ScrollView
                  bounces={false}
                  contentContainerStyle={styles.teamListContent}
                  showsVerticalScrollIndicator={false}
                  style={styles.teamListScroll}
                >
                  {standings.map((piece, index) => {
                    const pieceProgress = teamProgress[piece.id] || {};
                    const isActive = piece.id === activeTeamId;
                    const legIndex = Number(pieceProgress.currentLeg) || 0;
                    const stopName = tc(routeStopNames[legIndex] || fromName || 'Start');
                    const stopNumber = Math.min(legIndex + 1, Math.max(1, totalStops));
                    const score = Number(pieceProgress.score) || 0;
                    const drinks = getTeamDrinkTotal(pieceProgress.playerDrinks);
                    const playerDrinksMap = pieceProgress.playerDrinks || {};
                    const players = getTeamPlayers(teamMembers, piece.id);

                    return (
                      <View
                        key={piece.id}
                        style={[
                          styles.teamRowCard,
                          isActive && styles.teamRowCardActive,
                        ]}
                      >
                        <View style={styles.teamRowMain}>
                          <View style={styles.teamIdentityCol}>
                            <View style={styles.teamTitleLine}>
                              <Text style={styles.rankBadgeText}>{`#${index + 1}`}</Text>
                              <View
                                style={[
                                  styles.teamDot,
                                  { backgroundColor: piece.color },
                                ]}
                              />
                              <Text numberOfLines={1} style={styles.teamRowName}>
                                {piece.label}
                              </Text>
                              {isActive && (
                                <View style={styles.turnTag}>
                                  <Text style={styles.turnTagText}>{t('hud.scoreboard.turnTag')}</Text>
                                </View>
                              )}
                              {pieceProgress.detour && (
                                <View style={styles.detourTag}>
                                  <Text style={styles.detourTagText}>{t('hud.detour')}</Text>
                                </View>
                              )}
                              {pieceProgress.isDone && (
                                <View style={styles.doneTag}>
                                  <Text style={styles.doneTagText}>{t('hud.scoreboard.finishTag')}</Text>
                                </View>
                              )}
                            </View>

                            <Text numberOfLines={1} style={styles.teamMetaText}>
                              {t('hud.scoreboard.teamMeta', { stop: stopName, number: stopNumber, total: Math.max(1, totalStops), score })}
                            </Text>
                          </View>

                          <View style={styles.drinkControlsWrap}>
                            <Pressable
                              accessibilityLabel={t('hud.scoreboard.removeTeamDrinkA11y', { team: piece.label })}
                              accessibilityRole="button"
                              disabled={drinks <= 0}
                              onPress={() => onAdjustDrinks?.({ teamId: piece.id, delta: -1 })}
                              style={({ pressed }) => [
                                styles.drinkAdjustBtn,
                                drinks <= 0 && styles.drinkAdjustBtnDisabled,
                                pressed && drinks > 0 && styles.controlButtonPressed,
                              ]}
                            >
                              <Text style={styles.teamDrinkAdjustBtnText}>{t('hud.scoreboard.minusEach')}</Text>
                            </Pressable>

                            <View style={styles.drinkCountBox}>
                              <Text style={styles.drinkCountValue}>{`🍺 ${drinks}`}</Text>
                              <Text style={styles.drinkCountLabel}>
                                {t('hud.sipsLabel', { count: drinks })}
                              </Text>
                            </View>

                            <Pressable
                              accessibilityLabel={t('hud.scoreboard.addTeamDrinkA11y', { team: piece.label })}
                              accessibilityRole="button"
                              onPress={() => onAdjustDrinks?.({ teamId: piece.id, delta: 1 })}
                              style={({ pressed }) => [
                                styles.drinkAdjustBtn,
                                styles.drinkAddBtn,
                                pressed && styles.controlButtonPressed,
                              ]}
                            >
                              <Text style={[styles.teamDrinkAdjustBtnText, styles.drinkAddBtnText]}>{t('hud.scoreboard.plusEach')}</Text>
                            </Pressable>
                          </View>
                        </View>

                        {players.length > 0 && (
                          <View style={styles.playersSection}>
                            {players.map((player, playerIndex) => {
                              const playerName = player.name || t('hud.scoreboard.playerFallback', { number: playerIndex + 1 });
                              const playerId = player.playerId;
                              const pDrinks = Math.max(0, Number(playerDrinksMap[playerId]?.drinks) || 0);

                              return (
                                <View
                                  key={`${piece.id}-${playerId}`}
                                  style={styles.playerChip}
                                >
                                  <Text numberOfLines={1} style={styles.playerChipName}>
                                    {playerName}
                                  </Text>
                                  {pDrinks > 0 && (
                                    <Pressable
                                      accessibilityLabel={t('hud.scoreboard.removePlayerDrinkA11y', { name: playerName })}
                                      accessibilityRole="button"
                                      onPress={() => onAdjustDrinks?.({
                                        teamId: piece.id,
                                        delta: -1,
                                        playerId,
                                      })}
                                      style={({ pressed }) => [
                                        styles.playerMiniBtn,
                                        pressed && styles.controlButtonPressed,
                                      ]}
                                    >
                                      <Text style={styles.playerMiniBtnText}>−</Text>
                                    </Pressable>
                                  )}
                                  <Text style={styles.playerChipDrinks}>{`🍺${pDrinks}`}</Text>
                                  <Pressable
                                    accessibilityLabel={t('hud.scoreboard.addPlayerDrinkA11y', { name: playerName })}
                                    accessibilityRole="button"
                                    onPress={() => onAdjustDrinks?.({
                                      teamId: piece.id,
                                      delta: 1,
                                      playerId,
                                    })}
                                    style={({ pressed }) => [
                                      styles.playerMiniBtn,
                                      styles.playerMiniAddBtn,
                                      pressed && styles.controlButtonPressed,
                                    ]}
                                  >
                                    <Text style={[styles.playerMiniBtnText, styles.playerMiniAddText]}>+</Text>
                                  </Pressable>
                                </View>
                              );
                            })}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </ScrollView>

                <Text style={styles.footerHintText}>{t('hud.scoreboard.footerHint')}</Text>
              </View>
            )}
          </View>
        </>
      )}

      {/* With a podium on screen, the standings are on its road signs. */}
      {state === 'done' && !podium && (
        <View
          pointerEvents="auto"
          style={[styles.doneOverlay, { top: insets.top + 8 }]}
        >
          <Text style={styles.doneText}>{t('hud.done.wins', { team: standings[0]?.label ?? '' })}</Text>
          <ScrollView
            bounces={false}
            contentContainerStyle={styles.standingsContent}
            showsVerticalScrollIndicator={false}
            style={styles.standings}
          >
            {standings.map((piece, index) => {
              const pieceProgress = teamProgress[piece.id] || {};
              const finishPosition = Number(pieceProgress.finishPosition) || index + 1;
              const drinks = getTeamDrinkTotal(pieceProgress.playerDrinks);
              const players = getTeamPlayers(teamMembers, piece.id);
              return (
                <View key={piece.id} style={styles.standingBlock}>
                  <View style={styles.standingRow}>
                    <Text style={styles.standingPlace}>{`#${index + 1}`}</Text>
                    <View style={[styles.teamDot, { backgroundColor: piece.color }]} />
                    <Text style={styles.standingTeam}>{piece.label}</Text>
                    <Text style={styles.standingFinish}>{t('hud.done.finish', { position: finishPosition })}</Text>
                    <Text style={styles.standingDrinks}>{`🍺 ${drinks}`}</Text>
                    <Text style={styles.standingScore}>{t('hud.points', { score: pieceProgress.score || 0 })}</Text>
                  </View>
                  {players.map((player) => (
                    <Text key={player.playerId} style={styles.standingPlayer}>
                      {`${getBadgeEmoji(player.badge)} ${player.name} · 🍺 ${pieceProgress.playerDrinks?.[player.playerId]?.drinks || 0}`}
                    </Text>
                  ))}
                </View>
              );
            })}
          </ScrollView>
          {!canRematch && (
            <Text style={styles.hostRestartText}>{t('hud.done.waitingRematch')}</Text>
          )}
          <View style={styles.doneActions}>
            <Pressable
              accessibilityLabel={t('hud.done.leave')}
              accessibilityRole="button"
              onPress={onLeaveGame}
              style={({ pressed }) => [
                styles.leaveButton,
                pressed && styles.controlButtonPressed,
              ]}
            >
              <Text style={styles.leaveText}>{t('hud.done.leave')}</Text>
            </Pressable>
            {canRematch && (
              <Pressable
                accessibilityLabel={t('hud.done.rematchA11y')}
                accessibilityRole="button"
                onPress={onRematch}
                style={({ pressed }) => [
                  styles.restartButton,
                  pressed && styles.controlButtonPressed,
                ]}
              >
                <Text style={styles.restartText}>{t('hud.done.rematch')}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
      {state === 'done' && !podium && showCelebration && (
        <WinnerCelebration
          onSkip={dismissCelebration}
          winnerLabel={standings[0]?.label}
        />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  celebrationOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 40,
    elevation: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(21, 34, 46, 0.94)',
    overflow: 'hidden',
  },
  confetti: { position: 'absolute', top: 0, width: 10, height: 18, borderRadius: 2 },
  trophy: { fontSize: 56, marginBottom: 10 },
  celebrationTitle: { fontFamily: 'dogicapixelbold', fontSize: 25, color: '#FFD700', textAlign: 'center', textTransform: 'uppercase' },
  celebrationSubtitle: { fontFamily: 'dogicapixelbold', fontSize: 10, color: '#FFFFFF', marginTop: 10 },
  skipCelebrationButton: { marginTop: 24, backgroundColor: '#FFF1CD', borderWidth: 2, borderColor: '#111111', borderRadius: 8, paddingHorizontal: 18, paddingVertical: 12 },
  skipCelebrationText: { fontFamily: 'dogicapixelbold', fontSize: 9, color: '#111111' },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(17, 17, 17, 0.18)',
    zIndex: 8,
  },
  hudPositioner: {
    position: 'absolute',
    zIndex: 9,
  },
  collapsedCard: {
    minWidth: 215,
    maxWidth: 320,
    backgroundColor: 'rgba(255, 241, 205, 0.96)',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: 'rgba(44, 62, 80, 0.45)',
    shadowColor: '#223144',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 4,
  },
  cardPressed: {
    transform: [{ translateY: 1 }],
    opacity: 0.95,
  },
  collapsedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  activeTeamWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: 6,
  },
  activeTeamDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1,
    borderColor: '#2C3E50',
  },
  activeTeamTitle: {
    color: '#111111',
    fontSize: 10,
    fontFamily: 'dogicapixelbold',
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  detourMiniBadge: {
    backgroundColor: '#FFD700',
    borderWidth: 1,
    borderColor: '#111111',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  detourMiniBadgeText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 6,
  },
  expandLabel: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 6.5,
  },
  statusText: {
    color: '#2C3E50',
    fontSize: 8,
    lineHeight: 12,
    fontFamily: 'dogicapixel',
    marginTop: 5,
  },
  miniStandingsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 11,
    rowGap: 4,
    marginTop: 7,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(44, 62, 80, 0.22)',
  },
  miniTeamChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    opacity: 0.66,
  },
  miniTeamChipActive: {
    opacity: 1,
  },
  miniTeamDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#2C3E50',
  },
  miniTeamLabel: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 7,
  },
  miniTeamScore: {
    color: '#1BA39C',
    fontFamily: 'dogicapixelbold',
    fontSize: 7,
  },
  miniDrinkText: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 6.5,
  },
  miniDrinkTextMuted: {
    opacity: 0.45,
  },

  expandedCard: {
    backgroundColor: '#FFF1CD',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: 'rgba(44, 62, 80, 0.5)',
    shadowColor: '#223144',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 8,
  },
  expandedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  expandedTitleWrap: {
    flex: 1,
  },
  expandedTitle: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
  },
  expandedSubtitle: {
    color: '#1BA39C',
    fontFamily: 'dogicapixelbold',
    fontSize: 7,
    marginTop: 2,
  },
  collapseButton: {
    paddingHorizontal: 4,
    paddingVertical: 5,
  },
  collapseButtonText: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 7,
  },
  activeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(44, 62, 80, 0.24)',
  },
  activeBannerText: {
    flex: 1,
    color: '#223144',
    fontFamily: 'dogicapixel',
    fontSize: 7.5,
  },
  teamListScroll: {
    marginTop: 4,
  },
  teamListContent: {
    gap: 6,
    paddingBottom: 2,
  },
  teamRowCard: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(44, 62, 80, 0.22)',
    paddingHorizontal: 2,
    paddingVertical: 9,
  },
  teamRowCardActive: {
    borderBottomColor: 'rgba(27, 163, 156, 0.5)',
  },
  teamRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  teamIdentityCol: {
    flex: 1,
    gap: 3,
  },
  teamTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  rankBadgeText: {
    color: '#D71920',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
  },
  teamDot: {
    width: 9,
    height: 9,
    borderWidth: 1.5,
    borderColor: '#111111',
    borderRadius: 5,
  },
  teamRowName: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 8.5,
    flexShrink: 1,
  },
  turnTag: {
    backgroundColor: '#1BA39C',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1.5,
  },
  turnTagText: {
    color: '#FFFFFF',
    fontFamily: 'dogicapixelbold',
    fontSize: 6,
  },
  detourTag: {
    backgroundColor: '#FFD700',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1.5,
    borderWidth: 1,
    borderColor: '#111111',
  },
  detourTagText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 6,
  },
  doneTag: {
    backgroundColor: '#27AE60',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1.5,
  },
  doneTagText: {
    color: '#FFFFFF',
    fontFamily: 'dogicapixelbold',
    fontSize: 6,
  },
  teamMetaText: {
    color: '#2C3E50',
    fontFamily: 'dogicapixel',
    fontSize: 7,
  },
  drinkControlsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  drinkAdjustBtn: {
    minWidth: 44,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(44, 62, 80, 0.4)',
    backgroundColor: 'rgba(255, 241, 205, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  drinkAdjustBtnDisabled: {
    opacity: 0.35,
  },
  drinkAddBtn: {
    backgroundColor: '#1BA39C',
  },
  drinkAdjustBtnText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
    lineHeight: 12,
  },
  teamDrinkAdjustBtnText: {
    color: '#565249',
    fontSize: 8,
    fontWeight: '900',
  },
  drinkAddBtnText: {
    color: '#FFFFFF',
  },
  drinkCountBox: {
    minWidth: 46,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 215, 0, 0.18)',
    borderRadius: 7,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  drinkCountValue: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
  },
  drinkCountLabel: {
    color: '#2C3E50',
    fontFamily: 'dogicapixel',
    fontSize: 5.5,
    marginTop: 1,
  },
  playersSection: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 6,
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: 'rgba(17, 17, 17, 0.12)',
  },
  playerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(34, 49, 68, 0.06)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  playerChipName: {
    color: '#223144',
    fontFamily: 'dogicapixelbold',
    fontSize: 6.5,
    maxWidth: 90,
  },
  playerChipDrinks: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 6.5,
  },
  playerMiniBtn: {
    width: 15,
    height: 15,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#111111',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerMiniAddBtn: {
    backgroundColor: '#1BA39C',
  },
  playerMiniBtnText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    lineHeight: 10,
  },
  playerMiniAddText: {
    color: '#FFFFFF',
  },
  controlButtonPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
  footerHintText: {
    color: '#2C3E50',
    fontFamily: 'dogicapixel',
    fontSize: 6.5,
    textAlign: 'center',
    marginTop: 8,
    opacity: 0.62,
  },

  doneOverlay: {
    position: 'absolute',
    top: 14,
    alignSelf: 'center',
    backgroundColor: '#FFF1CD',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderWidth: 3,
    borderColor: '#FFD700',
    minWidth: 270,
    zIndex: 10,
  },
  doneText: {
    color: '#111111',
    fontSize: 14,
    fontFamily: 'dogicapixelbold',
    textAlign: 'center',
  },
  standings: {
    marginTop: 9,
    maxHeight: 220,
  },
  standingsContent: {
    gap: 5,
  },
  standingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  standingBlock: {
    gap: 3,
  },
  standingPlayer: {
    marginLeft: 34,
    color: '#4A5568',
    fontFamily: 'dogicapixel',
    fontSize: 7,
  },
  standingPlace: {
    width: 22,
    color: '#D71920',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
  },
  standingTeam: {
    flex: 1,
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
  },
  standingDrinks: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    marginRight: 4,
  },
  standingScore: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
  },
  standingFinish: {
    color: '#1BA39C',
    fontFamily: 'dogicapixelbold',
    fontSize: 6,
  },
  doneActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  restartButton: {
    flex: 1,
    minHeight: 32,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#111111',
    borderRadius: 7,
    backgroundColor: '#1BA39C',
  },
  leaveButton: {
    flex: 1,
    minHeight: 32,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#111111',
    borderRadius: 7,
    backgroundColor: '#FFF1CD',
  },
  leaveText: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textTransform: 'uppercase',
  },
  restartText: {
    color: '#FFFFFF',
    fontFamily: 'dogicapixelbold',
    fontSize: 9,
    textTransform: 'uppercase',
  },
  hostRestartText: {
    marginTop: 7,
    color: '#2C3E50',
    fontFamily: 'dogicapixel',
    fontSize: 8,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
});

export default GameHud;
