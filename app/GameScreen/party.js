/**
 * Party rules on top of the normal game: betting on the active team and one gift
 * per round. All functions are pure, so the host can run them in a transaction.
 */
import { DRINK_BUTLER_KIND } from './constants/drinkButler';
import {
  COUNTRY_WORD_CHALLENGE_TYPE,
  GEO_GUESSR_CHALLENGE_ID,
  GEO_GUESSR_CHALLENGE_TYPE,
  getGeoGuessrTeamPenaltySips,
  getResolvedPenaltySips,
  PERSONAL_MATCH_CHALLENGE_TYPE,
  SIZE_IT_UP_CHALLENGE_TYPE,
} from './constants/challenges';
import { HIVE_MIND, PARTY_ACTIVITY_TYPE, SYNCHRONIZED_SIP, WEATHER_SIPS } from './constants/partyActivities';
import { QUIZ_CHALLENGE_TYPE } from './constants/quiz';
import { addDrinksByRule } from './drinkLedger';
import { t, tc } from '../shared/i18n/core';

export const BET_SIPS = [1, 2, 3];

// TODO(human): which titles decide who unwraps, and in which order? Each gift takes
// the next title. Kinds: 'thirsty' (most sips), 'unlucky' (last player who failed),
// 'hero' (last player who succeeded), 'gambler' (lost the last bet), 'lottery'.
// These Dutch texts are stored in the room; each device translates them with tc() when it shows them.
export const GIFT_TITLES = [
  { kind: 'thirsty', title: 'Grootste dorst', copy: 'De meeste slokken tot nu toe' },
  { kind: 'unlucky', title: 'Pechvogel', copy: 'Als laatste een opdracht verknald' },
  { kind: 'hero', title: 'Held van de ronde', copy: 'Als laatste een opdracht gehaald' },
  { kind: 'gambler', title: 'Gokverlies', copy: 'Als laatste verkeerd gegokt' },
  { kind: 'lottery', title: 'Loting', copy: 'Het lot heeft gesproken' },
];

const SUCCESS_RESULTS = new Set(['completed', 'passed', 'matched', 'guessed']);

export const getChallengeOutcome = (round) => (
  round?.stage === 'result' && round.result ? SUCCESS_RESULTS.has(round.result) : null
);

export const canBet = (gameplay, teamId) => Boolean(
  gameplay?.phase === 'challenge'
  && teamId
  && teamId !== gameplay.activeTeamId
  && gameplay.challengeRound
  && gameplay.challengeRound.stage !== 'result'
  && gameplay.challengeRound.activityKind !== WEATHER_SIPS
  // The Drink Butler outcome comes a round later, so there is nothing to bet on yet.
  && gameplay.challengeRound.kind !== DRINK_BUTLER_KIND
  && (gameplay.challengeRound.activityKind !== SYNCHRONIZED_SIP || gameplay.challengeRound.stage === 'ready')
  && (gameplay.challengeRound.activityKind !== HIVE_MIND
    || (gameplay.challengeRound.stage === 'playing' && !(gameplay.challengeRound.hiveMisses > 0)))
  && (gameplay.challengeRound.type !== QUIZ_CHALLENGE_TYPE || gameplay.challengeRound.stage === 'answering')
  && gameplay.challengeId !== GEO_GUESSR_CHALLENGE_ID
  && !String(gameplay.challengeId || '').startsWith('guess-the-place')
  && gameplay.challengeRound.type !== GEO_GUESSR_CHALLENGE_TYPE
  && gameplay.bets?.[teamId]?.turnNumber !== gameplay.turnNumber
);

export const placeBet = (gameplay, { teamId, success, sips, turnNumber = gameplay?.turnNumber }) => {
  if (!canBet(gameplay, teamId) || turnNumber !== gameplay.turnNumber || !BET_SIPS.includes(sips)) {
    return undefined;
  }
  return {
    ...gameplay,
    revision: (gameplay.revision || 0) + 1,
    bets: { ...(gameplay.bets || {}), [teamId]: { turnNumber: gameplay.turnNumber, success: Boolean(success), sips } },
  };
};

const hashOf = (seed) => [...String(seed)].reduce((total, character) => (total * 31 + character.charCodeAt(0)) >>> 0, 7);
const pickFrom = (list, seed) => list[hashOf(seed) % list.length] || null;
const teamPlayers = (teamMembers, teamId) => Object.entries(teamMembers?.[teamId] || {})
  .map(([playerId, player]) => ({ playerId, name: player.name, teamId }));
