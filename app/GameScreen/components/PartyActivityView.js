import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CHARADES, HIVE_MIND, SYNCHRONIZED_SIP, WEATHER_SIPS } from '../constants/partyActivities';
import { getActivityDeadline, UNKNOWN_PERFORMER_NAME } from '../partyActivity';
import { getCurrentTemperature } from '../services/weather';
import { useTranslation } from '../../shared/i18n/useTranslation';

function Action({ label, onPress, disabled }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled}
      style={[styles.button, disabled && styles.disabled]} onPress={onPress}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

function ActivityClock({ deadline, getNow, onTimeUp }) {
  const { t } = useTranslation();
  const readClock = () => Math.max(0, Math.ceil((deadline - getNow()) / 1000));
  const [seconds, setSeconds] = useState(readClock);
  const onTimeUpRef = useRef(onTimeUp);
  onTimeUpRef.current = onTimeUp;

  useEffect(() => {
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - getNow()) / 1000));
      setSeconds(remaining);
      if (remaining === 0) {
        clearInterval(interval);
        onTimeUpRef.current?.();
      }
    };
    const interval = setInterval(tick, 150);
    tick();
    return () => clearInterval(interval);
  }, [deadline, getNow]);

  return <Text accessibilityLabel={t('challenge.party.secondsLabel', { count: seconds })} style={styles.clock}>{String(seconds).padStart(2, '0')}</Text>;
}

