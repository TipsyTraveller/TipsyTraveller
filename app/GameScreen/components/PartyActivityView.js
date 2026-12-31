import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  CHARADES,
  CHRISTMAS_CHALLENGE_POINTS,
  HIVE_MIND,
  HIVE_MIND_MAX_SCORED_ATTEMPTS,
  PARTY_ACTIVITIES,
  SYNCHRONIZED_SIP,
  WEATHER_SIPS,
} from '../constants/partyActivities';
import { fitText, LINE_HEIGHT } from '../fitText';
import { getTeamPlayers } from '../drinkLedger';
import {
  getActivityDeadline,
  getHiveCategoryPicker,
  getSipJuryTeamIds,
  getSipSyncTarget,
  hasConfirmedSipSplit,
  SIP_HOST_OVERRIDE_DELAY_MS,
  UNKNOWN_PERFORMER_NAME,
} from '../partyActivity';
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

function CharadesActivity({ canAct, canComplete, challenge, compact, isHostScreen, remainingSeconds, send }) {
  const { t, tc } = useTranslation();
  const [pending, setPending] = useState(false);
  const [wordBoxWidth, setWordBoxWidth] = useState(220);
  const { stage } = challenge;
  // A real name is shown as typed; the stand-in for a missing performer is translated.
  const selectedPlayerName = !challenge.selectedPlayerName || challenge.selectedPlayerName === UNKNOWN_PERFORMER_NAME
    ? tc(UNKNOWN_PERFORMER_NAME)
    : challenge.selectedPlayerName;
  const durationSeconds = Number(challenge.durationSeconds) || 30;
  const activePerformer = canComplete && !isHostScreen;
  const formattedSeconds = `00:${String(Math.max(0, remainingSeconds)).padStart(2, '0')}`;
  const fittedWord = fitText(String(tc(challenge.activityWord) || '').toUpperCase(), {
    max: compact ? 18 : 24,
    width: Math.max(120, wordBoxWidth - 24),
    height: compact ? 32 : 44,
  });

  useEffect(() => {
    setPending(false);
  }, [challenge.activityRoundId, stage]);

  const submit = async (action) => {
    if (pending || !canAct) return;
    setPending(true);
    try {
      await send(action);
    } finally {
      setPending(false);
    }
  };

  if (stage === 'result') {
    const guessed = challenge.result === 'completed';
    const points = Number(challenge.pointsAwarded) || 0;
    return (
      <View style={styles.charadesCentered}>
        <Text style={styles.charadesEyebrow}>{guessed ? t('challenge.party.charadesGuessed') : t('challenge.party.charadesTimeUp')}</Text>
        <Text style={[styles.charadesTitle, compact && styles.charadesTitleCompact]}>
          {t('challenge.party.pointsCaps', guessed ? { count: points, points: `+${points}` } : { count: 0, points: '0' })}
        </Text>
        {challenge.activityWord ? (
          <View
            onLayout={(event) => setWordBoxWidth(event.nativeEvent.layout.width)}
            style={[styles.charadesWordBox, compact && styles.charadesWordBoxCompact]}
          >
            <Text style={styles.charadesWordLabel}>{t('challenge.party.wordWas')}</Text>
            <Text style={[styles.charadesWordText, { fontSize: fittedWord.fontSize, lineHeight: fittedWord.fontSize * LINE_HEIGHT }]}>
              {fittedWord.text}
            </Text>
          </View>
        ) : null}
      </View>
    );
  }

  if (!activePerformer) {
    if (stage === 'playing') {
      return (
        <View style={styles.charadesCentered}>
          <Text style={styles.charadesEyebrow}>{t('challenge.word.guessTheWord')}</Text>
          <Text style={[styles.charadesTitle, compact && styles.charadesTitleCompact]}>
            {t('challenge.party.isActing', { name: selectedPlayerName.toUpperCase() })}
          </Text>
          <View style={[styles.charadesClockRow, compact && styles.charadesClockRowCompact]}>
            <Text
              accessibilityLabel={t('challenge.party.secondsLabel', { count: remainingSeconds })}
              style={[
                styles.charadesCountdown,
                compact && styles.charadesCountdownCompact,
                isHostScreen && styles.charadesCountdownHost,
              ]}
            >
              {formattedSeconds}
            </Text>
            <View style={styles.charadesPointsChip}>
              <Text style={styles.charadesPointsChipText}>
                {t('challenge.party.ptsChip', { count: Math.ceil(remainingSeconds / 2) })}
              </Text>
            </View>
          </View>
          <Text style={[styles.charadesCopy, compact && styles.charadesCopyCompact]}>
            {t('challenge.word.guessBeforeTime')}
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.charadesCentered}>
        <Text style={styles.charadesEyebrow}>{t('challenge.party.secretWord')}</Text>
        <Text style={[styles.charadesTitle, compact && styles.charadesTitleCompact]}>
          {tc(challenge.title || 'Beeld het woord uit').toUpperCase()}
        </Text>
        <Text style={[styles.charadesCopy, compact && styles.charadesCopyCompact]}>
          {t('challenge.party.charadesWatchCopy', { name: selectedPlayerName, seconds: durationSeconds })}
        </Text>
        <View style={styles.charadesStatusChip}>
          <Text style={styles.charadesStatusText}>{t('challenge.word.waitingForName', { name: selectedPlayerName.toUpperCase() })}</Text>
        </View>
      </View>
    );
  }

  if (stage === 'handoff') {
    return (
      <View style={styles.charadesCentered}>
        <View style={[styles.charadesHandoff, compact && styles.charadesHandoffCompact]}>
          <Text style={styles.charadesHandoffLabel}>{t('challenge.party.givePhoneToCaps')}</Text>
          <Text style={[styles.charadesHandoffName, compact && styles.charadesHandoffNameCompact]}>
            {selectedPlayerName.toUpperCase()}
          </Text>
        </View>
        <Text style={[styles.charadesTitle, compact && styles.charadesTitleCompact]}>
          {tc(challenge.title || 'Beeld het woord uit').toUpperCase()}
        </Text>
        <Text style={[styles.charadesCopy, compact && styles.charadesCopyCompact]}>
          {t('challenge.party.charadesHandoffCopy', { seconds: durationSeconds })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('challenge.party.readyLabel', { name: selectedPlayerName })}
          disabled={!canAct || pending}
          onPress={() => submit({ type: 'revealCharades' })}
          style={({ pressed }) => [
            styles.charadesPrimaryButton,
            compact && styles.charadesPrimaryButtonCompact,
            (!canAct || pending) && styles.disabled,
            pressed && canAct && !pending && styles.charadesPressed,
          ]}
        >
          <Text style={styles.charadesPrimaryButtonText}>{t('challenge.party.ready')}</Text>
        </Pressable>
      </View>
    );
  }

  if (stage === 'secret') {
    return (
      <View style={styles.charadesCentered}>
        <Text style={styles.charadesEyebrow}>{t('challenge.party.secretWord')}</Text>
        <View
          onLayout={(event) => setWordBoxWidth(event.nativeEvent.layout.width)}
          style={[styles.charadesWordBox, compact && styles.charadesWordBoxCompact]}
        >
          <Text
            allowFontScaling={false}
            numberOfLines={fittedWord.lines}
            style={[styles.charadesWordText, { fontSize: fittedWord.fontSize, lineHeight: fittedWord.fontSize * LINE_HEIGHT }]}
          >
            {fittedWord.text}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('challenge.party.startTimerLabel', { seconds: durationSeconds })}
          disabled={!canAct || pending}
          onPress={() => submit({ type: 'startActivity' })}
          style={({ pressed }) => [
            styles.charadesPrimaryButton,
            compact && styles.charadesPrimaryButtonCompact,
            (!canAct || pending) && styles.disabled,
            pressed && canAct && !pending && styles.charadesPressed,
          ]}
        >
          <Text style={styles.charadesPrimaryButtonText}>{t('challenge.party.startSec', { seconds: durationSeconds })}</Text>
        </Pressable>
      </View>
    );
  }

  const timeUp = remainingSeconds <= 0;
  return (
    <View style={styles.charadesCentered}>
      <Text style={styles.charadesEyebrow}>{t('challenge.party.actItOut')}</Text>
      <View
        onLayout={(event) => setWordBoxWidth(event.nativeEvent.layout.width)}
        style={[styles.charadesWordBox, compact && styles.charadesWordBoxCompact]}
      >
        <Text
          allowFontScaling={false}
          numberOfLines={fittedWord.lines}
          style={[styles.charadesWordText, { fontSize: fittedWord.fontSize, lineHeight: fittedWord.fontSize * LINE_HEIGHT }]}
        >
          {fittedWord.text}
        </Text>
      </View>
      <Text style={styles.charadesRules}>{t('challenge.party.noTalking')}</Text>
      <View style={[styles.charadesClockRow, compact && styles.charadesClockRowCompact]}>
        <Text
          accessibilityLabel={t('challenge.party.secondsLabel', { count: remainingSeconds })}
          style={[styles.charadesCountdown, compact && styles.charadesCountdownCompact]}
        >
          {formattedSeconds}
        </Text>
        <View style={styles.charadesPointsChip}>
          <Text style={styles.charadesPointsChipText}>
            {t('challenge.party.ptsChip', { count: Math.ceil(remainingSeconds / 2) })}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('challenge.party.wordGuessedLabel')}
        disabled={!canAct || pending || timeUp}
        onPress={() => submit({ type: 'judgeActivity', success: true })}
        style={({ pressed }) => [
          styles.charadesPrimaryButton,
          compact && styles.charadesPrimaryButtonCompact,
          (!canAct || pending || timeUp) && styles.disabled,
          pressed && canAct && !pending && !timeUp && styles.charadesPressed,
        ]}
      >
        <Text style={styles.charadesPrimaryButtonText}>{t('challenge.party.wordGuessed')}</Text>
      </Pressable>
    </View>
  );
}

