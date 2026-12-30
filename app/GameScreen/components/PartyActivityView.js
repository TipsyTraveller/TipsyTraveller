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
import { getHiveCategoryPicker, getSipJuryTeamIds, hasConfirmedSipSplit } from '../partyActivity';
import { getCurrentTemperature } from '../services/weather';

function Action({ label, onPress, disabled }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled}
      style={[styles.button, disabled && styles.disabled]} onPress={onPress}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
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

function CharadesActivity({ canAct, canComplete, challenge, compact, isHostScreen, remainingSeconds, send }) {
  const [pending, setPending] = useState(false);
  const [wordBoxWidth, setWordBoxWidth] = useState(220);
  const { stage, selectedPlayerName = 'een teamgenoot' } = challenge;
  const durationSeconds = Number(challenge.durationSeconds) || 30;
  const activePerformer = canComplete && !isHostScreen;
  const formattedSeconds = `00:${String(Math.max(0, remainingSeconds)).padStart(2, '0')}`;
  const fittedWord = fitText(String(challenge.activityWord || '').toUpperCase(), {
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
        <Text style={styles.charadesEyebrow}>{guessed ? 'GERADEN!' : 'TIJD OP!'}</Text>
        <Text style={[styles.charadesTitle, compact && styles.charadesTitleCompact]}>
          {guessed ? `+${points} ${points === 1 ? 'PUNT' : 'PUNTEN'}` : '0 PUNTEN'}
        </Text>
        {challenge.activityWord ? (
          <View
            onLayout={(event) => setWordBoxWidth(event.nativeEvent.layout.width)}
            style={[styles.charadesWordBox, compact && styles.charadesWordBoxCompact]}
          >
            <Text style={styles.charadesWordLabel}>HET WOORD WAS</Text>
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
          <Text style={styles.charadesEyebrow}>RAAD HET WOORD</Text>
          <Text style={[styles.charadesTitle, compact && styles.charadesTitleCompact]}>
            {`${selectedPlayerName.toUpperCase()} BEELDT UIT!`}
          </Text>
          <View style={[styles.charadesClockRow, compact && styles.charadesClockRowCompact]}>
            <Text
              accessibilityLabel={`${remainingSeconds} seconden`}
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
                {`+${remainingSeconds} ${remainingSeconds === 1 ? 'PT' : 'PTN'}`}
              </Text>
            </View>
          </View>
          <Text style={[styles.charadesCopy, compact && styles.charadesCopyCompact]}>
            Raad het geheime woord voordat de timer afloopt!
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.charadesCentered}>
        <Text style={styles.charadesEyebrow}>GEHEIM WOORD</Text>
        <Text style={[styles.charadesTitle, compact && styles.charadesTitleCompact]}>
          {(challenge.title || 'Beeld het woord uit').toUpperCase()}
        </Text>
        <Text style={[styles.charadesCopy, compact && styles.charadesCopyCompact]}>
          {`Geef de telefoon aan ${selectedPlayerName}. Zodra ${selectedPlayerName} klaar is, start de timer van ${durationSeconds} seconden.`}
        </Text>
        <View style={styles.charadesStatusChip}>
          <Text style={styles.charadesStatusText}>{`WACHTEN OP ${selectedPlayerName.toUpperCase()}`}</Text>
        </View>
      </View>
    );
  }

  if (stage === 'handoff') {
    return (
      <View style={styles.charadesCentered}>
        <View style={[styles.charadesHandoff, compact && styles.charadesHandoffCompact]}>
          <Text style={styles.charadesHandoffLabel}>GEEF DE TELEFOON AAN</Text>
          <Text style={[styles.charadesHandoffName, compact && styles.charadesHandoffNameCompact]}>
            {selectedPlayerName.toUpperCase()}
          </Text>
        </View>
        <Text style={[styles.charadesTitle, compact && styles.charadesTitleCompact]}>
          {(challenge.title || 'Beeld het woord uit').toUpperCase()}
        </Text>
        <Text style={[styles.charadesCopy, compact && styles.charadesCopyCompact]}>
          {`Houd het scherm verborgen voor je team. Zodra je op klaar drukt, zie je het woord en start de timer van ${durationSeconds} seconden. Overblijvende seconden worden punten!`}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ik ben klaar, toon het woord aan ${selectedPlayerName}`}
          disabled={!canAct || pending}
          onPress={() => submit({ type: 'revealCharades' })}
          style={({ pressed }) => [
            styles.charadesPrimaryButton,
            compact && styles.charadesPrimaryButtonCompact,
            (!canAct || pending) && styles.disabled,
            pressed && canAct && !pending && styles.charadesPressed,
          ]}
        >
          <Text style={styles.charadesPrimaryButtonText}>IK BEN KLAAR</Text>
        </Pressable>
      </View>
    );
  }

  if (stage === 'secret') {
    return (
      <View style={styles.charadesCentered}>
        <Text style={styles.charadesEyebrow}>GEHEIM WOORD</Text>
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
          accessibilityLabel={`Start timer van ${durationSeconds} seconden`}
          disabled={!canAct || pending}
          onPress={() => submit({ type: 'startActivity' })}
          style={({ pressed }) => [
            styles.charadesPrimaryButton,
            compact && styles.charadesPrimaryButtonCompact,
            (!canAct || pending) && styles.disabled,
            pressed && canAct && !pending && styles.charadesPressed,
          ]}
        >
          <Text style={styles.charadesPrimaryButtonText}>{`START ${durationSeconds} SEC`}</Text>
        </Pressable>
      </View>
    );
  }

  const timeUp = remainingSeconds <= 0;
  return (
    <View style={styles.charadesCentered}>
      <Text style={styles.charadesEyebrow}>BEELD HET WOORD UIT</Text>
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
      <Text style={styles.charadesRules}>Niet praten of geluid maken!</Text>
      <View style={[styles.charadesClockRow, compact && styles.charadesClockRowCompact]}>
        <Text
          accessibilityLabel={`${remainingSeconds} seconden`}
          style={[styles.charadesCountdown, compact && styles.charadesCountdownCompact]}
        >
          {formattedSeconds}
        </Text>
        <View style={styles.charadesPointsChip}>
          <Text style={styles.charadesPointsChipText}>
            {`+${remainingSeconds} ${remainingSeconds === 1 ? 'PT' : 'PTN'}`}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Woord geraden"
        disabled={!canAct || pending || timeUp}
        onPress={() => submit({ type: 'judgeActivity', success: true })}
        style={({ pressed }) => [
          styles.charadesPrimaryButton,
          compact && styles.charadesPrimaryButtonCompact,
          (!canAct || pending || timeUp) && styles.disabled,
          pressed && canAct && !pending && !timeUp && styles.charadesPressed,
        ]}
      >
        <Text style={styles.charadesPrimaryButtonText}>WOORD GERADEN</Text>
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
  const pickerName = (picker?.name || 'Iemand van een ander team').toUpperCase();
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
        <Text style={styles.charadesEyebrow}>{succeeded ? 'HIVE MIND!' : 'GEEN PUNTEN'}</Text>
        <Text style={[styles.charadesTitle, compact && styles.charadesTitleCompact]}>
          {succeeded ? `+${points} PUNTEN` : '0 PUNTEN'}
        </Text>
        <Text style={[styles.hiveCopy, compact && styles.hiveCopyCompact]}>
          {`Match bij poging ${attempt}.${misses ? ` ${misses} ${misses === 1 ? 'slok' : 'slokken'} per speler gedronken.` : ''}`}
        </Text>
      </View>
    );
  }

  if (stage === 'retry') {
    return (
      <View style={[styles.hiveContainer, compact && styles.hiveContainerCompact]}>
        <View style={styles.hiveChipRow}>
          <View style={[styles.hiveChip, styles.hiveChipDanger]}>
            <Text style={styles.hiveChipLightText}>{`POGING ${misses} MISLUKT`}</Text>
          </View>
          <View style={[styles.hiveChip, styles.hiveChipGold]}>
            <Text style={styles.hiveChipDarkText}>{`${misses} ${misses === 1 ? 'SLOK' : 'SLOKKEN'}`}</Text>
          </View>
        </View>

        <View style={[styles.hiveDrinkBox, compact && styles.hiveDrinkBoxCompact]}>
          <Text style={styles.hiveDrinkEyebrow}>GEEN MATCH · EERST DRINKEN!</Text>
          <Text style={[styles.hiveDrinkTitle, compact && styles.hiveDrinkTitleCompact]}>
            HEEL JULLIE TEAM NEEMT 1 SLOK
          </Text>
          <Text style={[styles.hiveDrinkSub, compact && styles.hiveDrinkSubCompact]}>
            {withinPointLimit
              ? `Nog ${remainingScored} ${remainingScored === 1 ? 'poging' : 'pogingen'} voor +${pointsWorth} punten.`
              : `Meer dan ${HIVE_MIND_MAX_SCORED_ATTEMPTS} pogingen: geen punten meer, maar ga door tot het lukt!`}
          </Text>
        </View>

        <Text style={[styles.hiveCopy, compact && styles.hiveCopyCompact]}>
          Na het drinken noemt een nieuwe speler van een ander team een nieuwe categorie.
        </Text>

        {activeController ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gedronken, kies nieuwe speler voor volgende categorie"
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
              GEDRONKEN · NIEUWE CATEGORIE
            </Text>
          </Pressable>
        ) : (
          <View style={[styles.hiveStatusChip, compact && styles.hiveStatusChipCompact]}>
            <Text style={styles.charadesStatusText}>EERST DRINKEN · DAARNA NIEUWE CATEGORIE</Text>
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
              ? `POGING ${attempt}/${HIVE_MIND_MAX_SCORED_ATTEMPTS} · +${pointsWorth} PTN`
              : `POGING ${attempt} · 0 PTN`}
          </Text>
        </View>
        {misses > 0 ? (
          <View style={[styles.hiveChip, styles.hiveChipGold]}>
            <Text style={styles.hiveChipDarkText}>{`${misses} ${misses === 1 ? 'SLOK' : 'SLOKKEN'}`}</Text>
          </View>
        ) : null}
      </View>

      <View
        onLayout={(event) => setBannerWidth(event.nativeEvent.layout.width)}
        style={[styles.hivePickerBox, compact && styles.hivePickerBoxCompact]}
      >
        <Text style={styles.hivePickerEyebrow}>
          {pickerTeamLabel ? `CATEGORIE DOOR · ${pickerTeamLabel.toUpperCase()}` : 'CATEGORIE DOOR'}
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
          Noemt een categorie (bv. bier, kleur, land of snack)
        </Text>
      </View>

      <Text style={[styles.hiveCopy, compact && styles.hiveCopyCompact]}>
        Tel af van 3 en roep tegelijk 1 woord. Minstens 2 hetzelfde = match! Geen match = eerst drinken en nieuwe categorie.
      </Text>

      {activeController ? (
        <View style={styles.hiveActionRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Geen match, eerst drinken en opnieuw proberen"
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
              GEEN MATCH
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Match, minstens twee spelers zeiden hetzelfde woord"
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
              MATCH! (2+)
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.hiveStatusChip, compact && styles.hiveStatusChipCompact]}>
          <Text style={styles.charadesStatusText}>
            {withinPointLimit
              ? 'TEL AF VAN 3 · ROEP TEGELIJK 1 WOORD!'
              : 'GEEN PUNTEN MEER · GA DOOR TOT EEN MATCH!'}
          </Text>
        </View>
      )}
    </View>
  );
}

function SynchronizedSipActivity({
  activeTeamId, canAct, canComplete, canVote, challenge, compact, gamePieces, isHostScreen,
  localTeamId, multiplayerEnabled, remainingSeconds, send,
}) {
  const [pending, setPending] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  const { stage, sipVotes = {}, sipConfirmedVotes = {} } = challenge;
  const duration = Number(challenge.durationSeconds) || PARTY_ACTIVITIES[SYNCHRONIZED_SIP].durationSeconds;
  const points = challenge.activitySuccessPoints || CHRISTMAS_CHALLENGE_POINTS;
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
  const ownVoteConfirmed = sipConfirmedVotes[voterTeamId] === true;
  const acceptedSplit = challenge.sipSplitAccepted?.[voterTeamId] === true;
  const canConfirmDecision = juryIsSplit ? !acceptedSplit : hasVoted(voterTeamId) && !ownVoteConfirmed;
  const confirmedCount = juryTeamIds.filter((teamId) => sipConfirmedVotes[teamId]).length;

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
    instruction = `De teamleider geeft het startsein. Sluit je ogen, tel zelf stil tot ${duration}, neem één slok en zet je glas meteen neer.`;
  } else if (juryIsSplit) {
    instruction = isJury || !multiplayerEnabled
      ? 'Overleg met het andere juryteam. Wissel je stem of leg samen de verdeelde uitslag vast.'
      : 'De jury overlegt. Beide teams kunnen hun stem nog wijzigen.';
  } else if (judging) {
    instruction = 'Zat er maximaal 1 seconde tussen het eerste en het laatste glas dat neerkwam?';
  } else {
    instruction = isPlayingTeam
      ? `Ogen dicht. Tel zelf tot ${duration}, neem één slok en zet je glas neer.`
      : 'Kijk wanneer het eerste en het laatste glas neerkomen. Laat het team in stilte tellen.';
  }

  return (
    <View style={[styles.sipContainer, compact && styles.sipContainerCompact]}>
      <View>
        <Text style={styles.charadesEyebrow}>{waitingToStart ? 'ZO SPEEL JE' : judging ? 'JURYSTEMMING' : 'RONDE BEZIG'}</Text>
        <Text style={[styles.charadesTitle, compact && styles.charadesTitleCompact]}>
          {juryIsSplit ? 'Jury is verdeeld' : judging ? 'Is het gelukt?' : challenge.title}
        </Text>
      </View>
      <View style={[styles.sipPanel, compact && styles.sipPanelCompact]}>
        {showClock && (!judging || isHostScreen) && (
          <Text
            accessibilityLabel={`${seconds} seconden`}
            style={[styles.sipClock, compact && styles.sipClockCompact, isHostScreen && !compact && styles.sipClockHost]}
          >
            {`00:${String(seconds).padStart(2, '0')}`}
          </Text>
        )}
        <Text style={[styles.sipInstructions, compact && styles.sipInstructionsCompact]}>{instruction}</Text>
        {waitingToStart && (
          <Text style={[styles.sipRules, compact && styles.sipInstructionsCompact]}>
            {`De andere teams stemmen. Je krijgt ${points} punten als alle juryteams ja stemmen. Anders neemt elke speler één extra slok.`}
          </Text>
        )}
      </View>
      {showVotes && (
        <View accessibilityLiveRegion="polite" style={styles.hiveChipRow}>
          {juryTeamIds.map((teamId) => (
            <View key={teamId} style={[styles.hiveChip, styles.hiveChipNavy]}>
              <Text style={styles.hiveChipLightText}>
                {`${getTeamLabel(teamId)} · ${hasVoted(teamId) ? (sipVotes[teamId] ? 'Ja' : 'Nee') : 'Wacht op stem'}${sipConfirmedVotes[teamId] ? ' ✓' : ''}`}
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
          style={[styles.hiveFullButton, (!canAct || pending) && styles.disabled]}
        >
          <Text style={styles.hiveButtonDarkText}>{`Start ${duration} seconden`}</Text>
        </Pressable>
      )}
      {canSubmitVote ? (
        <>
          {!multiplayerEnabled && <Text style={styles.charadesStatusText}>{`Stem voor ${getTeamLabel(voterTeamId)}`}</Text>}
          <View style={styles.hiveActionRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: ownVote === false }}
              disabled={pending || ownVote === false}
              onPress={() => submit({ type: 'voteSynchronizedSip', success: false, voterTeamId })}
              style={[styles.hiveActionButton, styles.hiveFailButton, pending && styles.disabled]}
            >
              <Text style={styles.hiveButtonLightText}>Nee, mislukt</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: ownVote === true }}
              disabled={pending || ownVote === true}
              onPress={() => submit({ type: 'voteSynchronizedSip', success: true, voterTeamId })}
              style={[styles.hiveActionButton, styles.hiveSuccessButton, pending && styles.disabled]}
            >
              <Text style={styles.hiveButtonDarkText}>Ja, gelukt</Text>
            </Pressable>
          </View>
          <View style={styles.sipConfirmation}>
            <Text accessibilityLiveRegion="polite" style={styles.charadesStatusText}>
              {juryIsSplit
                ? acceptedSplit ? 'Wacht op het andere juryteam. Je kunt nog wisselen.' : `Jullie stem staat op ${ownVote ? 'ja' : 'nee'}.`
                : ownVoteConfirmed
                  ? 'Stem bevestigd. Je kunt nog wijzigen.'
                  : hasVoted(voterTeamId)
                    ? `Jullie stem staat op ${ownVote ? 'ja' : 'nee'}. Wissel of bevestig.`
                    : 'Kies en bevestig je stem.'}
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
                style={[styles.hiveFullButton, pending && styles.disabled]}
              >
                <Text style={styles.hiveButtonDarkText}>
                  {juryIsSplit ? 'Verdeelde uitslag vastleggen' : 'Bevestig stem'}
                </Text>
              </Pressable>
            )}
          </View>
        </>
      ) : judging && !showVotes && !juryIsSplit ? (
        <Text accessibilityLiveRegion="polite" style={styles.charadesStatusText}>
          {`${confirmedCount} van ${juryTeamIds.length} stemmen bevestigd`}
        </Text>
      ) : null}
      {actionFailed && (
        <Text accessibilityLiveRegion="polite" style={styles.charadesEyebrow}>Kon niet opslaan. Probeer opnieuw.</Text>
      )}
    </View>
  );
}

export default function PartyActivityView({
  activeTeamId,
  challenge,
  canComplete,
  canVote,
  ready = true,
  compact = false,
  gamePieces = [],
  isHostScreen,
  localTeamId,
  multiplayerEnabled,
  onAction,
  players,
  remainingSeconds,
  teamMembers,
}) {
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
        canAct={canAct}
        canComplete={canComplete}
        canVote={canVote && ready}
        challenge={challenge}
        compact={compact}
        gamePieces={gamePieces}
        isHostScreen={isHostScreen}
        localTeamId={localTeamId}
        multiplayerEnabled={multiplayerEnabled}
        remainingSeconds={remainingSeconds}
        send={send}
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
      <Text style={styles.title}>{challenge.title}</Text>
      {kind === WEATHER_SIPS && <WeatherActivity challenge={challenge} canComplete={canAct} players={players} send={send} />}
    </ScrollView>
  );
}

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
});