function WeatherActivity({ challenge, canComplete, compact, missionCode, send }) {
  const { t, tc } = useTranslation();
  const { stage, weatherLocation, celsius, weatherSips, weatherUnavailable } = challenge;
  const [requestNumber, retry] = useState(0);
  const [requestFailed, setRequestFailed] = useState(false);
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(() => {
    if (!canComplete || stage !== 'weather') return undefined;
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    setRequestFailed(false);
    getCurrentTemperature(weatherLocation, controller.signal).then(async (temperature) => {
      if (active && !await sendRef.current({ type: 'publishTemperature', celsius: temperature })) {
        if (active) setRequestFailed(true);
      }
    }).catch(() => {
      if (active) setRequestFailed(true);
    }).finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [canComplete, requestNumber, stage, weatherLocation?.latitude, weatherLocation?.longitude]);

  const waiting = stage === 'weather' && !weatherUnavailable;
  const city = tc(weatherLocation?.city);
  const [tag, note] = weatherUnavailable ? [t('challenge.party.noWeatherTag'), t('challenge.party.noWeatherNote')]
    : waiting ? [t('challenge.party.loadingTag'), t('challenge.party.loadingNote', { city })]
      : weatherSips === 1 ? [t('challenge.units.sipsCaps', { count: 1 }), t('challenge.party.oneSipNote')]
        : weatherSips ? [t('challenge.units.sipsCaps', { count: weatherSips }), t('challenge.party.shareNote')]
          : [t('challenge.party.freeTag'), t('challenge.party.freeNote')];

  return (
    <>
      {/* The card hides its own header on a result, and this round ends on the temperature. */}
      {stage === 'result' && (
        <View style={styles.header}>
          <Text style={styles.mission}>{missionCode}</Text>
          <View style={styles.chip}><Text style={styles.chipText}>{t('challenge.party.liveWeather')}</Text></View>
        </View>
      )}
      <Text style={[styles.title, compact && styles.titleCompact]}>{tc(challenge.title)}</Text>
      <View style={[styles.reading, compact && styles.readingCompact]}>
        <Text style={styles.label}>{t('challenge.party.nowIn', { city })}</Text>
        <Text style={[styles.temperature, compact && styles.temperatureCompact]} accessibilityLiveRegion="polite">
          {weatherUnavailable ? '?' : waiting ? '...' : `${celsius}°C`}
        </Text>
      </View>
      {waiting && requestFailed && canComplete ? (
        <View style={styles.row}>
          <Text style={[styles.copy, styles.failure]}>{t('challenge.party.weatherFailed')}</Text>
          <Action label={t('challenge.party.tryAgain')} onPress={() => retry((previous) => previous + 1)} />
          <Action label={t('challenge.party.continue')} onPress={() => send({ type: 'skipUnavailableWeather' })} />
        </View>
      ) : (
        <View style={styles.note}>
          <View style={styles.tag}><Text style={styles.tagText}>{tag}</Text></View>
          <Text style={styles.noteText}>{note}</Text>
        </View>
      )}
      <Text style={styles.credit}>{t('challenge.party.weatherCredit')}</Text>
    </>
  );
}

export default function PartyActivityView({ challenge, canComplete, canFinalizeTimeout, isHostScreen, getNow, missionCode, onAction }) {
  const { stage, activityKind: kind, activityRoundId, selectedPlayerName } = challenge;
  const { t, tc } = useTranslation();
  const [syncReady, setSyncReady] = useState(false);
  // The same cut-off as the card around it: a phone in landscape.
  const compact = useWindowDimensions().height < 430;
  const charades = kind === CHARADES;
  const syncSip = kind === SYNCHRONIZED_SIP;
  const hiveMind = kind === HIVE_MIND;
  const timed = (charades || syncSip) && stage === 'playing';
  const secretlyShowingWord = charades && canComplete && !isHostScreen && (stage === 'secret' || stage === 'playing');
  const send = (action) => onAction({ ...action, roundId: activityRoundId, ...(hiveMind ? { misses: challenge.hiveMisses || 0 } : {}) });
  const judge = (success) => send({ type: 'judgeActivity', success });

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {kind === WEATHER_SIPS ? (
        <WeatherActivity challenge={challenge} canComplete={canComplete} compact={compact} missionCode={missionCode} send={send} />
      ) : stage === 'result' ? (
        <>
          <Text style={styles.title}>{tc(challenge.title)}</Text>
          <Text style={styles.copy}>{challenge.result === 'completed' ? t('challenge.party.success') : t('challenge.party.failure')}</Text>
          {Number.isFinite(challenge.pointsAwarded) && (
            <Text style={styles.copy}>
              {t('challenge.party.points', {
                count: Math.abs(challenge.pointsAwarded),
                points: `${challenge.pointsAwarded > 0 ? '+' : ''}${challenge.pointsAwarded}`,
              })}
            </Text>
          )}
        </>
      ) : (
        <>
          <Text style={styles.title}>{tc(challenge.title)}</Text>
          {hiveMind && stage === 'playing' && (
            <Text style={styles.categoryPicker} accessibilityLiveRegion="polite">
              {challenge.hiveCategoryPicker
                ? t('challenge.party.pickerChooses', { name: challenge.hiveCategoryPicker.name })
                : t('challenge.party.someoneChooses')}
            </Text>
          )}
          <Text style={styles.copy}>{tc(challenge.prompt)}</Text>
          {charades && stage === 'handoff' && <Text style={styles.copy}>{t('challenge.party.givePhoneTo', { name: selectedPlayerName === UNKNOWN_PERFORMER_NAME ? tc(selectedPlayerName) : selectedPlayerName })}</Text>}
          {secretlyShowingWord && <Text style={styles.secret}>{tc(challenge.activityWord)}</Text>}
          {timed && <ActivityClock key={challenge.startedAt}
            deadline={getActivityDeadline(challenge)} getNow={getNow}
            onTimeUp={charades && canFinalizeTimeout ? () => send({ type: 'timeoutCharades' })
              : syncSip ? () => setSyncReady(true) : null} />}
          {canComplete && charades && stage === 'handoff' && <Action label={t('challenge.party.showWord')} onPress={() => send({ type: 'revealCharades' })} />}
          {canComplete && (stage === 'secret' || stage === 'ready') && (
            <Action label={t('challenge.party.startSeconds', { seconds: syncSip ? 15 : 30 })} onPress={() => send({ type: 'startActivity' })} />
          )}
          {hiveMind && stage === 'retry' && (
            <>
              <Text style={styles.copy}>{t('challenge.party.hiveNoMatch')}</Text>
              {canComplete && <View style={styles.row}>
                <Action label={t('challenge.party.tryAgain')} onPress={() => send({ type: 'retryHive' })} />
                <Action label={t('challenge.party.stop')} onPress={() => send({ type: 'finishHive' })} />
              </View>}
            </>
          )}
          {canComplete && stage === 'playing' && (!syncSip || syncReady) && (
            <View style={styles.row}>
              <Action label={syncSip ? t('challenge.party.inSync') : charades ? t('challenge.party.guessed') : t('challenge.party.match')} onPress={() => judge(true)} />
              <Action label={syncSip ? t('challenge.party.outOfSync') : charades ? t('challenge.party.notGuessed') : t('challenge.party.noMatch')} onPress={() => judge(false)} />
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const INK = '#111111';
const NAVY = '#2C3E50';

// Same lettering, colours and chunky borders as an ordinary challenge card.
const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { flexGrow: 1, gap: 10, paddingVertical: 4 },
  title: { color: NAVY, fontFamily: 'dogicapixelbold', fontSize: 20, lineHeight: 27, textTransform: 'uppercase' },
  copy: { color: INK, fontFamily: 'dogicapixel', fontSize: 13, lineHeight: 21 },
  categoryPicker: { color: '#147A74', fontFamily: 'dogicapixelbold', fontSize: 14, lineHeight: 21 },
  credit: { color: '#4A5A6B', fontFamily: 'dogicapixel', fontSize: 8, textAlign: 'right' },
  secret: { color: NAVY, fontFamily: 'dogicapixelbold', fontSize: 24, lineHeight: 32 },
  clock: { color: NAVY, fontFamily: 'dogicapixelbold', fontSize: 38, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  button: {
    alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingTop: 9, paddingBottom: 6,
    backgroundColor: '#1BA39C', borderColor: INK, borderWidth: 3, borderBottomWidth: 6, borderRadius: 10,
  },
  buttonText: { color: INK, fontFamily: 'dogicapixelbold', fontSize: 11, textTransform: 'uppercase' },
  disabled: { opacity: 0.4 },
  titleCompact: { fontSize: 15, lineHeight: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mission: { color: '#4A5A6B', fontFamily: 'dogicapixelbold', fontSize: 8, textTransform: 'uppercase' },
  chip: { paddingVertical: 4, paddingHorizontal: 8, backgroundColor: '#FFD166', borderColor: INK, borderWidth: 2, borderRadius: 6 },
  chipText: { color: INK, fontFamily: 'dogicapixelbold', fontSize: 8 },
  // The temperature takes whatever height the card has left.
  reading: {
    flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: 14,
    backgroundColor: '#FAF3E0', borderColor: INK, borderWidth: 3, borderRadius: 10,
  },
  readingCompact: { minHeight: 84, gap: 8 },
  label: { color: NAVY, fontFamily: 'dogicapixelbold', fontSize: 11, textTransform: 'uppercase' },
  temperature: { color: '#147A74', fontFamily: 'dogicapixelbold', fontSize: 60, lineHeight: 64 },
  temperatureCompact: { fontSize: 40, lineHeight: 44 },
  note: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12,
    backgroundColor: '#FAF3E0', borderColor: INK, borderWidth: 3, borderRadius: 10,
  },
  tag: { paddingVertical: 6, paddingHorizontal: 10, backgroundColor: '#B3261E', borderColor: INK, borderWidth: 3, borderRadius: 6 },
  tagText: { color: '#FFFFFF', fontFamily: 'dogicapixelbold', fontSize: 11 },
  noteText: { flex: 1, color: INK, fontFamily: 'dogicapixel', fontSize: 12, lineHeight: 19 },
  failure: { flexBasis: '100%' },
});
