import {
  COUNTRY_WORD_CHALLENGE_TYPE,
  didTriggerRoadsideDuel,
  GEO_GUESSR_CHALLENGE_TYPE,
  getChallengeForStop,
  getChallengeIdForStop,
  getChallengeKey,
  getCountryWordRound,
  getGeoGuessrRound,
  getPersonalMatchRound,
  getSizeItUpRound,
  getTargetedChallengeRound,
  PERSONAL_MATCH_CHALLENGE_TYPE,
  resolvePenaltySips,
  selectTeamTargetPlayer,
  SIZE_IT_UP_CHALLENGE_TYPE,
} from './constants/challenges';
import { getBetaLandingPlan, getBetaRequiredLanding } from './betaPlannedContent';
import { CHRISTMAS_EVENT_ID, withChristmasWordPool, withPartyRules } from './constants/christmasEvent';
import { QUIZ_CHALLENGE_TYPE } from './constants/quiz';
import {
  CHARADES,
  HIVE_MIND,
  HIVE_MIND_CHALLENGE_ID,
  HIVE_MIND_FALLBACK_CHALLENGE_ID,
  PARTY_ACTIVITY_TYPE,
} from './constants/partyActivities';
import { createPartyActivityRound } from './partyActivity';
import { DRINK_BUTLER_CHALLENGE, DRINK_BUTLER_ID, getButlerLanding, isMidGameStop, isPartyButlerTurn } from './drinkButler';
import { createQuizRound } from './quizRound';
import { isPartyEvent, toPlannedRoundContent } from './plannedScenario';

const CHRISTMAS_MINIGAME_TYPES = new Set([
  COUNTRY_WORD_CHALLENGE_TYPE, GEO_GUESSR_CHALLENGE_TYPE,
  PERSONAL_MATCH_CHALLENGE_TYPE, SIZE_IT_UP_CHALLENGE_TYPE,
]);

const canPlayChristmasType = (type, playerCount) => (
  playerCount >= 2 || (type !== COUNTRY_WORD_CHALLENGE_TYPE && type !== PERSONAL_MATCH_CHALLENGE_TYPE)
);

/**
 * Pure challenge selection for a team that lands on a stop. It is the authoritative
 * multiplayer transition body: it receives the current gameplay record and returns the
 * challenge id, the synchronized round and the updated selection history without side
 * effects, so a re-run of a Firebase transaction yields the same result.
 *
 * With a beta scenario the planned challenge and per-team content win over history
 * filters. A Roadside Duel replaces optional plans and avoids reserved photos;
 * required plans always keep their selected challenge. An ordinary text card, or at a
 * party a common minigame, can turn into a Drink Butler card, which leaves an open task in `history.butlerTasks`.
 */