const allPlayers = (teamMembers) => ['team1', 'team2', 'team3']
  .flatMap((teamId) => teamPlayers(teamMembers, teamId));

const initialParty = (gameplay) => ({ turn: { number: gameplay.turnNumber || 1, teamId: gameplay.activeTeamId } });

export const settlePartyBets = (gameplay, teamMembers) => {
  if (gameplay?.phase !== 'challenge') return undefined;
  const { challengeRound: round } = gameplay;
  const party = gameplay.party || initialParty(gameplay);
  const success = getChallengeOutcome(round);
  if (success === null || party.settledTurn === gameplay.turnNumber) return undefined;

  const activeTeamId = gameplay.activeTeamId;
  const stats = { ...party.stats };
  if (round.selectedPlayerId) stats[success ? 'hero' : 'unlucky'] = round.selectedPlayerId;
  let teamProgress = gameplay.teamProgress;
  const bets = [];

  Object.entries(gameplay.bets || {}).forEach(([teamId, bet]) => {
    if (bet.turnNumber !== gameplay.turnNumber) return;
    const won = bet.success === success;
    const seed = `${gameplay.turnNumber}:${teamId}`;
    teamProgress = addDrinksByRule({
      amount: bet.sips, rule: 'wholeTeam', teamId: won ? activeTeamId : teamId, teamMembers, teamProgress,
    });
    // The whole team drinks; one player is drawn only for the gift title.
    const gambler = won ? null : pickFrom(teamPlayers(teamMembers, teamId), seed);
    if (gambler) stats.gambler = gambler.playerId;
    bets.push({ teamId, won, sips: bet.sips });
  });

  return {
    teamProgress,
    party: { ...party, stats, settledTurn: gameplay.turnNumber, betResult: { turnNumber: gameplay.turnNumber, bets } },
  };
};

// Same fallbacks as the challenge actions that hand out these drinks.
const DEFAULT_DRINK_RULES = {
  [COUNTRY_WORD_CHALLENGE_TYPE]: { success: 'teamExceptTarget', failure: 'target' },
  [PERSONAL_MATCH_CHALLENGE_TYPE]: { success: 'target', failure: 'teamExceptTarget' },
  [SIZE_IT_UP_CHALLENGE_TYPE]: { success: 'none', failure: 'wholeTeam' },
};

const isFinishedDuel = (challenge) => Boolean(
  challenge?.type === GEO_GUESSR_CHALLENGE_TYPE && challenge.stage === 'result' && challenge.guesses
);

/** The card first shows the map or the scale drawing, then the sign follows. */
export const revealsOnCard = (challenge) => (
  [GEO_GUESSR_CHALLENGE_TYPE, SIZE_IT_UP_CHALLENGE_TYPE].includes(challenge?.type)
);

const getAnswer = (challenge) => {
  if (challenge.type === COUNTRY_WORD_CHALLENGE_TYPE) {
    return challenge.secretWord && t('party.result.word', { word: tc(challenge.secretWord) });
  }
  if (challenge.type === PARTY_ACTIVITY_TYPE) {
    return challenge.activityWord && t('party.result.word', { word: tc(challenge.activityWord) });
  }
  if (challenge.type === QUIZ_CHALLENGE_TYPE) {
    const answer = challenge.quizOptions?.[challenge.quizCorrectIndex];
    return answer && t('party.result.answer', { answer: tc(answer) });
  }
  if (challenge.type === PERSONAL_MATCH_CHALLENGE_TYPE) {
    const options = challenge.personalQuestionOptions || [];
    const answer = options[challenge.selectedAnswerIndex];
    if (!answer) return null;
    const guess = options[challenge.teamGuessIndex];
    return getChallengeOutcome(challenge)
      ? t('party.result.answer', { answer: tc(answer) })
      : t('party.result.answerTeamChose', { answer: tc(answer), guess: guess ? tc(guess) : t('party.result.nothing') });
  }
  return null;
};