function HiveMindActivity({
  activeTeamId,
  canAct,
  canComplete,
  challenge,
  compact,
  gamePieces = [],
  isHostScreen,
  send,
  teamMembers,
}) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [bannerWidth, setBannerWidth] = useState(240);
  const { stage } = challenge;
  const misses = Number(challenge.hiveMisses) || 0;
  const attempt = misses + 1;
  const withinPointLimit = misses < HIVE_MIND_MAX_SCORED_ATTEMPTS;
  const remainingScored = Math.max(0, HIVE_MIND_MAX_SCORED_ATTEMPTS - misses);
  const pointsWorth = Number(challenge.activitySuccessPoints) || CHRISTMAS_CHALLENGE_POINTS;
  const activeController = canComplete && !isHostScreen;

  const picker = challenge.hiveCategoryPicker || getHiveCategoryPicker({
    teamMembers,
    teamIds: gamePieces.map((piece) => piece.id),
    teamId: activeTeamId,
    offset: misses,
  });
  const pickerTeamLabel = picker?.teamId
    ? (gamePieces.find((piece) => piece.id === picker.teamId)?.label || null)
    : null;
  const pickerName = (picker?.name || t('challenge.party.someoneElse')).toUpperCase();
  const fittedPickerName = fitText(pickerName, {
    max: isHostScreen ? 28 : compact ? 15 : 20,
    width: Math.max(120, bannerWidth - 24),
    height: isHostScreen ? 44 : compact ? 26 : 34,
  });

  useEffect(() => {
    setPending(false);
  }, [challenge.activityRoundId, misses, stage]);

  const submit = async (action) => {
    if (pending || !canAct) return;
    setPending(true);
    try {
      await send(action);
    } finally {
      setPending(false);
    }
  };

  if (stage === 'result') {
    const succeeded = challenge.result === 'completed';
    const points = Number(challenge.pointsAwarded) || 0;
    return (
      <View style={styles.hiveCentered}>
        <Text style={styles.charadesEyebrow}>{succeeded ? t('challenge.party.hiveTitle') : t('challenge.party.hiveNoPoints')}</Text>
        <Text style={[styles.charadesTitle, compact && styles.charadesTitleCompact]}>
          {t('challenge.party.pointsCaps', succeeded ? { count: points, points: `+${points}` } : { count: 0, points: '0' })}
        </Text>
        <Text style={[styles.hiveCopy, compact && styles.hiveCopyCompact]}>
          {`${t('challenge.party.hiveMatchAtSentence', { attempt })}${misses ? ` ${t('challenge.party.hiveSipsDrunk', { count: misses })}` : ''}`}
        </Text>
      </View>
    );
  }

  if (stage === 'retry') {
    return (
      <View style={[styles.hiveContainer, compact && styles.hiveContainerCompact]}>
        <View style={styles.hiveChipRow}>
          <View style={[styles.hiveChip, styles.hiveChipDanger]}>
            <Text style={styles.hiveChipLightText}>{t('challenge.party.hiveAttemptFailed', { attempt: misses })}</Text>
          </View>
          <View style={[styles.hiveChip, styles.hiveChipGold]}>
            <Text style={styles.hiveChipDarkText}>{t('challenge.units.sipsCaps', { count: misses })}</Text>
          </View>
        </View>

        <View style={[styles.hiveDrinkBox, compact && styles.hiveDrinkBoxCompact]}>
          <Text style={styles.hiveDrinkEyebrow}>{t('challenge.party.hiveDrinkFirst')}</Text>
          <Text style={[styles.hiveDrinkTitle, compact && styles.hiveDrinkTitleCompact]}>
            {t('challenge.party.hiveTeamSip')}
          </Text>
          <Text style={[styles.hiveDrinkSub, compact && styles.hiveDrinkSubCompact]}>
            {withinPointLimit
              ? t('challenge.party.hiveAttemptsLeft', { count: remainingScored, points: pointsWorth })
              : t('challenge.party.hiveOverLimit', { max: HIVE_MIND_MAX_SCORED_ATTEMPTS })}
          </Text>
        </View>

        <Text style={[styles.hiveCopy, compact && styles.hiveCopyCompact]}>
          {t('challenge.party.hiveAfterDrink')}
        </Text>

        {activeController ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('challenge.party.hiveDrunkLabel')}
            disabled={!canAct || pending}
            onPress={() => submit({ type: 'retryHive' })}
            style={({ pressed }) => [
              styles.hiveFullButton,
              compact && styles.hiveButtonCompact,
              (!canAct || pending) && styles.disabled,
              pressed && canAct && !pending && styles.charadesPressed,
            ]}
          >
            <Text style={[styles.hiveButtonDarkText, compact && styles.hiveButtonTextCompact]}>
              {t('challenge.party.hiveDrunk')}
            </Text>
          </Pressable>
        ) : (
          <View style={[styles.hiveStatusChip, compact && styles.hiveStatusChipCompact]}>
            <Text style={styles.charadesStatusText}>{t('challenge.party.hiveDrinkThenNew')}</Text>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.hiveContainer, compact && styles.hiveContainerCompact]}>
      <View style={styles.hiveChipRow}>
        <View style={[styles.hiveChip, withinPointLimit ? styles.hiveChipNavy : styles.hiveChipDanger]}>
          <Text style={withinPointLimit ? styles.hiveChipGoldText : styles.hiveChipLightText}>
            {withinPointLimit
              ? t('challenge.party.hiveAttemptScored', { attempt, max: HIVE_MIND_MAX_SCORED_ATTEMPTS, points: pointsWorth })
              : t('challenge.party.hiveAttemptUnscored', { attempt })}
          </Text>
        </View>
        {misses > 0 ? (
          <View style={[styles.hiveChip, styles.hiveChipGold]}>
            <Text style={styles.hiveChipDarkText}>{t('challenge.units.sipsCaps', { count: misses })}</Text>
          </View>
        ) : null}
      </View>

      <View
        onLayout={(event) => setBannerWidth(event.nativeEvent.layout.width)}
        style={[styles.hivePickerBox, compact && styles.hivePickerBoxCompact]}
      >
        <Text style={styles.hivePickerEyebrow}>
          {pickerTeamLabel ? t('challenge.party.hiveCategoryByTeam', { team: pickerTeamLabel.toUpperCase() }) : t('challenge.party.hiveCategoryBy')}
        </Text>
        <Text
          allowFontScaling={false}
          accessibilityLiveRegion="polite"
          numberOfLines={fittedPickerName.lines}
          style={[
            styles.hivePickerName,
            { fontSize: fittedPickerName.fontSize, lineHeight: fittedPickerName.fontSize * LINE_HEIGHT },
          ]}
        >
          {fittedPickerName.text}
        </Text>
        <Text style={[styles.hivePickerHint, compact && styles.hivePickerHintCompact]}>
          {t('challenge.party.hivePickerHint')}
        </Text>
      </View>

      <Text style={[styles.hiveCopy, compact && styles.hiveCopyCompact]}>
        {t('challenge.party.hiveRules')}
      </Text>

      {activeController ? (
        <View style={styles.hiveActionRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('challenge.party.hiveNoMatchLabel')}
            disabled={!canAct || pending}
            onPress={() => submit({ type: 'judgeActivity', success: false })}
            style={({ pressed }) => [
              styles.hiveActionButton,
              styles.hiveFailButton,
              compact && styles.hiveButtonCompact,
              (!canAct || pending) && styles.disabled,
              pressed && canAct && !pending && styles.charadesPressed,
            ]}
          >
            <Text style={[styles.hiveButtonLightText, compact && styles.hiveButtonTextCompact]}>
              {t('challenge.party.hiveNoMatchCaps')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('challenge.party.hiveMatchLabel')}
            disabled={!canAct || pending}
            onPress={() => submit({ type: 'judgeActivity', success: true })}
            style={({ pressed }) => [
              styles.hiveActionButton,
              styles.hiveSuccessButton,
              compact && styles.hiveButtonCompact,
              (!canAct || pending) && styles.disabled,
              pressed && canAct && !pending && styles.charadesPressed,
            ]}
          >
            <Text style={[styles.hiveButtonDarkText, compact && styles.hiveButtonTextCompact]}>
              {t('challenge.party.hiveMatchCaps')}
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.hiveStatusChip, compact && styles.hiveStatusChipCompact]}>
          <Text style={styles.charadesStatusText}>
            {withinPointLimit
              ? t('challenge.party.hiveWatchScored')
              : t('challenge.party.hiveWatchUnscored')}
          </Text>
        </View>
      )}
    </View>
  );
}

