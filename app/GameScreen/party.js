/**
 * Party rules on top of the normal game: betting on the active team and one gift
 * per round. All functions are pure, so the host can run them in a transaction.
 */
import {
  COUNTRY_WORD_CHALLENGE_TYPE,
  GEO_GUESSR_CHALLENGE_ID,
  GEO_GUESSR_CHALLENGE_TYPE,
  getResolvedPenaltySips,
  PERSONAL_MATCH_CHALLENGE_TYPE,
  SIZE_IT_UP_CHALLENGE_TYPE,
} from './constants/challenges';
import { HIVE_MIND, PARTY_ACTIVITY_TYPE, SYNCHRONIZED_SIP, WEATHER_SIPS } from './constants/partyActivities';
import { QUIZ_CHALLENGE_TYPE } from './constants/quiz';
import { addDrinksByRule } from './drinkLedger';

export const BET_SIPS = [1, 2, 3];

// TODO(human): which titles decide who unwraps, and in which order? Each gift takes
// the next title. Kinds: 'thirsty' (most sips), 'unlucky' (last player who failed),
// 'hero' (last player who succeeded), 'gambler' (lost the last bet), 'lottery'.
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
  && gameplay.challengeRound.activityKind !== SYNCHRONIZED_SIP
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
    const active = teamPlayers(teamMembers, activeTeamId);
    const drinker = won
      ? active.find((player) => player.playerId === round.selectedPlayerId) || pickFrom(active, seed)
      : pickFrom(teamPlayers(teamMembers, teamId), seed);
    if (!drinker) return;
    teamProgress = addDrinksByRule({
      amount: bet.sips, rule: 'target', teamId: drinker.teamId, playerId: drinker.playerId, teamMembers, teamProgress,
    });
    if (!won) stats.gambler = drinker.playerId;
    bets.push({ teamId, won, name: drinker.name, sips: bet.sips });
  });

  return {
    teamProgress,
    party: { ...party, stats, settledTurn: gameplay.turnNumber, betResult: { turnNumber: gameplay.turnNumber, bets } },
  };
};

const describeGuess = ({ teamId, won }, getLabel) => `${getLabel(teamId)} gokte ${won ? 'juist' : 'fout'}`;

export const describeBet = (bet, getLabel) => `${describeGuess(bet, getLabel)}: ${bet.name} drinkt ${bet.sips}`;

// Same fallbacks as the challenge actions that hand out these drinks.
const DEFAULT_DRINK_RULES = {
  [COUNTRY_WORD_CHALLENGE_TYPE]: { success: 'teamExceptTarget', failure: 'target' },
  [PERSONAL_MATCH_CHALLENGE_TYPE]: { success: 'target', failure: 'teamExceptTarget' },
  [SIZE_IT_UP_CHALLENGE_TYPE]: { success: 'none', failure: 'wholeTeam' },
};

/** Arrows after a challenge: the penalty of the active team first, then every team that bet. */
export const getResultDrinks = ({ bets = [], challenge, difficulty, getLabel, teamId }) => {
  const outcome = getChallengeOutcome(challenge) ? 'success' : 'failure';
  const rule = challenge.type === PARTY_ACTIVITY_TYPE ? 'wholeTeam' : challenge.drinkRules?.[outcome] || DEFAULT_DRINK_RULES[challenge.type]?.[outcome] || 'none';
  const sips = challenge.activityKind === HIVE_MIND ? (challenge.hiveMisses || 0) : getResolvedPenaltySips(challenge, difficulty);
  const reason = challenge.activityKind === HIVE_MIND
    ? (sips === 1 ? '1 misser (al gedronken)' : `${sips} missers (al gedronken)`)
    : outcome === 'success' ? 'Opdracht gelukt' : 'Opdracht mislukt';
  const player = challenge.selectedPlayerName || 'Speler';
  const quizRecipientId = challenge.quizDrinkTeamId;
  const penalty = challenge.type === QUIZ_CHALLENGE_TYPE
    ? quizRecipientId && {
      teamId: quizRecipientId,
      name: `Heel ${getLabel(quizRecipientId)}`,
      reason: outcome === 'success' ? 'Slokken van de quiz' : 'Quizantwoord fout',
    }
    : {
    target: { name: getLabel(teamId), reason },
    teamExceptTarget: { name: getLabel(teamId), reason: `Iedereen behalve ${player}` },
    wholeTeam: { name: `Heel ${getLabel(teamId)}`, reason },
    // No team colour: this arrow is not for the active team.
    opponents: { teamId: null, name: 'Andere teams', reason },
  }[rule];

  return [
    ...(penalty && sips > 0 ? [{ key: 'penalty', teamId, sips, ...penalty }] : []),
    ...(challenge.weatherDistribution || []).map(({ playerId, name, sips: amount }) => ({
      key: playerId, teamId, name, sips: amount, reason: 'Slokken op temperatuur',
    })),
    ...bets.map((bet) => ({
      key: bet.teamId, teamId: bet.teamId, name: getLabel(bet.teamId), sips: bet.sips, reason: `Gokte ${bet.won ? 'juist' : 'fout'}`,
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
  if (!gameplay?.teamProgress) return undefined;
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
