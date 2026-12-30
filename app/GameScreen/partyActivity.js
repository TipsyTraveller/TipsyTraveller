import {
  CHARADES,
  CHRISTMAS_CHALLENGE_POINTS,
  HIVE_MIND,
  HIVE_MIND_MAX_SCORED_ATTEMPTS,
  PARTY_ACTIVITY_TYPE,
  SYNCHRONIZED_SIP,
  WEATHER_SIPS,
} from './constants/partyActivities';
import { addDrinksByRule, addDrinksToPlayer, createPlayerDrinkLedger, getTeamPlayers } from './drinkLedger';
import { CHRISTMAS_EVENT_ID } from './constants/christmasEvent';
import { awardChallengePoints } from './gameplayState';

export const getOrdinaryChristmasPoints = (scenario, succeeded, isDetour) => (
  scenario?.eventId === CHRISTMAS_EVENT_ID
    ? (succeeded && !isDetour ? CHRISTMAS_CHALLENGE_POINTS : 0)
    : null
);

export const getPendingCharadesIndex = (scenario, routeStops, teamId, progress) => (
  progress?.charadesPlayed ? -1 : routeStops.findIndex((stop) =>
    scenario?.stops?.[stop.id]?.[teamId]?.fixedContent?.kind === CHARADES)
);

export const hasPartyActivityLanding = (scenario, routeStops, targetLeg, teamId, progress) => {
  const fixedContent = scenario?.stops?.[routeStops[targetLeg]?.id]?.[teamId]?.fixedContent;
  const isPlannedActivity = fixedContent?.type === PARTY_ACTIVITY_TYPE
    && !(fixedContent.kind === HIVE_MIND && progress?.hiveMindPlayed);
  return isPlannedActivity
    || (targetLeg === routeStops.length - 1 && getPendingCharadesIndex(scenario, routeStops, teamId, progress) >= 0);
};

export const getHiveCategoryPicker = ({ teamMembers, teamIds = [], teamId, previousPlayerId, offset = 0 } = {}) => {
  const rosterTeamIds = Object.keys(teamMembers || {}).filter((id) => id.startsWith('team'));
  const orderedTeamIds = [...new Set([...(Array.isArray(teamIds) ? teamIds : []), ...rosterTeamIds])];
  const candidates = orderedTeamIds.filter((id) => id && id !== teamId).flatMap((opponentId) => (
    getTeamPlayers(teamMembers, opponentId).map(({ playerId, name }, index) => (
      { index, player: { playerId, name, teamId: opponentId } }
    ))
  )).sort((left, right) => left.index - right.index);
  if (!candidates.length) return null;
  const previousIndex = previousPlayerId
    ? candidates.findIndex(({ player }) => player.playerId === previousPlayerId)
    : -1;
  const nextIndex = previousIndex >= 0
    ? (previousIndex + 1) % candidates.length
    : ((Number(offset) || 0) % candidates.length + candidates.length) % candidates.length;
  return candidates[nextIndex].player;
};

export const getSipJuryTeamIds = (round, teamIds = [], activeTeamId) => (
  round.sipJuryTeamIds || [...new Set(teamIds)].filter((teamId) => teamId && teamId !== activeTeamId)
);

export const hasConfirmedSipSplit = (round, juryTeamIds) => (
  juryTeamIds.every((id) => round.sipConfirmedVotes?.[id] === true)
  && juryTeamIds.some((id) => round.sipVotes?.[id] === true)
  && juryTeamIds.some((id) => round.sipVotes?.[id] === false)
);

export const createPartyActivityRound = (challenge, content, actionId, player, roster) => ({
  type: PARTY_ACTIVITY_TYPE,
  activityRoundId: actionId,
  activityKind: content.kind,
  stage: {
    [CHARADES]: 'handoff', [SYNCHRONIZED_SIP]: 'ready', [HIVE_MIND]: 'playing', [WEATHER_SIPS]: 'weather',
  }[content.kind],
  ...(content.kind === CHARADES ? {
    activityWord: content.word,
    selectedPlayerId: player?.playerId || null,
    selectedPlayerName: player?.name || 'een teamgenoot',
    durationSeconds: challenge.durationSeconds,
  } : {}),
  ...(content.kind === HIVE_MIND ? {
    hiveCategoryPicker: getHiveCategoryPicker(roster),
    hiveMisses: 0,
  } : {}),
  ...(content.kind === SYNCHRONIZED_SIP ? {
    durationSeconds: challenge.durationSeconds,
    sipJuryTeamIds: getSipJuryTeamIds({}, roster?.teamIds, roster?.teamId),
  } : {}),
  ...(content.kind === WEATHER_SIPS ? { weatherLocation: content.location } : {}),
  ...(challenge.successPoints ? { activitySuccessPoints: challenge.successPoints } : {}),
  resolvedPenaltySips: 0,
});