/** Text on the big result sign, or null while the challenge has no result. */
export const getResultVerdict = (challenge, getLabel) => {
  if (isFinishedDuel(challenge)) {
    const winners = challenge.winnerTeamIds || [];
    return {
      success: winners.length > 0,
      verdict: winners.length
        ? t('party.result.teamsWin', { count: winners.length, teams: winners.map(getLabel).join(' & ') })
        : t('party.result.nobodyWins'),
      detail: [challenge.monumentName, challenge.monumentCity].filter(Boolean).map(tc).join(', ') || null,
      winnerTeamId: winners[0] || null,
    };
  }
  const success = getChallengeOutcome(challenge);
  if (success === null) return null;
  if (challenge.type === QUIZ_CHALLENGE_TYPE) {
    return {
      success,
      verdict: t(success ? 'challenge.quiz.correct' : 'challenge.quiz.wrong'),
      detail: getAnswer(challenge) || null,
    };
  }
  if (challenge.activityKind === WEATHER_SIPS) {
    return {
      success,
      verdict: challenge.weatherUnavailable ? t('party.result.noWeather') : `${challenge.celsius} °C`,
      detail: tc(challenge.weatherLocation?.city) || null,
    };
  }
  return { success, verdict: t(success ? 'party.result.success' : 'party.result.failure'), detail: getAnswer(challenge) || null };
};

/** Arrows after a challenge: who did it large, below it one short line with what happened and who drinks. */
export const getResultDrinks = ({ bets = [], challenge, difficulty, getLabel, teamId }) => {
  if (isFinishedDuel(challenge)) {
    return Object.entries(challenge.guesses)
      .filter(([id]) => !(challenge.winnerTeamIds || []).includes(id))
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([id, guess]) => ({
        key: id,
        teamId: id,
        name: getLabel(id),
        sips: getGeoGuessrTeamPenaltySips({ guess, isWinner: false }),
        reason: t('party.drinks.duelMiss', { distance: guess.distanceKm, team: getLabel(id) }),
      }))
      .filter(({ sips }) => sips > 0);
  }
  // Sips are for a whole team, so the name of the team says enough.
  const describeTeam = (id) => t('party.drinks.teamDrinks', { team: getLabel(id) });
  const outcome = getChallengeOutcome(challenge) ? 'success' : 'failure';
  const rule = challenge.type === PARTY_ACTIVITY_TYPE ? 'wholeTeam' : challenge.drinkRules?.[outcome] || DEFAULT_DRINK_RULES[challenge.type]?.[outcome] || 'none';
  const isHiveMind = challenge.activityKind === HIVE_MIND;
  const isSynchronizedSip = challenge.activityKind === SYNCHRONIZED_SIP;
  const sips = isHiveMind
    ? (challenge.hiveMisses || 0)
    : isSynchronizedSip
      ? 1
      : getResolvedPenaltySips(challenge, difficulty);
  const isQuiz = challenge.type === QUIZ_CHALLENGE_TYPE;
  const penaltyTeamId = isQuiz ? challenge.quizDrinkTeamId : teamId;
  const drinker = isQuiz
    ? penaltyTeamId && describeTeam(penaltyTeamId)
    : {
      // Party sips are never for one player, so every rule about teammates names the team.
      target: describeTeam(teamId),
      teamExceptTarget: describeTeam(teamId),
      wholeTeam: describeTeam(teamId),
      opponents: t('party.drinks.opponentsDrink'),
    }[rule];
  // Hive Mind sips are taken at every miss; Synchroon-Slok's first sip was already taken during the round.
  const reason = isHiveMind
    ? t('party.drinks.hiveMisses', { count: sips })
    : isSynchronizedSip
      ? (outcome === 'success'
        ? t('party.drinks.syncTaken')
        : t('party.drinks.syncExtra', { team: getLabel(teamId) }))
      : t('party.drinks.reason', { event: t(outcome === 'success' ? 'party.drinks.success' : 'party.drinks.failure'), drinker });

  return [
    ...(drinker && sips > 0 ? [{ key: 'penalty', teamId: penaltyTeamId, name: getLabel(penaltyTeamId), sips, reason }] : []),
    ...(challenge.weatherSips > 0 ? [{
      key: 'weather', teamId, name: getLabel(teamId), sips: challenge.weatherSips,
      reason: t('party.drinks.weatherShare', { celsius: challenge.celsius }),
    }] : []),
    ...bets.map((bet) => ({
      key: bet.teamId,
      teamId: bet.teamId,
      name: getLabel(bet.teamId),
      sips: bet.sips,
      reason: t(bet.won ? 'party.drinks.betRight' : 'party.drinks.betWrong', { team: getLabel(bet.won ? teamId : bet.teamId) }),
    })),
  ];
};