function SynchronizedSipActivity({
  activeTeamId, betCount = null, canAct, canComplete, canVote, challenge, compact, gamePieces,
  getNow = Date.now, isHost = false, isHostScreen, localTeamId, multiplayerEnabled, remainingSeconds,
  send, teamMembers,
}) {
  const { t, tc } = useTranslation();
  const [pending, setPending] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  const [hostCanOverride, setHostCanOverride] = useState(false);
  const { stage, sipVotes = {}, sipConfirmedVotes = {} } = challenge;
  const duration = Number(challenge.durationSeconds) || PARTY_ACTIVITIES[SYNCHRONIZED_SIP].durationSeconds;
  const points = challenge.activitySuccessPoints || CHRISTMAS_CHALLENGE_POINTS;
  const syncTarget = getSipSyncTarget(getTeamPlayers(teamMembers, activeTeamId).length);
  const targetSummary = syncTarget.required < syncTarget.total
    ? t('challenge.party.sipTargetPartial', syncTarget)
    : t('challenge.party.sipTargetAll', syncTarget);
  const waitingToStart = stage === 'ready';
  const judging = stage === 'playing' && remainingSeconds === 0;
  const isPlayingTeam = !isHostScreen && localTeamId === activeTeamId;
  const showClock = isHostScreen || (!isPlayingTeam && !waitingToStart);
  const seconds = waitingToStart ? duration : Math.min(duration, remainingSeconds);
  const juryTeamIds = getSipJuryTeamIds(challenge, gamePieces.map(({ id }) => id), activeTeamId);
  const getTeamLabel = (teamId) => gamePieces.find(({ id }) => id === teamId)?.label || teamId;
  const isJury = !isHostScreen && juryTeamIds.includes(localTeamId);
  const hasVoted = (teamId) => typeof sipVotes[teamId] === 'boolean';
  const juryIsSplit = judging && hasConfirmedSipSplit(challenge, juryTeamIds);
  const voterTeamId = multiplayerEnabled ? localTeamId : juryTeamIds.find((teamId) => (
    juryIsSplit ? !challenge.sipSplitAccepted?.[teamId] : !sipConfirmedVotes[teamId]
  ));
  const canSubmitVote = judging && voterTeamId
    && (multiplayerEnabled ? isJury && canVote : canAct);
  const showVotes = judging && isPlayingTeam;
  const ownVote = sipVotes[voterTeamId];
  const ownVoteWord = t(ownVote ? 'challenge.party.yes' : 'challenge.party.no').toLowerCase();
  const ownVoteConfirmed = sipConfirmedVotes[voterTeamId] === true;
  const acceptedSplit = challenge.sipSplitAccepted?.[voterTeamId] === true;
  const canConfirmDecision = juryIsSplit ? !acceptedSplit : hasVoted(voterTeamId) && !ownVoteConfirmed;
  const confirmedCount = juryTeamIds.filter((teamId) => sipConfirmedVotes[teamId]).length;

  useEffect(() => {
    setHostCanOverride(false);
    if (!judging || !isHost || !multiplayerEnabled) return undefined;
    const deadline = getActivityDeadline(challenge);
    if (!Number.isFinite(deadline)) return undefined;
    const remaining = (deadline + SIP_HOST_OVERRIDE_DELAY_MS) - getNow();
    if (remaining <= 0) {
      setHostCanOverride(true);
      return undefined;
    }
    const timer = setTimeout(() => setHostCanOverride(true), remaining + 80);
    return () => clearTimeout(timer);
  }, [challenge.durationSeconds, challenge.startedAt, getNow, isHost, judging, multiplayerEnabled]);

  const missingHostOverrideTeams = hostCanOverride
    ? juryTeamIds.filter((teamId) => (
      teamId !== localTeamId && (juryIsSplit ? !challenge.sipSplitAccepted?.[teamId] : !sipConfirmedVotes[teamId])
    ))
    : [];

  const submit = async (action) => {
    if (pending) return;
    setPending(true);
    setActionFailed(false);
    try {
      setActionFailed(!await send(action));
    } finally {
      setPending(false);
    }
  };

  let instruction;
  if (waitingToStart) {
    instruction = t('challenge.party.sipInstructionStart', { seconds: duration });
  } else if (juryIsSplit) {
    instruction = isJury || !multiplayerEnabled
      ? t('challenge.party.sipSplitJury')
      : t('challenge.party.sipSplitWatch');
  } else if (judging) {
    instruction = syncTarget.required < syncTarget.total
      ? t('challenge.party.sipJudgeQuestion', syncTarget)
      : t('challenge.party.sipJudgeQuestionAll', syncTarget);
  } else {
    instruction = isPlayingTeam
      ? t('challenge.party.sipPlaying', { seconds: duration })
      : t('challenge.party.sipWatching', { target: targetSummary });
  }

  return (
    <View style={[styles.sipContainer, compact && styles.sipContainerCompact]}>
      <View>
        <Text style={styles.charadesEyebrow}>{waitingToStart ? t('challenge.party.sipHowTo') : judging ? t('challenge.party.sipJuryVote') : t('challenge.party.sipInProgress')}</Text>
        <Text style={[styles.charadesTitle, compact && styles.charadesTitleCompact]}>
          {juryIsSplit ? t('challenge.party.sipJurySplit') : judging ? t('challenge.party.sipDidItWork') : tc(challenge.title)}
        </Text>
      </View>
      <View style={[styles.sipPanel, compact && styles.sipPanelCompact]}>
        {showClock && (!judging || isHostScreen) && (
          <Text
            accessibilityLabel={t('challenge.party.secondsLabel', { count: seconds })}
            style={[styles.sipClock, compact && styles.sipClockCompact, isHostScreen && !compact && styles.sipClockHost]}
          >
            {`00:${String(seconds).padStart(2, '0')}`}
          </Text>
        )}
        <Text style={[styles.sipInstructions, compact && styles.sipInstructionsCompact]}>{instruction}</Text>
        {waitingToStart && (
          <Text style={[styles.sipRules, compact && styles.sipInstructionsCompact]}>
            {t('challenge.party.sipRules', { points, target: targetSummary })}
          </Text>
        )}
      </View>
      {waitingToStart && betCount !== null && juryTeamIds.length > 0 && (
        <View accessibilityLiveRegion="polite" style={styles.hiveChipRow}>
          <View style={[styles.hiveChip, betCount >= juryTeamIds.length ? styles.hiveChipGold : styles.hiveChipNavy]}>
            <Text style={betCount >= juryTeamIds.length ? styles.hiveChipDarkText : styles.hiveChipLightText}>
              {t(betCount >= juryTeamIds.length ? 'challenge.party.sipBetsReady' : 'challenge.party.sipBetsOpen', {
                count: betCount,
                total: juryTeamIds.length,
              })}
            </Text>
          </View>
        </View>
      )}
      {showVotes && (
        <View accessibilityLiveRegion="polite" style={styles.hiveChipRow}>
          {juryTeamIds.map((teamId) => (
            <View key={teamId} style={[styles.hiveChip, styles.hiveChipNavy]}>
              <Text style={styles.hiveChipLightText}>
                {`${getTeamLabel(teamId)} · ${hasVoted(teamId) ? t(sipVotes[teamId] ? 'challenge.party.yes' : 'challenge.party.no') : t('challenge.party.sipWaitingVote')}${sipConfirmedVotes[teamId] ? ' ✓' : ''}`}
              </Text>
            </View>
          ))}
        </View>
      )}
      {waitingToStart && canComplete && (
        <Pressable
          accessibilityRole="button"
          disabled={!canAct || pending}
          onPress={() => submit({ type: 'startActivity' })}
          style={[styles.hiveFullButton, compact && styles.hiveButtonCompact, (!canAct || pending) && styles.disabled]}
        >
          <Text style={[styles.hiveButtonDarkText, compact && styles.hiveButtonTextCompact]}>{t('challenge.party.startSeconds', { seconds: duration })}</Text>
        </Pressable>
      )}
      {canSubmitVote ? (
        <>
          {!multiplayerEnabled && <Text style={styles.charadesStatusText}>{t('challenge.party.sipVoteFor', { team: getTeamLabel(voterTeamId) })}</Text>}
          <View style={styles.hiveActionRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: ownVote === false }}
              disabled={pending || ownVote === false}
              onPress={() => submit({ type: 'voteSynchronizedSip', success: false, voterTeamId })}
              style={[styles.hiveActionButton, compact && styles.hiveButtonCompact, styles.hiveFailButton, pending && styles.disabled]}
            >
              <Text style={[styles.hiveButtonLightText, compact && styles.hiveButtonTextCompact]}>{t('challenge.party.sipVoteNo')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: ownVote === true }}
              disabled={pending || ownVote === true}
              onPress={() => submit({ type: 'voteSynchronizedSip', success: true, voterTeamId })}
              style={[styles.hiveActionButton, compact && styles.hiveButtonCompact, styles.hiveSuccessButton, pending && styles.disabled]}
            >
              <Text style={[styles.hiveButtonDarkText, compact && styles.hiveButtonTextCompact]}>{t('challenge.party.sipVoteYes')}</Text>
            </Pressable>
          </View>
          <View style={styles.sipConfirmation}>
            <Text accessibilityLiveRegion="polite" style={styles.charadesStatusText}>
              {juryIsSplit
                ? acceptedSplit ? t('challenge.party.sipWaitOther') : t('challenge.party.sipYourVote', { vote: ownVoteWord })
                : ownVoteConfirmed
                  ? t('challenge.party.sipConfirmed')
                  : hasVoted(voterTeamId)
                    ? t('challenge.party.sipYourVoteConfirm', { vote: ownVoteWord })
                    : t('challenge.party.sipChoose')}
            </Text>
            {canConfirmDecision && (
              <Pressable
                accessibilityRole="button"
                disabled={pending}
                onPress={() => submit({
                  type: juryIsSplit ? 'acceptSynchronizedSipSplit' : 'confirmSynchronizedSipVote',
                  success: ownVote,
                  voterTeamId,
                })}
                style={[styles.hiveFullButton, compact && styles.hiveButtonCompact, pending && styles.disabled]}
              >
                <Text style={[styles.hiveButtonDarkText, compact && styles.hiveButtonTextCompact]}>
                  {juryIsSplit ? t('challenge.party.sipRecordSplit') : t('challenge.party.sipConfirm')}
                </Text>
              </Pressable>
            )}
          </View>
        </>
      ) : judging && !showVotes && !juryIsSplit ? (
        <Text accessibilityLiveRegion="polite" style={styles.charadesStatusText}>
          {t('challenge.party.sipConfirmedCount', { confirmed: confirmedCount, total: juryTeamIds.length })}
        </Text>
      ) : null}
      {missingHostOverrideTeams.length > 0 && !isHostScreen ? (
        <View style={styles.sipHostOverrideBox}>
          {missingHostOverrideTeams.map((targetTeamId) => (
            <View key={`override-${targetTeamId}`} style={styles.sipHostOverrideRow}>
              <Text style={styles.sipHostOverrideLabel}>
                {t('challenge.party.sipHostOverride', { team: getTeamLabel(targetTeamId) })}
              </Text>
              {juryIsSplit ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={pending}
                  onPress={() => submit({ type: 'hostOverrideSynchronizedSip', targetTeamId })}
                  style={[styles.sipHostOverrideBtn, styles.hiveSuccessButton, pending && styles.disabled]}
                >
                  <Text style={styles.hiveButtonDarkText}>{t('challenge.party.sipRecordSplit')}</Text>
                </Pressable>
              ) : (
                <View style={styles.sipHostOverrideButtons}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={pending}
                    onPress={() => submit({ type: 'hostOverrideSynchronizedSip', targetTeamId, success: false })}
                    style={[styles.sipHostOverrideBtn, styles.hiveFailButton, pending && styles.disabled]}
                  >
                    <Text style={styles.hiveButtonLightText}>{t('challenge.party.no')}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={pending}
                    onPress={() => submit({ type: 'hostOverrideSynchronizedSip', targetTeamId, success: true })}
                    style={[styles.sipHostOverrideBtn, styles.hiveSuccessButton, pending && styles.disabled]}
                  >
                    <Text style={styles.hiveButtonDarkText}>{t('challenge.party.yes')}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ))}
        </View>
      ) : null}
      {actionFailed && (
        <Text accessibilityLiveRegion="polite" style={styles.charadesEyebrow}>{t('challenge.party.saveFailed')}</Text>
      )}
    </View>
  );
}

