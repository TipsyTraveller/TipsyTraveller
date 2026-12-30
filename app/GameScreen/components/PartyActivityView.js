import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CHARADES, HIVE_MIND, SYNCHRONIZED_SIP, WEATHER_SIPS } from '../constants/partyActivities';
import { getActivityDeadline } from '../partyActivity';
import { getCurrentTemperature } from '../services/weather';

function Action({ label, onPress, disabled }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled}
      style={[styles.button, disabled && styles.disabled]} onPress={onPress}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

function ActivityClock({ deadline, getNow, onTimeUp }) {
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

  return <Text accessibilityLabel={`${seconds} seconden`} style={styles.clock}>{String(seconds).padStart(2, '0')}</Text>;
}

function WeatherActivity({ challenge, canComplete, send, players }) {
  const { stage, weatherLocation, celsius, weatherSips, weatherDistribution, weatherUnavailable } = challenge;
  const [requestNumber, retry] = useState(0);
  const [requestFailed, setRequestFailed] = useState(false);
  const [amounts, setAmounts] = useState({});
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

  if (weatherUnavailable) return <Text style={styles.copy}>Actuele temperatuur onbeschikbaar. Geen slokken toegewezen.</Text>;
  if (stage === 'weather') {
    return requestFailed && canComplete ? (
      <>
        <Text style={styles.copy}>De actuele temperatuur kon niet worden opgehaald.</Text>
        <View style={styles.row}>
          <Action label="Probeer opnieuw" onPress={() => retry((previous) => previous + 1)} />
          <Action label="Ga verder" onPress={() => send({ type: 'skipUnavailableWeather' })} />
        </View>
      </>
    ) : <Text style={styles.copy}>Actuele temperatuur in {weatherLocation.city} ophalen…</Text>;
  }

  const remaining = weatherSips - players.reduce((sum, { playerId }) => sum + (amounts[playerId] || 0), 0);
  return (
    <>
      <Text style={styles.copy}>{`You are currently in ${weatherLocation.city}\nThe current temperature here is ${celsius} °C.\nSo this means you have to divide ${weatherSips} sips between your teammates.`}</Text>
      <Text style={styles.credit}>Weather data by Open-Meteo</Text>
      {stage === 'distribute' && canComplete && (
        <>
          <Text style={styles.copy}>Nog te verdelen: {remaining}</Text>
          {players.map(({ playerId, name }) => (
            <View key={playerId} style={styles.row}>
              <Text style={styles.copy}>{name} · {amounts[playerId] || 0}</Text>
              <Action label={`− ${name}`} disabled={!amounts[playerId]}
                onPress={() => setAmounts((previous) => ({ ...previous, [playerId]: Math.max(0, (previous[playerId] || 0) - 1) }))} />
              <Action label={`+ ${name}`} disabled={remaining <= 0}
                onPress={() => setAmounts((previous) => ({ ...previous, [playerId]: (previous[playerId] || 0) + 1 }))} />
            </View>
          ))}
          <Action label="Bevestig verdeling" disabled={remaining !== 0}
            onPress={() => send({ type: 'distributeWeatherSips', amounts: Object.fromEntries(
              players.map(({ playerId }) => [playerId, amounts[playerId] || 0])
            ) })} />
        </>
      )}
      {stage === 'result' && (weatherDistribution || []).map(({ playerId, name, sips }) => (
        <Text key={playerId} style={styles.copy}>{name} · {sips} {sips === 1 ? 'slok' : 'slokken'}</Text>
      ))}
    </>
  );
}

