import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../../shared/i18n/useTranslation';
import HostZoom, { useHostViewport } from './HostZoom';

// The question waits briefly once turn banners/gifts finish; the host may answer once the butler stays silent.
const QUESTION_DELAY_MS = 900;
const HOST_WAIT_MS = 20000;
const RESULT_MS = 5000;

/**
 * Drink Butler on top of the board: a reminder chip per open task, the verdict question
 * before the watching team rolls again, and a short banner with the outcome.
 * It only reports the answer; `GameScreen` and the multiplayer hook apply it.
 */
export default function ButlerOverlay({
  activeTeamId,
  canHostJudge = false,
  gamePieces = [],
  large = false,
  localPlayerId = null,
  onVerdict,
  passDevice = false,
  paused = false,
  pendingTask = null,
  result = null,
  tasks = null,
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { zoom } = useHostViewport(large, true);
  const label = (teamId) => gamePieces.find((piece) => piece.id === teamId)?.label || '';

  const [asking, setAsking] = useState(false);
  const [hostMayJudge, setHostMayJudge] = useState(false);
  const [answered, setAnswered] = useState(false);
  // State alone lets two quick taps through before the buttons re-render as disabled.
  const answeredRef = useRef(false);
  const pendingKey = pendingTask ? `${activeTeamId}:${pendingTask.butlerPlayerId}` : null;
  useEffect(() => {
    setAsking(false);
    setHostMayJudge(false);
    setAnswered(false);
    answeredRef.current = false;
    if (!pendingKey || paused) return undefined;
    const show = setTimeout(() => setAsking(true), QUESTION_DELAY_MS);
    const host = setTimeout(() => setHostMayJudge(true), QUESTION_DELAY_MS + HOST_WAIT_MS);
    return () => {
      clearTimeout(show);
      clearTimeout(host);
    };
  }, [paused, pendingKey]);

  // A verdict that was already there when the screen opened is old news.
  const resultRef = useRef(result);
  resultRef.current = result;
  const seenResultAt = useRef(result?.resolvedAt || null);
  const [banner, setBanner] = useState(null);
  const resolvedAt = result?.resolvedAt || null;
  useEffect(() => {
    if (!resolvedAt || resolvedAt === seenResultAt.current) return undefined;
    seenResultAt.current = resolvedAt;
    setBanner(resultRef.current);
    const hide = setTimeout(() => setBanner(null), RESULT_MS);
    return () => clearTimeout(hide);
  }, [resolvedAt]);

  const isButler = Boolean(pendingTask) && (passDevice || pendingTask.butlerPlayerId === localPlayerId);
  const canJudge = isButler || (canHostJudge && hostMayJudge);
  const answer = (succeeded) => {
    if (answeredRef.current) return;
    answeredRef.current = true;
    setAnswered(true);
    // A refused answer (offline, already decided) gives the buttons back.
    Promise.resolve(onVerdict?.(succeeded)).then((committed) => {
      if (committed !== false) return;
      answeredRef.current = false;
      setAnswered(false);
    });
  };

  const chips = Object.entries(tasks || {}).filter(([teamId]) => !(asking && teamId === activeTeamId));

  return (
    <HostZoom zIndex={pendingTask && asking ? 870 : banner ? 860 : 810} zoom={zoom}>
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {chips.length ? (
        <View
          pointerEvents="none"
          style={[
            styles.chips,
            { left: insets.left + 12, bottom: insets.bottom + (large ? 96 : 12) },
          ]}
        >
          {chips.map(([teamId, task]) => (
            <View key={teamId} style={styles.chip}>
              <Text style={[styles.chipText, large && styles.chipTextLarge]}>
                {task.butlerPlayerId === localPlayerId
                  ? t('challenge.butler.chipYou', { team: label(teamId) })
                  : t('challenge.butler.chip', { team: label(teamId), name: task.butlerName })}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {banner ? (
        <View accessibilityLiveRegion="polite" pointerEvents="none" style={[styles.bannerWrap, { top: insets.top + 84 }]}>
          <View style={[styles.banner, banner.succeeded ? styles.bannerYes : styles.bannerNo]}>
            <Text style={[styles.bannerText, large && styles.bannerTextLarge]}>
              {banner.succeeded
                ? t('challenge.butler.resultYes', { team: label(banner.teamId), points: banner.points })
                : t('challenge.butler.resultNo', {
                  team: label(banner.teamId),
                  amount: t('challenge.units.sips', { count: banner.sips }),
                })}
            </Text>
          </View>
        </View>
      ) : null}

      {pendingTask && asking ? (
        <View style={styles.backdrop} accessibilityViewIsModal>
          <View style={[styles.card, large && styles.cardLarge]}>
            <Text style={[styles.kicker, large && styles.kickerLarge]}>{t('challenge.butler.title')}</Text>
            <Text style={[styles.question, large && styles.questionLarge]}>
              {t('challenge.butler.question', { team: label(activeTeamId) })}
            </Text>
            {canJudge ? (
              <>
                <Text style={[styles.copy, large && styles.copyLarge]}>
                  {isButler
                    ? (passDevice
                      ? t('challenge.butler.passTo', { name: pendingTask.butlerName })
                      : t('challenge.butler.youDecide'))
                    : t('challenge.butler.hostDecides', { name: pendingTask.butlerName })}
                </Text>
                <View style={styles.actions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('challenge.butler.yesLabel')}
                    disabled={answered}
                    onPress={() => answer(true)}
                    style={({ pressed }) => [styles.button, styles.yes, (pressed || answered) && styles.pressed]}
                  >
                    <Text style={styles.buttonText}>{t('challenge.butler.yes')}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('challenge.butler.noLabel')}
                    disabled={answered}
                    onPress={() => answer(false)}
                    style={({ pressed }) => [styles.button, styles.no, (pressed || answered) && styles.pressed]}
                  >
                    <Text style={styles.buttonText}>{t('challenge.butler.no')}</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <Text style={[styles.copy, large && styles.copyLarge]}>{t('challenge.butler.waiting', { name: pendingTask.butlerName })}</Text>
            )}
          </View>
        </View>
      ) : null}
    </View>
    </HostZoom>
  );
}

const INK = '#111111';
const NAVY = '#2C3E50';

const styles = StyleSheet.create({
  chips: { position: 'absolute', zIndex: 810, gap: 6, alignItems: 'flex-start' },
  chip: {
    backgroundColor: '#FFF1CD',
    borderColor: INK,
    borderWidth: 3,
    borderBottomWidth: 5,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipText: { fontFamily: 'dogicapixelbold', fontSize: 9, color: NAVY },
  chipTextLarge: { fontSize: 14 },
  bannerWrap: { position: 'absolute', left: 0, right: 0, zIndex: 860, alignItems: 'center', paddingHorizontal: 16 },
  banner: { borderColor: INK, borderWidth: 4, borderBottomWidth: 7, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 12 },
  bannerYes: { backgroundColor: '#1BA39C' },
  bannerNo: { backgroundColor: '#B3261E' },
  bannerText: { fontFamily: 'dogicapixelbold', fontSize: 12, lineHeight: 20, color: '#FFFFFF', textAlign: 'center' },
  bannerTextLarge: { fontSize: 22, lineHeight: 34 },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 870,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(17,17,17,0.55)',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#FFF1CD',
    borderColor: INK,
    borderWidth: 4,
    borderBottomWidth: 8,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  cardLarge: { maxWidth: 760, padding: 36, gap: 20 },
  kicker: { fontFamily: 'dogicapixelbold', fontSize: 10, letterSpacing: 1, color: '#147A74' },
  kickerLarge: { fontSize: 15 },
  question: { fontFamily: 'dogicapixelbold', fontSize: 15, lineHeight: 25, color: NAVY, textAlign: 'center' },
  questionLarge: { fontSize: 26, lineHeight: 42 },
  copy: { fontFamily: 'dogicapixel', fontSize: 10, lineHeight: 18, color: NAVY, textAlign: 'center' },
  copyLarge: { fontSize: 17, lineHeight: 28 },
  actions: { flexDirection: 'row', gap: 12, alignSelf: 'stretch' },
  button: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: INK,
    borderWidth: 4,
    borderBottomWidth: 7,
    borderRadius: 10,
  },
  yes: { backgroundColor: '#1BA39C' },
  no: { backgroundColor: '#B3261E' },
  pressed: { opacity: 0.6, transform: [{ translateY: 2 }] },
  buttonText: { fontFamily: 'dogicapixelbold', fontSize: 14, color: '#FFFFFF' },
});