export const resolveLandingChallenge = ({
  betaScenario = null,
  actionId,
  current,
  difficulty,
  monumentPool,
  players,
  requiredTeamIds,
  routeStops,
  startedAt,
  stopIndex,
  teamId,
  teamMembers,
  fromLeg,
  timerPace,
  forceButler = false,
}) => {
  // At a party every card needs an outcome, otherwise there is nothing to bet on.
  const routeStop = routeStops[stopIndex];
  const isChristmas = betaScenario?.eventId === CHRISTMAS_EVENT_ID;
  const landingStop = isPartyEvent(betaScenario) && routeStop
    ? {
      ...routeStop,
      challenges: routeStop.challenges
        .filter((item) => item.type || item.targeting?.role)
        .map(withPartyRules)
        .map((challenge) => isChristmas ? withChristmasWordPool(challenge) : challenge),
    }
    : routeStop;
  const playedStopIds = current.playedBetaStopIdsByTeam?.[teamId] || [];
  const required = getBetaRequiredLanding(betaScenario, routeStops, stopIndex, playedStopIds);
  const stop = required ? {
    ...landingStop, challenges: [required.plan.challenge], betaSourceStopId: required.stop.id,
  } : landingStop;
  const isRoadsideDuel = !required && !isPartyEvent(betaScenario) && didTriggerRoadsideDuel({
    fromLeg,
    targetLeg: stopIndex,
    teamId,
    teamProgress: current.teamProgress,
  });
  const landingPlan = getBetaLandingPlan({ betaScenario, stop: required?.stop || stop, stopIndex, teamId });
  const christmasPlan = isChristmas
    ? betaScenario.stops?.[stop?.id]?.[teamId]
    : null;
  let challengeId = christmasPlan?.challengeId || getChallengeIdForStop(stop, actionId, {
    teamPlayerCount: players.length,
    forceType: isRoadsideDuel ? GEO_GUESSR_CHALLENGE_TYPE : null,
    usedChallengeKeys: current.usedChallengeKeys,
    plannedChallengeId: landingPlan.plannedChallengeId,
  });
  let plannedContent = christmasPlan
    ? toPlannedRoundContent(christmasPlan.fixedContent)
    : landingPlan.getContent(challengeId);
  let challenge = {
    ...getChallengeForStop(required || isPartyEvent(betaScenario) ? 0 : stopIndex, required || isPartyEvent(betaScenario) ? [stop] : routeStops, challengeId),
    stopIndex,
    ...(required ? { betaSourceStopId: required.stop.id } : {}),
  };
  if (christmasPlan) {
    const teamProgressEntry = current?.teamProgress?.[teamId];
    const hiveMindPlayed = Boolean(teamProgressEntry?.hiveMindPlayed);
    const isPlannedHiveMind = challenge.type === PARTY_ACTIVITY_TYPE && plannedContent?.kind === HIVE_MIND;
    const isOrdinaryChristmasCard = !challenge.type && !plannedContent;
    if (teamProgressEntry && !hiveMindPlayed && isOrdinaryChristmasCard) {
      challengeId = HIVE_MIND_CHALLENGE_ID;
      plannedContent = { type: PARTY_ACTIVITY_TYPE, kind: HIVE_MIND };
      challenge = {
        ...getChallengeForStop(0, [stop], challengeId),
        stopIndex,
      };
    } else if (hiveMindPlayed && isPlannedHiveMind) {
      challengeId = HIVE_MIND_FALLBACK_CHALLENGE_ID;
      plannedContent = null;
      challenge = {
        ...getChallengeForStop(0, [stop], challengeId),
        stopIndex,
      };
    }
  }
  const playedChristmasTypes = new Set(current.playedChristmasTypesByTeam?.[teamId] || []);
  if (current.teamProgress?.[teamId]?.hiveMindPlayed) playedChristmasTypes.add(HIVE_MIND);
  const missingChristmasTypes = christmasPlan && !challenge.type
    ? new Set(Object.values(betaScenario.stops).map((assignments) => {
        const content = assignments?.[teamId]?.fixedContent;
        return content?.kind || content?.type;
      }).filter((type) => type && canPlayChristmasType(type, players.length) && !playedChristmasTypes.has(type)))
    : new Set();
  const replacesChristmasText = missingChristmasTypes.size > 0;
  if (replacesChristmasText) {
    const minigames = stop.challenges.filter(({ type }) => (
      CHRISTMAS_MINIGAME_TYPES.has(type) && canPlayChristmasType(type, players.length)
    ));
    const missingMinigames = minigames.filter(({ type }) => missingChristmasTypes.has(type));
    challengeId = getChallengeIdForStop({
      ...stop, challenges: missingMinigames.length ? missingMinigames : minigames,
    }, actionId, { teamPlayerCount: Math.max(players.length, 1) });
    plannedContent = null;
    challenge = { ...getChallengeForStop(0, [stop], challengeId), stopIndex };
  }
  const butler = required || isRoadsideDuel || replacesChristmasText ? null : getButlerLanding({
    due: isPartyEvent(betaScenario) ? isPartyButlerTurn(current) : isMidGameStop(stopIndex, routeStops.length),
    party: isPartyEvent(betaScenario),
    butlerPlayed: current.butlerPlayed,
    butlerTasks: current.butlerTasks,
    challenge,
    force: forceButler,
    isLastStop: stopIndex >= routeStops.length - 1,
    seed: actionId,
    sips: resolvePenaltySips(DRINK_BUTLER_CHALLENGE.penaltySips, difficulty),
    teamId,
    teamMembers,
    teamProgress: current.teamProgress,
  });
  if (butler) {
    return {
      challenge: { ...getChallengeForStop(stopIndex, routeStops, DRINK_BUTLER_ID), stopIndex },
      challengeId: DRINK_BUTLER_ID,
      challengeRound: butler.challengeRound,
      challengeStopData: null,
      isRoadsideDuel: false,
      // The replaced card is not marked as used, so it can still come up later.
      history: {
        usedMonumentIds: Array.isArray(current.usedMonumentIds) ? current.usedMonumentIds : [],
        usedSizeRoundIds: Array.isArray(current.usedSizeRoundIds) ? current.usedSizeRoundIds : [],
        usedPersonalQuestionIds: Array.isArray(current.usedPersonalQuestionIds) ? current.usedPersonalQuestionIds : [],
        usedCountryWords: Array.isArray(current.usedCountryWords) ? current.usedCountryWords : [],
        usedChallengeKeys: current.usedChallengeKeys || [],
        targetCursors: { ...(current.targetCursors || {}) },
        butlerTasks: { ...(current.butlerTasks || {}), [teamId]: butler.task },
        butlerPlayed: true,
      },
    };
  }
  let challengeRound = null;
  let usedMonumentIds = Array.isArray(current.usedMonumentIds) ? current.usedMonumentIds : [];
  let usedSizeRoundIds = Array.isArray(current.usedSizeRoundIds) ? current.usedSizeRoundIds : [];
  let usedPersonalQuestionIds = Array.isArray(current.usedPersonalQuestionIds)
    ? current.usedPersonalQuestionIds
    : [];
  let usedCountryWords = Array.isArray(current.usedCountryWords) ? current.usedCountryWords : [];
  const plannedScenarioContents = replacesChristmasText && betaScenario?.stops
    ? Object.values(betaScenario.stops).flatMap((assignments) => Object.values(assignments || {})
        .map(({ fixedContent }) => fixedContent && toPlannedRoundContent(fixedContent)).filter(Boolean))
    : [];
  const challengeKey = getChallengeKey(required?.stop || stop, challengeId);
  const usedChallengeKeys = challengeKey
    ? [...new Set([...(current.usedChallengeKeys || []), challengeKey])]
    : (current.usedChallengeKeys || []);
  let targetCursors = { ...(current.targetCursors || {}) };

  if (challenge.type === QUIZ_CHALLENGE_TYPE && plannedContent?.type === QUIZ_CHALLENGE_TYPE) {
    challengeRound = createQuizRound(challenge, plannedContent, actionId);
  } else if (challenge.type === PARTY_ACTIVITY_TYPE && plannedContent?.type === PARTY_ACTIVITY_TYPE) {
    const selection = plannedContent.kind === CHARADES
      ? selectTeamTargetPlayer({
          players,
          teamId,
          role: 'performer',
          targetCursors,
          sessionId: current.sessionId,
        })
      : null;
    const performer = selection?.selectedPlayer || null;
    challengeRound = createPartyActivityRound(challenge, plannedContent, actionId, performer, {
      teamMembers, teamIds: requiredTeamIds, teamId,
    });
    if (selection) targetCursors = selection.nextTargetCursors;
  } else if (challenge.type === GEO_GUESSR_CHALLENGE_TYPE) {
    const geoData = getGeoGuessrRound({
      challenge,
      isRoadsideDuel,
      monumentPool,
      requiredTeamIds,
      seed: actionId,
      startedAt,
      stopCountryId: stop?.id || null,
      usedMonumentIds,
      difficulty,
      timerPace,
      plannedContent,
      reservedMonumentIds: replacesChristmasText
        ? plannedScenarioContents.map((content) => content?.monument?.id).filter(Boolean)
        : landingPlan.reservedMonumentIds,
    });
    if (geoData) {
      challengeRound = geoData.round;
      usedMonumentIds = geoData.nextUsedMonumentIds;
    }
  } else if (challenge.type === SIZE_IT_UP_CHALLENGE_TYPE) {
    const sizeData = getSizeItUpRound({
      challenge,
      difficulty,
      seed: actionId,
      startedAt,
      timerPace,
      usedRoundIds: usedSizeRoundIds,
      reservedRoundIds: replacesChristmasText
        ? plannedScenarioContents.map((content) => content?.sizeRoundId || content?.sizeRound?.id).filter(Boolean)
        : [],
      plannedContent,
    });
    if (sizeData) {
      challengeRound = sizeData.round;
      usedSizeRoundIds = sizeData.nextUsedRoundIds;
    }
  } else if (challenge.type === PERSONAL_MATCH_CHALLENGE_TYPE) {
    const selection = players.length >= 2
      ? selectTeamTargetPlayer({
          players,
          teamId,
          role: challenge.targeting?.role || 'respondent',
          targetCursors,
          sessionId: current.sessionId,
        })
      : null;
    const personalData = getPersonalMatchRound({
      challenge,
      difficulty,
      players,
      seed: actionId,
      targetCursor: selection?.targetCursor ?? 0,
      selectedPlayer: selection?.selectedPlayer || null,
      timerPace,
      usedQuestionIds: usedPersonalQuestionIds,
      reservedQuestionIds: replacesChristmasText
        ? plannedScenarioContents.map((content) => content?.questionId).filter(Boolean)
        : [],
      plannedContent,
      shuffleGuessOptions: betaScenario?.eventId === CHRISTMAS_EVENT_ID,
    });
    if (personalData) {
      challengeRound = personalData.round;
      usedPersonalQuestionIds = personalData.nextUsedQuestionIds;
      if (selection) targetCursors = selection.nextTargetCursors;
    } else {
      // Christmas assignments can require this minigame even for a one-player team.
      // A result without an outcome lets the team advance without settling bets.
      challengeRound = { stage: 'result', resolvedPenaltySips: 0 };
    }
  } else if (challenge.type === COUNTRY_WORD_CHALLENGE_TYPE) {
    const selection = players.length >= 2
      ? selectTeamTargetPlayer({
          players,
          teamId,
          role: challenge.targeting?.role || 'describer',
          targetCursors,
          sessionId: current.sessionId,
        })
      : null;
    const excludedWords = [
      ...usedCountryWords,
      ...(replacesChristmasText
        ? plannedScenarioContents.map((content) => content?.secretWord).filter(Boolean)
        : []),
    ];
    challengeRound = getCountryWordRound(
      challenge,
      players,
      actionId,
      difficulty,
      timerPace,
      selection?.targetCursor ?? 0,
      plannedContent,
      selection?.selectedPlayer || null,
      excludedWords
    );
    if (challengeRound) {
      if (challengeRound.secretWord) {
        usedCountryWords = [...new Set([...usedCountryWords, challengeRound.secretWord])];
      }
      if (selection) targetCursors = selection.nextTargetCursors;
    } else if (christmasPlan) {
      challengeRound = { stage: 'result', resolvedPenaltySips: 0 };
    }
  } else if (challenge.targeting?.role) {
    const selection = selectTeamTargetPlayer({
      players,
      teamId,
      role: challenge.targeting.role,
      targetCursors,
      sessionId: current.sessionId,
    });
    challengeRound = getTargetedChallengeRound(
      challenge,
      players,
      selection?.targetCursor ?? 0,
      difficulty,
      selection?.selectedPlayer || null
    );
    if (challengeRound && selection) targetCursors = selection.nextTargetCursors;
  }

  const playedType = christmasPlan && challengeRound && challengeRound.stage !== 'result'
    ? challengeRound.activityKind || challenge.type
    : null;
  return {
    challenge,
    challengeId,
    challengeRound,
    challengeStopData: required ? stop : null,
    isRoadsideDuel,
    history: {
      usedMonumentIds,
      usedSizeRoundIds,
      usedPersonalQuestionIds,
      usedCountryWords,
      usedChallengeKeys,
      targetCursors,
      ...(playedType ? { playedChristmasTypesByTeam: {
        ...current.playedChristmasTypesByTeam, [teamId]: [...new Set([...playedChristmasTypes, playedType])],
      } } : {}),
      ...(required ? { playedBetaStopIdsByTeam: {
        ...(current.playedBetaStopIdsByTeam || {}), [teamId]: [...playedStopIds, required.stop.id],
      } } : {}),
    },
  };
};
