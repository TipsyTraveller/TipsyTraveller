import {
  CHARADES,
  CHRISTMAS_CHALLENGE_POINTS,
  HIVE_MIND,
  HIVE_MIND_MAX_SCORED_ATTEMPTS,
  PARTY_ACTIVITY_TYPE,
  SYNCHRONIZED_SIP,
  WEATHER_SIPS,
} from './constants/partyActivities';
import { addDrinksByRule, getTeamPlayers } from './drinkLedger';
import { CHRISTMAS_EVENT_ID } from './constants/christmasEvent';
import { awardChallengePoints } from './gameplayState';

export const getOrdinaryChristmasPoints = (scenario, succeeded, isDetour) => (
  scenario?.eventId === CHRISTMAS_EVENT_ID
    ? (succeeded && !isDetour ? CHRISTMAS_CHALLENGE_POINTS : 0)
    : null
);

/** Greece now opens the shared finale after every team arrives. */
export const hasFinishAssignment = () => false;

export const hasPartyActivityLanding = (scenario, routeStops, targetLeg, teamId, progress) => {
  const fixedContent = scenario?.stops?.[routeStops[targetLeg]?.id]?.[teamId]?.fixedContent;
  // A team plays Hive Mind once: a second planned one falls back to an ordinary card.
  return fixedContent?.type === PARTY_ACTIVITY_TYPE
    && !(fixedContent.kind === HIVE_MIND && progress?.hiveMindPlayed);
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

/** Stored in the room when a charades round has no performer. Shown through tc(), unlike real names. */
export const UNKNOWN_PERFORMER_NAME = 'een teamgenoot';
export const getSipJuryTeamIds = (round, teamIds = [], activeTeamId) => (
  round.sipJuryTeamIds || [...new Set(teamIds)].filter((teamId) => teamId && teamId !== activeTeamId)
);

export const getSipSyncTarget = (teamSize) => {
  const total = Number(teamSize);
  if (!Number.isInteger(total) || total <= 1) return { required: 3, total: 4 };
  return { required: total === 2 ? 2 : total - 1, total };
};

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
    selectedPlayerName: player?.name || UNKNOWN_PERFORMER_NAME,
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

export const SIP_HOST_OVERRIDE_DELAY_MS = 20000;

export const getCharadesRemainingSeconds = (round, now) => {
  const duration = Number(round?.durationSeconds) || 0;
  const deadline = getActivityDeadline(round);
  if (!Number.isFinite(deadline) || duration <= 0) return 0;
  return Math.min(duration, Math.max(0, Math.ceil((deadline - now) / 1000)));
};

export const getCharadesPoints = (round, now) => Math.ceil(getCharadesRemainingSeconds(round, now) / 2);

export const isValidTemperature = (celsius) => Number.isFinite(celsius) && celsius >= -100 && celsius <= 70;

export const applyPartyActivityAction = ({
  round, action, teamId, teamProgress, teamMembers, teamIds, voterTeamId, isHost = false, now,
}) => {
  const progress = teamProgress?.[teamId];
  if (!progress || action?.roundId !== round.activityRoundId || round.stage === 'result') return undefined;
  const { activityKind: kind, stage } = round;
  let nextRound = round;
  let sips = 0;
  let completed = true;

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
    const juryTeamIds = getSipJuryTeamIds(round, teamIds, teamId);
    if (action.type === 'hostOverrideSynchronizedSip') {
      if (stage !== 'playing' || !isHost || !Number.isFinite(deadline)
        || now < deadline + SIP_HOST_OVERRIDE_DELAY_MS) return undefined;
      const targetTeamId = action.targetTeamId;
      if (!targetTeamId || targetTeamId === teamId || !juryTeamIds.includes(targetTeamId)) return undefined;
      if (hasConfirmedSipSplit(round, juryTeamIds)) {
        if (round.sipSplitAccepted?.[targetTeamId]) return undefined;
        const sipSplitAccepted = { ...round.sipSplitAccepted, [targetTeamId]: true };
        nextRound = { ...round, sipJuryTeamIds: juryTeamIds, sipSplitAccepted };
        if (juryTeamIds.some((id) => !sipSplitAccepted[id])) {
          return { teamProgress, challengeRound: nextRound };
        }
        completed = false;
      } else {
        if (typeof action.success !== 'boolean' || round.sipConfirmedVotes?.[targetTeamId] === true) return undefined;
        const sipVotes = { ...round.sipVotes, [targetTeamId]: action.success };
        const sipConfirmedVotes = { ...round.sipConfirmedVotes, [targetTeamId]: true };
        nextRound = { ...round, sipJuryTeamIds: juryTeamIds, sipVotes, sipConfirmedVotes, sipSplitAccepted: null };
        if (juryTeamIds.some((id) => !sipConfirmedVotes[id]) || hasConfirmedSipSplit(nextRound, juryTeamIds)) {
          return { teamProgress, challengeRound: nextRound };
        }
        completed = juryTeamIds.every((id) => sipVotes[id] === true);
      }
      sips = completed ? 1 : 2;
    } else {
      const confirming = action.type === 'confirmSynchronizedSipVote';
      const acceptingSplit = action.type === 'acceptSynchronizedSipSplit';
      if (stage !== 'playing' || (!confirming && !acceptingSplit && action.type !== 'voteSynchronizedSip')
        || typeof action.success !== 'boolean' || !Number.isFinite(deadline) || now < deadline) return undefined;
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
    }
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
    if (stage !== 'weather') return undefined;
    // The team shares the sips out among themselves, so the round ends on the temperature.
    if (action.type === 'publishTemperature' && isValidTemperature(action.celsius)) {
      const celsius = Math.round(action.celsius) || 0;
      nextRound = { ...round, celsius, weatherSips: getWeatherSipCount(celsius) };
    } else if (action.type === 'skipUnavailableWeather') {
      nextRound = { ...round, weatherUnavailable: true };
    } else {
      return undefined;
    }
  } else {
    return undefined;
  }

  const nextProgress = addDrinksByRule({ amount: sips, rule: 'wholeTeam', teamId, teamProgress, teamMembers });
  const scores = kind !== WEATHER_SIPS;
  const pointsAwarded = !scores || !completed
    ? 0
    : kind === CHARADES
      ? getCharadesPoints(round, now)
      : (round.activitySuccessPoints || CHRISTMAS_CHALLENGE_POINTS);
  const resultActionId = `${round.activityRoundId}:result`;
  return {
    teamProgress: awardChallengePoints(kind === HIVE_MIND
      ? { ...nextProgress, [teamId]: { ...nextProgress[teamId], hiveMindPlayed: true } }
      : nextProgress, teamId, pointsAwarded),
    challengeRound: {
      ...nextRound, stage: 'result', result: completed ? 'completed' : 'failed',
      ...(scores ? { pointsAwarded } : {}),
      resolvedPenaltySips: kind === HIVE_MIND ? (round.hiveMisses || 0) : sips, resultAt: now, resultActionId,
      drinkAwardId: sips || round.hiveMisses ? resultActionId : null,
    },
  };
};