export const getWeatherSipCount = (celsius) => Math.max(0, Math.round(celsius));

export const getActivityDeadline = (round) => round.startedAt + round.durationSeconds * 1000;

export const getCharadesRemainingSeconds = (round, now) => {
  const duration = Number(round?.durationSeconds) || 0;
  const deadline = getActivityDeadline(round);
  if (!Number.isFinite(deadline) || duration <= 0) return 0;
  return Math.min(duration, Math.max(0, Math.ceil((deadline - now) / 1000)));
};

export const isValidTemperature = (celsius) => Number.isFinite(celsius) && celsius >= -100 && celsius <= 70;

export const applyPartyActivityAction = ({ round, action, teamId, teamProgress, teamMembers, teamIds, voterTeamId, now }) => {
  const progress = teamProgress?.[teamId];
  if (!progress || action?.roundId !== round.activityRoundId || round.stage === 'result') return undefined;
  const { activityKind: kind, stage } = round;
  const players = getTeamPlayers(teamMembers, teamId);
  let nextRound = round;
  let sips = 0;
  let completed = true;
  let distribution = null;

  if (kind === CHARADES) {
    if (stage === 'handoff' && (action.type === 'revealCharades' || action.type === 'startActivity')) {
      return { teamProgress, challengeRound: { ...round, stage: 'playing', startedAt: now } };
    }
    if (stage === 'secret' && action.type === 'startActivity') {
      return { teamProgress, challengeRound: { ...round, stage: 'playing', startedAt: now } };
    }
    if (stage !== 'playing') return undefined;
    const expired = now >= getActivityDeadline(round);
    if (action.type === 'timeoutCharades') {
      if (!expired) return undefined;
      completed = false;
    } else if (action.type === 'judgeActivity' && action.success === true) {
      if (expired) return undefined;
      completed = true;
    } else {
      return undefined;
    }
  } else if (kind === SYNCHRONIZED_SIP) {
    if (stage === 'ready' && action.type === 'startActivity') {
      return { teamProgress, challengeRound: { ...round, stage: 'playing', startedAt: now } };
    }
    const deadline = getActivityDeadline(round);
    const confirming = action.type === 'confirmSynchronizedSipVote';
    const acceptingSplit = action.type === 'acceptSynchronizedSipSplit';
    if (stage !== 'playing' || (!confirming && !acceptingSplit && action.type !== 'voteSynchronizedSip')
      || typeof action.success !== 'boolean' || !Number.isFinite(deadline) || now < deadline) return undefined;
    const juryTeamIds = getSipJuryTeamIds(round, teamIds, teamId);
    if (voterTeamId === teamId || !juryTeamIds.includes(voterTeamId)) return undefined;

    const currentVote = round.sipVotes?.[voterTeamId];
    if (acceptingSplit) {
      if (currentVote !== action.success || !hasConfirmedSipSplit(round, juryTeamIds)
        || round.sipSplitAccepted?.[voterTeamId]) return undefined;
      const sipSplitAccepted = { ...round.sipSplitAccepted, [voterTeamId]: true };
      nextRound = { ...round, sipSplitAccepted };
      if (juryTeamIds.some((id) => !sipSplitAccepted[id])) {
        return { teamProgress, challengeRound: nextRound };
      }
      completed = false;
    } else {
      const confirmed = round.sipConfirmedVotes?.[voterTeamId] === true;
      if (confirming ? (currentVote !== action.success || confirmed) : currentVote === action.success) {
        return undefined;
      }
      const sipVotes = confirming ? round.sipVotes : { ...round.sipVotes, [voterTeamId]: action.success };
      const sipConfirmedVotes = { ...round.sipConfirmedVotes, [voterTeamId]: confirming };
      nextRound = { ...round, sipJuryTeamIds: juryTeamIds, sipVotes, sipConfirmedVotes, sipSplitAccepted: null };
      if (juryTeamIds.some((id) => !sipConfirmedVotes[id]) || hasConfirmedSipSplit(nextRound, juryTeamIds)) {
        return { teamProgress, challengeRound: nextRound };
      }
      completed = juryTeamIds.every((id) => sipVotes[id] === true);
    }
    sips = completed ? 1 : 2;
  } else if (kind === HIVE_MIND) {
    const misses = round.hiveMisses || 0;
    if (action.misses !== misses) return undefined;
    if (stage === 'retry' && action.type === 'retryHive') {
      const hiveCategoryPicker = getHiveCategoryPicker({
        teamMembers,
        teamIds,
        teamId,
        previousPlayerId: round.hiveCategoryPicker?.playerId,
        offset: misses,
      });
      return { teamProgress, challengeRound: { ...round, stage: 'playing', hiveCategoryPicker } };
    }
    if (stage === 'playing' && action.type === 'judgeActivity' && typeof action.success === 'boolean') {
      if (!action.success) {
        const hiveMisses = misses + 1;
        return {
          teamProgress: addDrinksByRule({ amount: 1, rule: 'wholeTeam', teamId, teamProgress, teamMembers }),
          challengeRound: { ...round, hiveMisses, stage: 'retry' },
        };
      }
      completed = misses < HIVE_MIND_MAX_SCORED_ATTEMPTS;
    } else {
      return undefined;
    }
  } else if (kind === WEATHER_SIPS) {
    if (stage === 'weather' && action.type === 'publishTemperature' && isValidTemperature(action.celsius)) {
      return { teamProgress, challengeRound: {
        ...round, stage: 'distribute', celsius: action.celsius, weatherSips: getWeatherSipCount(action.celsius),
      } };
    }
    if (stage === 'weather' && action.type === 'skipUnavailableWeather') {
      nextRound = { ...round, weatherUnavailable: true };
    } else {
      if (stage !== 'distribute' || action.type !== 'distributeWeatherSips') return undefined;
      const amounts = action.amounts;
      if (!amounts || Object.keys(amounts).some((id) => !players.some(({ playerId }) => playerId === id))) return undefined;
      distribution = players.map(({ playerId, name }) => ({ playerId, name, sips: amounts[playerId] ?? 0 }));
      if (distribution.some((entry) => !Number.isInteger(entry.sips) || entry.sips < 0)
        || distribution.reduce((sum, entry) => sum + entry.sips, 0) !== round.weatherSips) return undefined;
      nextRound = { ...round, weatherDistribution: distribution.filter((entry) => entry.sips > 0) };
    }
  } else {
    return undefined;
  }

  const nextProgress = addDrinksByRule({ amount: sips, rule: 'wholeTeam', teamId, teamProgress, teamMembers });
  let activeProgress = nextProgress[teamId];
  if (distribution?.length) {
    const { drinks, ...withoutLegacyTotal } = activeProgress;
    const ledger = createPlayerDrinkLedger(teamMembers, teamId, activeProgress.playerDrinks, drinks);
    const playerDrinks = distribution.reduce((current, entry) => (
      addDrinksToPlayer(current, entry.playerId, entry.sips)
    ), ledger);
    activeProgress = { ...withoutLegacyTotal, playerDrinks };
  }
  const scores = kind !== WEATHER_SIPS;
  const pointsAwarded = !scores || !completed
    ? 0
    : kind === CHARADES
      ? getCharadesRemainingSeconds(round, now)
      : (round.activitySuccessPoints || CHRISTMAS_CHALLENGE_POINTS);
  const resultActionId = `${round.activityRoundId}:result`;
  const playedFlags = {
    ...(kind === CHARADES ? { charadesPlayed: true } : {}),
    ...(kind === HIVE_MIND ? { hiveMindPlayed: true } : {}),
  };
  return {
    teamProgress: awardChallengePoints({
      ...nextProgress,
      [teamId]: { ...activeProgress, ...playedFlags },
    }, teamId, pointsAwarded),
    challengeRound: {
      ...nextRound, stage: 'result', result: completed ? 'completed' : 'failed',
      ...(scores ? { pointsAwarded } : {}),
      resolvedPenaltySips: kind === HIVE_MIND ? (round.hiveMisses || 0) : sips, resultAt: now, resultActionId,
      drinkAwardId: sips || round.hiveMisses || distribution?.some((entry) => entry.sips > 0) ? resultActionId : null,
    },
  };
};