export default function PartyActivityView({ challenge, canComplete, canFinalizeTimeout, isHostScreen, getNow, onAction, players }) {
  const { stage, activityKind: kind, activityRoundId, selectedPlayerName } = challenge;
  const [syncReady, setSyncReady] = useState(false);
  const charades = kind === CHARADES;
  const syncSip = kind === SYNCHRONIZED_SIP;
  const hiveMind = kind === HIVE_MIND;
  const timed = (charades || syncSip) && stage === 'playing';
  const secretlyShowingWord = charades && canComplete && !isHostScreen && (stage === 'secret' || stage === 'playing');
  const send = (action) => onAction({ ...action, roundId: activityRoundId, ...(hiveMind ? { misses: challenge.hiveMisses || 0 } : {}) });
  const judge = (success) => send({ type: 'judgeActivity', success });

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{challenge.title}</Text>
      {kind === WEATHER_SIPS ? (
        <WeatherActivity challenge={challenge} canComplete={canComplete} players={players} send={send} />
      ) : stage === 'result' ? (
        <>
          <Text style={styles.copy}>{challenge.result === 'completed' ? 'Gelukt!' : 'Niet gelukt.'}</Text>
          {Number.isFinite(challenge.pointsAwarded) && (
            <Text style={styles.copy}>{challenge.pointsAwarded > 0 ? '+' : ''}{challenge.pointsAwarded} punten</Text>
          )}
          {syncSip && <Text style={styles.copy}>
            {challenge.result === 'failed' ? 'Iedereen van het spelende team neemt nog één slok.' : 'Dat was tegelijk.'}
          </Text>}
          {hiveMind && Boolean(challenge.hiveMisses) && <Text style={styles.copy}>{challenge.hiveMisses} {challenge.hiveMisses === 1 ? 'slok' : 'slokken'} per speler voor de missers.</Text>}
        </>
      ) : (
        <>
          {hiveMind && stage === 'playing' && (
            <Text style={styles.categoryPicker} accessibilityLiveRegion="polite">
              {challenge.hiveCategoryPicker
                ? `${challenge.hiveCategoryPicker.name} kiest de categorie.`
                : 'Iemand van een ander team kiest de categorie.'}
            </Text>
          )}
          <Text style={styles.copy}>{challenge.prompt}</Text>
          {charades && stage === 'handoff' && <Text style={styles.copy}>Geef de telefoon aan {selectedPlayerName}.</Text>}
          {secretlyShowingWord && <Text style={styles.secret}>{challenge.activityWord}</Text>}
          {timed && <ActivityClock key={challenge.startedAt}
            deadline={getActivityDeadline(challenge)} getNow={getNow}
            onTimeUp={charades && canFinalizeTimeout ? () => send({ type: 'timeoutCharades' })
              : syncSip ? () => setSyncReady(true) : null} />}
          {canComplete && charades && stage === 'handoff' && <Action label="Toon het woord" onPress={() => send({ type: 'revealCharades' })} />}
          {canComplete && (stage === 'secret' || stage === 'ready') && (
            <Action label={syncSip ? 'Start 15 seconden' : 'Start 30 seconden'} onPress={() => send({ type: 'startActivity' })} />
          )}
          {hiveMind && stage === 'retry' && (
            <>
              <Text style={styles.copy}>Geen match. Iedereen van het spelende team neemt één slok.</Text>
              {canComplete && <View style={styles.row}>
                <Action label="Probeer opnieuw" onPress={() => send({ type: 'retryHive' })} />
                <Action label="Stoppen" onPress={() => send({ type: 'finishHive' })} />
              </View>}
            </>
          )}
          {canComplete && stage === 'playing' && (!syncSip || syncReady) && (
            <View style={styles.row}>
              <Action label={syncSip ? 'Tegelijk' : charades ? 'Geraden' : 'Match'} onPress={() => judge(true)} />
              <Action label={syncSip ? 'Meer dan 1 seconde verschil' : charades ? 'Niet geraden' : 'Geen match'} onPress={() => judge(false)} />
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { gap: 8, paddingVertical: 2 },
  title: { color: '#20272b', fontSize: 19, fontWeight: '700' },
  copy: { color: '#20272b', fontSize: 15 },
  categoryPicker: { color: '#22372f', fontSize: 19, fontWeight: '800' },
  credit: { color: '#58504c', fontSize: 11 },
  secret: { color: '#20272b', fontSize: 23, fontWeight: '800' },
  clock: { color: '#20272b', fontSize: 38, fontWeight: '800', fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  button: { alignSelf: 'flex-start', borderRadius: 6, backgroundColor: '#22372f', paddingHorizontal: 10, paddingVertical: 9 },
  buttonText: { color: '#fff8e6', fontSize: 14, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});