export default function PartyActivityView({
  activeTeamId,
  betCount = null,
  challenge,
  canComplete,
  canVote,
  getNow = Date.now,
  isHost = false,
  ready = true,
  compact = false,
  gamePieces = [],
  isHostScreen,
  localTeamId,
  missionCode,
  multiplayerEnabled,
  onAction,
  remainingSeconds,
  teamMembers,
}) {
  const { tc } = useTranslation();
  const { activityKind: kind, activityRoundId } = challenge;
  const canAct = canComplete && ready;
  const send = (action) => onAction({
    ...action,
    roundId: activityRoundId,
    ...(kind === HIVE_MIND ? { misses: challenge.hiveMisses || 0 } : {}),
  });

  if (kind === CHARADES) {
    const resolvedRemaining = Number.isFinite(remainingSeconds)
      ? remainingSeconds
      : Number(challenge.durationSeconds) || 30;
    return (
      <CharadesActivity
        canAct={canAct}
        canComplete={canComplete}
        challenge={challenge}
        compact={compact}
        isHostScreen={isHostScreen}
        remainingSeconds={resolvedRemaining}
        send={send}
      />
    );
  }

  if (kind === SYNCHRONIZED_SIP) {
    return (
      <SynchronizedSipActivity
        activeTeamId={activeTeamId}
        betCount={betCount}
        canAct={canAct}
        canComplete={canComplete}
        canVote={canVote && ready}
        challenge={challenge}
        compact={compact}
        gamePieces={gamePieces}
        getNow={getNow}
        isHost={isHost}
        isHostScreen={isHostScreen}
        localTeamId={localTeamId}
        multiplayerEnabled={multiplayerEnabled}
        remainingSeconds={remainingSeconds}
        send={send}
        teamMembers={teamMembers}
      />
    );
  }

  if (kind === HIVE_MIND) {
    return (
      <HiveMindActivity
        activeTeamId={activeTeamId}
        canAct={canAct}
        canComplete={canComplete}
        challenge={challenge}
        compact={compact}
        gamePieces={gamePieces}
        isHostScreen={isHostScreen}
        send={send}
        teamMembers={teamMembers}
      />
    );
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {kind === WEATHER_SIPS
        ? <WeatherActivity challenge={challenge} canComplete={canAct} compact={compact} missionCode={missionCode} send={send} />
        : <Text style={styles.title}>{tc(challenge.title)}</Text>}
    </ScrollView>
  );
}