export const pickGift = ({ gameplay, teamMembers, party }) => {
  const gifted = new Set(party.gifted || []);
  const open = allPlayers(teamMembers).filter((player) => !gifted.has(player.playerId));
  if (!open.length) return null;
  const number = gifted.size + 1;
  const seed = `${gameplay.sessionId}:${number}`;
  const { kind, title, copy } = GIFT_TITLES[(number - 1) % GIFT_TITLES.length];
  const sips = (player) => Number(gameplay.teamProgress?.[player.teamId]?.playerDrinks?.[player.playerId]?.drinks) || 0;
  const most = Math.max(...open.map(sips));
  const candidates = kind === 'thirsty'
    ? open.filter((player) => sips(player) === most && most > 0)
    : open.filter((player) => player.playerId === party.stats?.[kind]);
  const winner = pickFrom(candidates.length ? candidates : open, seed);
  // A title nobody can claim falls back to the draw.
  const label = candidates.length || kind === 'lottery'
    ? { title, copy }
    : { title: 'Loting', copy: 'Het lot heeft gesproken' };
  return { number, ...label, playerId: winner.playerId, playerName: winner.name, teamId: winner.teamId };
};

const openGift = (gameplay, teamMembers, party) => {
  const gift = pickGift({ gameplay, teamMembers, party });
  return gift ? { ...party, gift, gifted: [...(party.gifted || []), gift.playerId] } : party;
};

/** One host step: settle bets, or close a round with a gift. Returns undefined when idle. */
export const stepParty = (gameplay, teamMembers) => {
  if (!gameplay?.teamProgress || gameplay.phase === 'starterRoll') return undefined;
  const party = gameplay.party || initialParty(gameplay);
  const next = (changes) => ({ ...gameplay, ...changes, revision: (gameplay.revision || 0) + 1 });

  const settled = settlePartyBets(gameplay, teamMembers);
  if (settled) return next(settled);
  if (!gameplay.party) return next({ party });
  if (party.gift) return undefined;

  if (gameplay.phase === 'done') {
    const closed = openGift(gameplay, teamMembers, party);
    return closed === party ? undefined : next({ party: closed });
  }

  if ((gameplay.turnNumber || 1) > party.turn.number) {
    const played = [...(party.played || []), party.turn.teamId];
    const turn = { number: gameplay.turnNumber, teamId: gameplay.activeTeamId };
    // The round is over once the next team has already had its go.
    const roundOver = played.includes(gameplay.activeTeamId);
    const counted = { ...party, turn, played: roundOver ? [] : played };
    const bets = Object.fromEntries(Object.entries(gameplay.bets || {})
      .filter(([, bet]) => bet.turnNumber === turn.number));
    return next({ bets, party: roundOver ? openGift(gameplay, teamMembers, counted) : counted });
  }
  return undefined;
};

export const closeGift = (gameplay, number) => (
  gameplay?.party?.gift?.number === number
    ? { ...gameplay, revision: (gameplay.revision || 0) + 1, party: { ...gameplay.party, gift: null } }
    : undefined
);

/** The host screen has shown the rules and the route; the first team may roll. */
export const finishIntro = (gameplay) => (
  gameplay && !gameplay.introDone
    ? { ...gameplay, revision: (gameplay.revision || 0) + 1, introDone: true }
    : undefined
);

/** Starts the countdown of the current card, once per turn. */
export const startCardTimer = (gameplay) => (
  gameplay?.phase === 'challenge' && gameplay.cardTimer !== gameplay.turnNumber
    ? { ...gameplay, revision: (gameplay.revision || 0) + 1, cardTimer: gameplay.turnNumber }
    : undefined
);

/** Advances a finished special card to the ResultSign for every screen. */
export const showResultSignForTurn = (gameplay) => (
  gameplay?.phase === 'challenge'
    && gameplay.challengeRound?.stage === 'result'
    && gameplay.resultSignTurn !== gameplay.turnNumber
    ? { ...gameplay, revision: (gameplay.revision || 0) + 1, resultSignTurn: gameplay.turnNumber }
    : undefined
);
