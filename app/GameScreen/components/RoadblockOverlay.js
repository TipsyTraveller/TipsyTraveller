import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../../shared/i18n/useTranslation';
import HostZoom, { useHostViewport } from './HostZoom';

const RoadblockOverlay = memo(({
  canChoose,
  canFinalizeTimeout = canChoose,
  event,
  getNow = Date.now,
  onAction,
  teamLabel,
  large = false,
  visible,
}) => {
  const insets = useSafeAreaInsets();
  const { t, tc, language } = useTranslation();
  const { height, width, zoom } = useHostViewport(large);
  const isLandscape = width > height;
  const isShort = isLandscape && height < 430;
  const [secondsLeft, setSecondsLeft] = useState(null);
  const timeoutSentRef = useRef(false);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const canFinalizeTimeoutRef = useRef(canFinalizeTimeout);
  canFinalizeTimeoutRef.current = canFinalizeTimeout;

  const isChallenge = event?.status === 'challenge';
  const hasTimer = isChallenge && Number(event?.challenge?.durationSeconds) > 0;
  const isUrgent = hasTimer && secondsLeft !== null && secondsLeft <= 5;
  const detourNames = useMemo(
    () => (event?.detourStops || []).map((stop) => tc(stop.name)).join('  →  '),
    [event?.detourStops, language]
  );

  useEffect(() => {
    if (!visible || !hasTimer || !event?.challengeStartedAt) {
      setSecondsLeft(null);
      timeoutSentRef.current = false;
      return undefined;
    }

    const duration = Number(event.challenge.durationSeconds);
    const startedAt = Number(event.challengeStartedAt) || getNow();

    const update = () => {
      const elapsed = Math.max(0, (getNow() - startedAt) / 1000);
      const remaining = Math.max(0, Math.ceil(duration - elapsed));
      setSecondsLeft(remaining);
      if (remaining === 0 && canFinalizeTimeoutRef.current && !timeoutSentRef.current) {
        timeoutSentRef.current = true;
        onActionRef.current?.('timeout');
      }
    };

    update();
    const interval = setInterval(update, 250);
    return () => clearInterval(interval);
  }, [event?.challenge?.durationSeconds, event?.challengeStartedAt, getNow, hasTimer, visible]);

  if (!visible || !event) return null;

  const leftInset = Math.max(16, (insets?.left || 0) + 12);
  const rightInset = Math.max(16, (insets?.right || 0) + 12);
  const topInset = Math.max(12, (insets?.top || 0) + 8);
  const bottomInset = Math.max(12, (insets?.bottom || 0) + 8);

  const availableWidth = width - leftInset - rightInset;
  const cardWidth = isLandscape
    ? Math.min(640, Math.max(420, availableWidth - 16))
    : Math.min(500, availableWidth);
  const cardMaxHeight = Math.max(240, height - topInset - bottomInset);

  const overlay = (
    <View
      style={[
        styles.backdrop,
        {
          paddingLeft: leftInset,
          paddingRight: rightInset,
          paddingTop: topInset,
          paddingBottom: bottomInset,
        },
      ]}
    >
      <View style={[styles.card, { width: cardWidth, maxHeight: cardMaxHeight }]}>
        <View
          style={[
            styles.accentBar,
            isChallenge ? styles.accentBarChallenge : styles.accentBarChoice,
          ]}
        />
        <ScrollView
          style={styles.cardScroll}
          contentContainerStyle={[
            styles.cardScrollContent,
            isShort && styles.cardScrollContentCompact,
          ]}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.eyebrowGroup}>
              <View
                style={[
                  styles.statusBadge,
                  isChallenge ? styles.statusBadgeChallenge : styles.statusBadgeChoice,
                ]}
              >
                <Text
                  style={[
                    styles.statusBadgeText,
                    isChallenge ? styles.statusBadgeTextChallenge : styles.statusBadgeTextChoice,
                  ]}
                >
                  {t(isChallenge ? 'hud.roadblock.badgeChallenge' : 'hud.roadblock.badgeRoadblock')}
                </Text>
              </View>
              <Text style={styles.teamLabel} numberOfLines={1}>
                {teamLabel || t('hud.roadblock.leadingTeam')}
              </Text>
            </View>

            {hasTimer && (
              <View style={[styles.timerBadge, isUrgent && styles.timerBadgeUrgent]}>
                <Text style={[styles.timerText, isUrgent && styles.timerTextUrgent]}>
                  {secondsLeft ?? event.challenge?.durationSeconds}s
                </Text>
              </View>
            )}
          </View>

          <Text
            style={[
              styles.title,
              isShort && styles.titleCompact,
            ]}
            numberOfLines={2}
          >
            {isChallenge ? (tc(event.challenge?.title) || t('hud.roadblock.teamChallenge')) : t('hud.roadblock.closedTitle')}
          </Text>

          {isChallenge ? (
            /* Challenge Stage */
            <>
              <View style={[styles.infoBox, isShort && styles.infoBoxCompact]}>
                <Text style={styles.infoLabel}>{t('hud.roadblock.badgeChallenge')}</Text>
                <Text style={[styles.challengePrompt, isShort && styles.bodyCompact]}>
                  {tc(event.challenge?.prompt)}
                </Text>
              </View>

              <Text style={styles.helperText}>
                {t('hud.roadblock.note')}
              </Text>

              {canChoose ? (
                <View style={[styles.actionsRow, isShort && styles.actionsCompact]}>
                  <Pressable
                    style={({ pressed }) => [styles.btn, styles.rowBtn, styles.btnPrimary, isShort && styles.btnCompact, pressed && styles.btnPressed]}
                    onPress={() => onAction?.('completed')}
                    accessibilityRole="button"
                    accessibilityLabel={t('hud.roadblock.passedA11y')}
                  >
                    <Text style={styles.btnPrimaryText}>{t('hud.roadblock.passed')}</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [styles.btn, styles.rowBtn, styles.btnFail, isShort && styles.btnCompact, pressed && styles.btnPressed]}
                    onPress={() => onAction?.('detour')}
                    accessibilityRole="button"
                    accessibilityLabel={t('hud.roadblock.failedA11y')}
                  >
                    <Text style={styles.btnFailText}>{t('hud.roadblock.failed')}</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={[styles.waitingBox, isShort && styles.actionsCompact]}>
                  <Text style={styles.waitingText}>{t('hud.roadblock.waitingLeader')}</Text>
                </View>
              )}
            </>
          ) : (
            /* Choice Stage */
            <>
              <Text style={[styles.choiceBody, isShort && styles.bodyCompact]}>
                {t('hud.roadblock.choiceBody')}
              </Text>

              <View style={[styles.infoBox, isShort && styles.infoBoxCompact]}>
                <View style={styles.detourHeader}>
                  <View style={styles.detourDot} />
                  <Text style={styles.infoLabel}>
                    {event?.detourStops?.length
                      ? t('hud.roadblock.detourTagStops', { count: event.detourStops.length })
                      : t('hud.roadblock.detourTag')}
                  </Text>
                </View>
                <Text style={[styles.detourRoute, isShort && styles.detourRouteCompact]} numberOfLines={3}>
                  {detourNames || t('hud.roadblock.scenicDetour')}
                </Text>
                <Text style={styles.detourHint}>
                  {t('hud.roadblock.detourHint')}
                </Text>
              </View>

              {canChoose ? (
                <View
                  style={[
                    isLandscape ? styles.actionsRow : styles.actionsStack,
                    isShort && styles.actionsCompact,
                  ]}
                >
                  <Pressable
                    style={({ pressed }) => [
                      styles.btn,
                      isLandscape && styles.rowBtn,
                      styles.btnPrimary,
                      isShort && styles.btnCompact,
                      pressed && styles.btnPressed,
                    ]}
                    onPress={() => onAction?.('challenge')}
                    accessibilityRole="button"
                    accessibilityLabel={t('hud.roadblock.doChallengeA11y')}
                  >
                    <Text style={styles.btnPrimaryText}>{t('hud.roadblock.doChallenge')}</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.btn,
                      isLandscape && styles.rowBtn,
                      styles.btnSecondary,
                      isShort && styles.btnCompact,
                      pressed && styles.btnPressed,
                    ]}
                    onPress={() => onAction?.('detour')}
                    accessibilityRole="button"
                    accessibilityLabel={t('hud.roadblock.detourA11y')}
                  >
                    <Text style={styles.btnSecondaryText}>{t('hud.roadblock.takeDetour')}</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={[styles.waitingBox, isShort && styles.actionsCompact]}>
                  <Text style={styles.waitingText}>{t('hud.roadblock.waitingChoice')}</Text>
                </View>
              )}
            </>
          )}
        </ScrollView>
      </View>
    </View>
  );
  return <HostZoom zIndex={20} zoom={zoom}>{overlay}</HostZoom>;
});