const INK = '#111111';
const NAVY = '#2C3E50';

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { gap: 8, paddingVertical: 2 },
  title: { color: '#20272b', fontSize: 19, fontWeight: '700' },
  copy: { color: '#20272b', fontSize: 15 },
  credit: { color: '#58504c', fontSize: 11 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  button: { alignSelf: 'flex-start', borderRadius: 6, backgroundColor: '#22372f', paddingHorizontal: 10, paddingVertical: 9 },
  buttonText: { color: '#fff8e6', fontSize: 14, fontWeight: '600' },
  disabled: { opacity: 0.45 },
  charadesCentered: { flex: 1, justifyContent: 'center' },
  charadesEyebrow: {
    color: '#E8412F',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    lineHeight: 12,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  charadesHandoff: {
    alignSelf: 'stretch',
    alignItems: 'center',
    backgroundColor: '#2C3E50',
    borderWidth: 3,
    borderColor: '#111111',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  charadesHandoffCompact: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 8,
    borderWidth: 2,
    paddingVertical: 5,
    marginBottom: 4,
  },
  charadesHandoffLabel: {
    color: '#E7B44C',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textTransform: 'uppercase',
  },
  charadesHandoffName: {
    color: '#FFF1CD',
    fontFamily: 'dogicapixelbold',
    fontSize: 14,
    marginTop: 3,
    textTransform: 'uppercase',
  },
  charadesHandoffNameCompact: {
    fontSize: 11,
    marginTop: 0,
  },
  charadesTitle: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 18,
    lineHeight: 25,
    marginTop: 6,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  charadesTitleCompact: {
    fontSize: 14,
    lineHeight: 19,
    marginTop: 3,
  },
  charadesCopy: {
    color: '#111111',
    fontFamily: 'dogicapixel',
    fontSize: 10,
    lineHeight: 16,
    marginTop: 8,
    textAlign: 'center',
  },
  charadesCopyCompact: {
    fontSize: 8,
    lineHeight: 13,
    marginTop: 5,
  },
  charadesWordBox: {
    marginTop: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 3,
    borderColor: '#111111',
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  charadesWordBoxCompact: {
    marginTop: 6,
    paddingVertical: 8,
  },
  charadesWordLabel: {
    color: '#4A5A6B',
    fontFamily: 'dogicapixelbold',
    fontSize: 7,
    marginBottom: 4,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  charadesWordText: {
    color: '#D71920',
    fontFamily: 'dogicapixelbold',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  charadesRules: {
    marginTop: 6,
    color: '#2C3E50',
    fontFamily: 'dogicapixel',
    fontSize: 8,
    lineHeight: 12,
    textAlign: 'center',
  },
  charadesClockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 8,
  },
  charadesClockRowCompact: {
    marginTop: 5,
  },
  charadesCountdown: {
    color: '#D71920',
    fontFamily: 'dogicapixelbold',
    fontSize: 28,
    lineHeight: 34,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  charadesCountdownCompact: {
    fontSize: 22,
    lineHeight: 28,
  },
  charadesCountdownHost: {
    fontSize: 52,
    lineHeight: 62,
  },
  charadesPointsChip: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#2C3E50',
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#111111',
  },
  charadesPointsChipText: {
    color: '#E7B44C',
    fontFamily: 'dogicapixelbold',
    fontSize: 9,
    textTransform: 'uppercase',
  },
  charadesStatusChip: {
    alignSelf: 'center',
    marginTop: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#FAF3E0',
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#111111',
  },
  charadesStatusText: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  charadesPrimaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 42,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#1BA39C',
    borderColor: '#111111',
    borderRadius: 9,
    borderWidth: 3,
    borderBottomWidth: 6,
  },
  charadesPrimaryButtonCompact: {
    minHeight: 36,
    marginTop: 8,
    paddingVertical: 7,
  },
  charadesPrimaryButtonText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  charadesPressed: {
    opacity: 0.86,
    transform: [{ translateY: 2 }],
  },
  sipContainer: {
    flex: 1,
    justifyContent: 'center',
    gap: 12,
  },
  sipContainerCompact: {
    gap: 6,
  },
  sipConfirmation: { gap: 5 },
  sipPanel: {
    alignItems: 'center',
    backgroundColor: '#2C3E50',
    borderColor: '#111111',
    borderRadius: 9,
    borderWidth: 3,
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sipPanelCompact: {
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sipClock: {
    color: '#FFD166',
    fontFamily: 'dogicapixelbold',
    fontSize: 32,
    lineHeight: 40,
  },
  sipClockCompact: {
    fontSize: 23,
    lineHeight: 28,
  },
  sipClockHost: {
    fontSize: 52,
    lineHeight: 64,
  },
  sipInstructions: {
    color: '#FFF1CD',
    fontFamily: 'dogicapixel',
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
  },
  sipRules: {
    color: '#FFD166',
    fontFamily: 'dogicapixel',
    fontSize: 10,
    lineHeight: 17,
    textAlign: 'center',
  },
  sipInstructionsCompact: {
    fontSize: 8,
    lineHeight: 13,
  },
  hiveCentered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  hiveContainer: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 6,
  },
  hiveContainerCompact: {
    gap: 5,
    paddingTop: 4,
  },
  hiveChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  hiveChip: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#111111',
  },
  hiveChipNavy: {
    backgroundColor: '#2C3E50',
  },
  hiveChipDanger: {
    backgroundColor: '#D71920',
  },
  hiveChipGold: {
    backgroundColor: '#FFD166',
  },
  hiveChipGoldText: {
    color: '#E7B44C',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textTransform: 'uppercase',
  },
  hiveChipLightText: {
    color: '#FFFFFF',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textTransform: 'uppercase',
  },
  hiveChipDarkText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textTransform: 'uppercase',
  },
  hivePickerBox: {
    alignSelf: 'stretch',
    alignItems: 'center',
    backgroundColor: '#2C3E50',
    borderWidth: 3,
    borderColor: '#111111',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  hivePickerBoxCompact: {
    borderWidth: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 2,
  },
  hivePickerEyebrow: {
    color: '#E7B44C',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  hivePickerName: {
    color: '#FFF1CD',
    fontFamily: 'dogicapixelbold',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  hivePickerHint: {
    color: '#DCE6F0',
    fontFamily: 'dogicapixel',
    fontSize: 8,
    lineHeight: 12,
    textAlign: 'center',
  },
  hivePickerHintCompact: {
    fontSize: 7,
    lineHeight: 10,
  },
  hiveDrinkBox: {
    alignSelf: 'stretch',
    alignItems: 'center',
    backgroundColor: '#B3261E',
    borderWidth: 3,
    borderColor: '#111111',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 5,
  },
  hiveDrinkBoxCompact: {
    borderWidth: 2,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 3,
  },
  hiveDrinkEyebrow: {
    color: '#FFD166',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  hiveDrinkTitle: {
    color: '#FFFFFF',
    fontFamily: 'dogicapixelbold',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  hiveDrinkTitleCompact: {
    fontSize: 10,
    lineHeight: 15,
  },
  hiveDrinkSub: {
    color: '#FFF1CD',
    fontFamily: 'dogicapixel',
    fontSize: 8,
    lineHeight: 13,
    textAlign: 'center',
  },
  hiveDrinkSubCompact: {
    fontSize: 7,
    lineHeight: 11,
  },
  hiveCopy: {
    color: '#111111',
    fontFamily: 'dogicapixel',
    fontSize: 9,
    lineHeight: 14,
    textAlign: 'center',
  },
  hiveCopyCompact: {
    fontSize: 8,
    lineHeight: 12,
  },
  hiveActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  hiveActionButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderColor: '#111111',
    borderRadius: 9,
    borderWidth: 3,
    borderBottomWidth: 6,
  },
  hiveFullButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#1BA39C',
    borderColor: '#111111',
    borderRadius: 9,
    borderWidth: 3,
    borderBottomWidth: 6,
  },
  hiveButtonCompact: {
    minHeight: 36,
    paddingVertical: 7,
  },
  hiveSuccessButton: {
    backgroundColor: '#1BA39C',
  },
  hiveFailButton: {
    backgroundColor: '#E8412F',
  },
  hiveButtonDarkText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  hiveButtonLightText: {
    color: '#FFFFFF',
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  hiveButtonTextCompact: {
    fontSize: 9,
  },
  hiveStatusChip: {
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#FAF3E0',
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#111111',
  },
  hiveStatusChipCompact: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  // Weather card.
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
  sipHostOverrideBox: {
    alignSelf: 'stretch',
    gap: 6,
    padding: 8,
    backgroundColor: '#FAF3E0',
    borderColor: INK,
    borderWidth: 2,
    borderRadius: 8,
  },
  sipHostOverrideRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sipHostOverrideLabel: { flex: 1, fontFamily: 'dogicapixelbold', fontSize: 9, color: NAVY },
  sipHostOverrideButtons: { flexDirection: 'row', gap: 6 },
  sipHostOverrideBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: INK,
  },
});
