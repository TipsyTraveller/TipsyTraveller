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
  getTargetCursorKey,
  getTargetedChallengeRound,
  PERSONAL_MATCH_CHALLENGE_TYPE,
  resolvePenaltySips,
  SIZE_IT_UP_CHALLENGE_TYPE,
} from './constants/challenges';
import { getBetaLandingPlan, getBetaRequiredLanding } from './betaPlannedContent';
import { CHRISTMAS_EVENT_ID, withPartyRules } from './constants/christmasEvent';
import { QUIZ_CHALLENGE_TYPE } from './constants/quiz';
import { CHARADES, PARTY_ACTIVITY_TYPE } from './constants/partyActivities';
import { createPartyActivityRound } from './partyActivity';
import { DRINK_BUTLER_CHALLENGE, DRINK_BUTLER_ID, getButlerLanding, isMidGameStop, isPartyButlerTurn } from './drinkButler';
import { createQuizRound } from './quizRound';
import { isPartyEvent, toPlannedRoundContent } from './plannedScenario';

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
  const landingStop = isPartyEvent(betaScenario) && routeStops[stopIndex]
    ? { ...routeStops[stopIndex], challenges: routeStops[stopIndex].challenges.filter((item) => item.type || item.targeting?.role).map(withPartyRules) }
    : routeStops[stopIndex];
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
  const christmasPlan = betaScenario?.eventId === CHRISTMAS_EVENT_ID
    ? betaScenario.stops?.[stop?.id]?.[teamId]
    : null;
  const challengeId = christmasPlan?.challengeId || getChallengeIdForStop(stop, actionId, {
    teamPlayerCount: players.length,
    forceType: isRoadsideDuel ? GEO_GUESSR_CHALLENGE_TYPE : null,
    usedChallengeKeys: current.usedChallengeKeys,
    plannedChallengeId: landingPlan.plannedChallengeId,
  });
  const challenge = {
    ...getChallengeForStop(required || isPartyEvent(betaScenario) ? 0 : stopIndex, required || isPartyEvent(betaScenario) ? [stop] : routeStops, challengeId),
    stopIndex,
    ...(required ? { betaSourceStopId: required.stop.id } : {}),
  };
  const butler = required || isRoadsideDuel ? null : getButlerLanding({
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
        usedChallengeKeys: current.usedChallengeKeys || [],
        targetCursors: { ...(current.targetCursors || {}) },
        butlerTasks: { ...(current.butlerTasks || {}), [teamId]: butler.task },
        butlerPlayed: true,
      },
    };
  }
  const plannedContent = christmasPlan
    ? toPlannedRoundContent(christmasPlan.fixedContent)
    : landingPlan.getContent(challengeId);
  let challengeRound = null;
  let usedMonumentIds = Array.isArray(current.usedMonumentIds) ? current.usedMonumentIds : [];
  let usedSizeRoundIds = Array.isArray(current.usedSizeRoundIds) ? current.usedSizeRoundIds : [];
  let usedPersonalQuestionIds = Array.isArray(current.usedPersonalQuestionIds)
    ? current.usedPersonalQuestionIds
    : [];
  const challengeKey = getChallengeKey(required?.stop || stop, challengeId);
  const usedChallengeKeys = challengeKey
    ? [...new Set([...(current.usedChallengeKeys || []), challengeKey])]
    : (current.usedChallengeKeys || []);
  const targetCursors = { ...(current.targetCursors || {}) };

  if (challenge.type === QUIZ_CHALLENGE_TYPE && plannedContent?.type === QUIZ_CHALLENGE_TYPE) {
    challengeRound = createQuizRound(challenge, plannedContent, actionId);
  } else if (challenge.type === PARTY_ACTIVITY_TYPE && plannedContent?.type === PARTY_ACTIVITY_TYPE) {
    const cursorKey = getTargetCursorKey(teamId, 'performer');
    const cursor = Number(targetCursors[cursorKey]) || 0;
    const performer = players[cursor % players.length];
    challengeRound = createPartyActivityRound(challenge, plannedContent, actionId, performer, {
      teamMembers, teamIds: requiredTeamIds, teamId,
    });
    if (plannedContent.kind === CHARADES && performer) targetCursors[cursorKey] = cursor + 1;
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
      reservedMonumentIds: landingPlan.reservedMonumentIds,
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
      plannedContent,
    });
    if (sizeData) {
      challengeRound = sizeData.round;
      usedSizeRoundIds = sizeData.nextUsedRoundIds;
    }
  } else if (challenge.type === PERSONAL_MATCH_CHALLENGE_TYPE) {
    const cursorKey = getTargetCursorKey(teamId, 'respondent');
    const personalData = getPersonalMatchRound({
      challenge,
      difficulty,
      players,
      seed: actionId,
      targetCursor: targetCursors[cursorKey],
      timerPace,
      usedQuestionIds: usedPersonalQuestionIds,
      plannedContent,
    });
    if (personalData) {
      challengeRound = personalData.round;
      usedPersonalQuestionIds = personalData.nextUsedQuestionIds;
      targetCursors[cursorKey] = (Number(targetCursors[cursorKey]) || 0) + 1;
    } else {
      // Christmas assignments can require this minigame even for a one-player team.
      // A result without an outcome lets the team advance without settling bets.
      challengeRound = { stage: 'result', resolvedPenaltySips: 0 };
    }
  } else if (challenge.type === COUNTRY_WORD_CHALLENGE_TYPE) {
    const cursorKey = getTargetCursorKey(teamId, 'describer');
    challengeRound = getCountryWordRound(
      challenge,
      players,
      actionId,
      difficulty,
      timerPace,
      targetCursors[cursorKey],
      plannedContent
    );
    if (challengeRound) targetCursors[cursorKey] = (Number(targetCursors[cursorKey]) || 0) + 1;
    else if (christmasPlan) challengeRound = { stage: 'result', resolvedPenaltySips: 0 };
  } else if (challenge.targeting?.role) {
    const cursorKey = getTargetCursorKey(teamId, challenge.targeting.role);
    challengeRound = getTargetedChallengeRound(
      challenge,
      players,
      targetCursors[cursorKey],
      difficulty
    );
    if (challengeRound) targetCursors[cursorKey] = (Number(targetCursors[cursorKey]) || 0) + 1;
  }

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
      usedChallengeKeys,
      targetCursors,
      ...(required ? { playedBetaStopIdsByTeam: {
        ...(current.playedBetaStopIdsByTeam || {}), [teamId]: [...playedStopIds, required.stop.id],
      } } : {}),
    },
  };
};