RoadblockOverlay.displayName = 'RoadblockOverlay';

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 35, 0.42)',
    zIndex: 20,
  },
  card: {
    backgroundColor: '#FFF1CD',
    borderColor: '#223144',
    borderWidth: 3,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#111111',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 12,
  },
  accentBar: {
    height: 6,
    width: '100%',
  },
  accentBarChoice: {
    backgroundColor: '#E8A838',
  },
  accentBarChallenge: {
    backgroundColor: '#1BA39C',
  },
  cardScroll: {
    width: '100%',
  },
  cardScrollContent: {
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 22,
  },
  cardScrollContentCompact: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 10,
  },
  eyebrowGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusBadge: {
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderWidth: 1.5,
  },
  statusBadgeChoice: {
    backgroundColor: '#FCE9BE',
    borderColor: '#C48A1E',
  },
  statusBadgeChallenge: {
    backgroundColor: '#E0F4F2',
    borderColor: '#1BA39C',
  },
  statusBadgeText: {
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  statusBadgeTextChoice: {
    color: '#7A5100',
  },
  statusBadgeTextChallenge: {
    color: '#0F6B66',
  },
  teamLabel: {
    flexShrink: 1,
    color: '#4A5A6B',
    fontFamily: 'dogicapixelbold',
    fontSize: 9,
    textTransform: 'uppercase',
  },
  title: {
    color: '#223144',
    fontFamily: 'dogicapixelbold',
    fontSize: 22,
    lineHeight: 28,
    textTransform: 'uppercase',
  },
  titleCompact: {
    fontSize: 18,
    lineHeight: 24,
  },
  timerBadge: {
    backgroundColor: '#FFFFFF',
    borderColor: '#223144',
    borderWidth: 2,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
    minWidth: 58,
    alignItems: 'center',
  },
  timerBadgeUrgent: {
    backgroundColor: '#E8412F',
    borderColor: '#9B1D1D',
  },
  timerText: {
    color: '#223144',
    fontFamily: 'dogicapixelbold',
    fontSize: 13,
  },
  timerTextUrgent: {
    color: '#FFFFFF',
  },
  choiceBody: {
    color: '#2C3E50',
    fontFamily: 'dogicapixel',
    fontSize: 11,
    lineHeight: 18,
    marginTop: 8,
  },
  bodyCompact: {
    fontSize: 10,
    lineHeight: 16,
  },
  infoBox: {
    backgroundColor: '#FFFFFF',
    borderColor: 'rgba(34, 49, 68, 0.25)',
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 14,
  },
  infoBoxCompact: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 10,
  },
  detourHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  detourDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E8A838',
  },
  infoLabel: {
    color: '#4A5A6B',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  detourRoute: {
    color: '#223144',
    fontFamily: 'dogicapixelbold',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 2,
  },
  detourRouteCompact: {
    fontSize: 11,
    lineHeight: 17,
  },
  detourHint: {
    color: '#5B6570',
    fontFamily: 'dogicapixel',
    fontSize: 9,
    lineHeight: 14,
    marginTop: 6,
  },
  challengePrompt: {
    color: '#223144',
    fontFamily: 'dogicapixel',
    fontSize: 12,
    lineHeight: 20,
    marginTop: 6,
  },
  helperText: {
    color: '#4A5A6B',
    fontFamily: 'dogicapixel',
    fontSize: 9,
    lineHeight: 15,
    marginTop: 10,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
  },
  actionsStack: {
    flexDirection: 'column',
    gap: 10,
    marginTop: 18,
  },
  actionsCompact: {
    marginTop: 12,
  },
  btn: {
    borderColor: '#223144',
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
  },
  btnCompact: {
    minHeight: 42,
    paddingVertical: 9,
  },
  rowBtn: {
    flex: 1,
  },
  btnPrimary: {
    backgroundColor: '#1BA39C',
  },
  btnSecondary: {
    backgroundColor: '#FFFFFF',
  },
  btnFail: {
    backgroundColor: '#FDECEB',
    borderColor: '#B3261E',
  },
  btnPrimaryText: {
    color: '#FFFFFF',
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
    lineHeight: 14,
    textAlign: 'center',
  },
  btnSecondaryText: {
    color: '#223144',
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
    lineHeight: 14,
    textAlign: 'center',
  },
  btnFailText: {
    color: '#B3261E',
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
    lineHeight: 14,
    textAlign: 'center',
  },
  btnPressed: {
    transform: [{ translateY: 2 }],
    borderBottomWidth: 2,
  },
  waitingBox: {
    backgroundColor: '#FAF3E0',
    borderColor: 'rgba(34, 49, 68, 0.25)',
    borderWidth: 2,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginTop: 18,
    alignItems: 'center',
  },
  waitingText: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
    textAlign: 'center',
  },
});

export default RoadblockOverlay;
