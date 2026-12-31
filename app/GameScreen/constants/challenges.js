export const COUNTRY_FLAGS = {
  Albania: { stripes: ['#E41E20', '#111111', '#E41E20'] },
  Andorra: { stripes: ['#10069F', '#FEDD00', '#D50032'] },
  Armenia: { stripes: ['#D90012', '#0033A0', '#F2A800'] },
  Austria: { stripes: ['#ED2939', '#FFFFFF', '#ED2939'] },
  Azerbaijan: { stripes: ['#00B5E2', '#EF3340', '#509E2F'] },
  Belarus: { stripes: ['#D22730', '#00AF66', '#FFFFFF'] },
  'Bosnia and Herzegovina': { stripes: ['#002395', '#FECB00', '#FFFFFF'] },
  Bulgaria: { stripes: ['#FFFFFF', '#00966E', '#D62612'] },
  Croatia: { stripes: ['#FF0000', '#FFFFFF', '#171796'] },
  Cyprus: { stripes: ['#FFFFFF', '#D57800', '#4E5B31'] },
  Czechia: { stripes: ['#FFFFFF', '#D7141A', '#11457E'] },
  Denmark: { stripes: ['#C8102E', '#FFFFFF', '#C8102E'] },
  Estonia: { stripes: ['#4891D9', '#222222', '#FFFFFF'] },
  Finland: { stripes: ['#FFFFFF', '#003580', '#FFFFFF'] },
  France: {
    layout: 'vertical',
    stripes: ['#0055A4', '#FFFFFF', '#EF4135'],
    banner: ['#0055A4', '#FFFFFF', '#EF4135'],
  },
  Spain: {
    layout: 'horizontal',
    stripes: ['#C60B1E', '#FFC400', '#C60B1E'],
    stripeWeights: [1, 1.8, 1],
    banner: ['#C60B1E', '#FFC400', '#C60B1E'],
  },
  Portugal: {
    layout: 'portugal',
    stripes: ['#006600', '#DA291C'],
    stripeWeights: [1.1, 1.7],
    emblemColor: '#FFD700',
    banner: ['#006600', '#FFD700', '#DA291C'],
  },
  Georgia: { stripes: ['#FFFFFF', '#FF0000', '#FFFFFF'] },
  Greece: { stripes: ['#0D5EAF', '#FFFFFF', '#0D5EAF'] },
  Hungary: { stripes: ['#CE2939', '#FFFFFF', '#477050'] },
  Iceland: { stripes: ['#02529C', '#FFFFFF', '#DC1E35'] },
  Ireland: { stripes: ['#169B62', '#FFFFFF', '#FF883E'] },
  Italy: {
    layout: 'vertical',
    stripes: ['#009246', '#FFFFFF', '#CE2B37'],
    banner: ['#009246', '#FFFFFF', '#CE2B37'],
  },
  Kazakhstan: { stripes: ['#00AFCA', '#FEC50C', '#00AFCA'] },
  Kosovo: { stripes: ['#244AA5', '#D0A650', '#FFFFFF'] },
  Latvia: { stripes: ['#9E3039', '#FFFFFF', '#9E3039'], stripeWeights: [2, 1, 2] },
  Liechtenstein: { stripes: ['#002B7F', '#CE1126', '#FFD83D'] },
  Lithuania: { stripes: ['#FDB913', '#006A44', '#C1272D'] },
  Luxembourg: { stripes: ['#EF3340', '#FFFFFF', '#00A3E0'] },
  Malta: { stripes: ['#FFFFFF', '#CF142B'] },
  Moldova: { stripes: ['#0046AE', '#FFD200', '#CC092F'] },
  Monaco: { stripes: ['#CE1126', '#FFFFFF'] },
  Montenegro: { stripes: ['#D3AE3B', '#C40308', '#D3AE3B'] },
  Netherlands: { stripes: ['#AE1C28', '#FFFFFF', '#21468B'] },
  'North Macedonia': { stripes: ['#D20000', '#FFE600', '#D20000'] },
  Norway: { stripes: ['#BA0C2F', '#FFFFFF', '#00205B'] },
  Poland: { stripes: ['#FFFFFF', '#DC143C'] },
  Germany: {
    layout: 'horizontal',
    stripes: ['#222222', '#DD0000', '#FFCE00'],
    banner: ['#222222', '#DD0000', '#FFCE00'],
  },
  Romania: { stripes: ['#002B7F', '#FCD116', '#CE1126'] },
  Russia: { stripes: ['#FFFFFF', '#0039A6', '#D52B1E'] },
  'San Marino': { stripes: ['#FFFFFF', '#5EB6E4'] },
  Serbia: { stripes: ['#C6363C', '#0C4076', '#FFFFFF'] },
  Slovakia: { stripes: ['#FFFFFF', '#0B4EA2', '#EE1C25'] },
  Slovenia: { stripes: ['#FFFFFF', '#005DA4', '#ED1C24'] },
  Belgium: {
    layout: 'vertical',
    stripes: ['#222222', '#FDDA24', '#EF3340'],
    banner: ['#222222', '#FDDA24', '#EF3340'],
  },
  Sweden: { stripes: ['#006AA7', '#FECC02', '#006AA7'] },
  Switzerland: { stripes: ['#DA291C', '#FFFFFF', '#DA291C'] },
  Turkey: { stripes: ['#E30A17', '#FFFFFF', '#E30A17'] },
  Ukraine: { stripes: ['#0057B7', '#FFD700'] },
  'United Kingdom': { stripes: ['#012169', '#FFFFFF', '#C8102E'] },
  'Vatican City': { stripes: ['#FFE000', '#FFFFFF'] },
  Europe: {
    layout: 'horizontal',
    stripes: ['#003399', '#FFCC00', '#003399'],
    banner: ['#003399', '#FFCC00', '#003399'],
  },
};

export const getCountryFlag = (country) => (
  COUNTRY_FLAGS[country] || COUNTRY_FLAGS.Europe
);

const CHALLENGES_BY_STOP = {
  1: {
    country: 'France',
    title: 'Cafe Charades',
    prompt: 'Act out ordering the fanciest drink in Paris without using words.',
    penalty: 'If your team cannot guess it in 20 seconds, take 1 sip.',
    penaltySips: 1,
    accent: '#d71920',
  },
  2: {
    country: 'Spain',
    title: 'Tapas Tempo',
    prompt: 'Name three tapas dishes before the other team counts down from five.',
    penalty: 'Miss one? Tell a travel story or take 1 sip.',
    penaltySips: 1,
    accent: '#f2c94c',
  },
  3: {
    country: 'Portugal',
    title: 'Fado Face-Off',
    prompt: 'Give your most dramatic 5-second performance about missing the last train.',
    penalty: 'No drama, no glory: take 1 sip.',
    penaltySips: 1,
    accent: '#27ae60',
  },
  4: {
    country: 'Spain',
    title: 'Flamenco Freeze',
    prompt: 'Strike a flamenco pose. Your team must copy it perfectly.',
    penalty: 'Worst pose takes 1 sip.',
    penaltySips: 1,
    accent: '#eb5757',
  },
  5: {
    country: 'Italy',
    title: 'Pasta Pitch',
    prompt: 'Invent a pasta dish and sell it like a luxury commercial.',
    penalty: 'If nobody would order it, take 1 sip.',
    penaltySips: 1,
    accent: '#2f80ed',
  },
  6: {
    country: 'Germany',
    title: 'Autobahn Answers',
    prompt: 'Name two German cities and one German food before time runs out.',
    penalty: 'If you stall, take 1 sip.',
    penaltySips: 1,
    accent: '#f2994a',
  },
  7: {
    country: 'Belgium',
    title: 'Trappist Toast',
    prompt: 'Make a grand toast to the whole table in your best royal voice.',
    penalty: 'If the toast gets no applause, take 1 sip.',
    penaltySips: 1,
    accent: '#1ba39c',
  },
};

const DEFAULT_CHALLENGE = {
  country: 'Europe',
  title: 'Border Check',
  prompt: 'Tell the table where your team is travelling next and why.',
  penalty: 'If the story is boring, take 1 sip.',
  penaltySips: 1,
  accent: '#1ba39c',
};

// Ticket presentation per default stop id: the two-letter country code, the
// destination city, and the landmark drawn in `CityLandmark`. Stops without an
// entry (for example custom stops) simply render without a landmark.
const STOP_VISUALS = {
  'united-kingdom': { code: 'GB', city: 'London', landmark: 'london' },
  france: { code: 'FR', city: 'Paris', landmark: 'paris' },
  spain: { code: 'ES', city: 'Madrid', landmark: 'madrid' },
  'spain-north': { code: 'ES', city: 'Madrid', landmark: 'madrid' },
  portugal: { code: 'PT', city: 'Lisbon', landmark: 'lisbon' },
  'spain-south': { code: 'ES', city: 'Sevilla', landmark: 'sevilla' },
  italy: { code: 'IT', city: 'Rome', landmark: 'rome' },
  germany: { code: 'DE', city: 'Berlin', landmark: 'berlin' },
  belgium: { code: 'BE', city: 'Brussels', landmark: 'brussels' },
  'belgium-finish': { code: 'BE', city: 'Brussels', landmark: 'brussels' },
  iceland: { code: 'IS', city: 'Reykjavik', landmark: 'reykjavik' },
  ireland: { code: 'IE', city: 'Dublin', landmark: 'dublin' },
  andorra: { code: 'AD', city: 'Andorra la Vella', landmark: 'andorra' },
  monaco: { code: 'MC', city: 'Monaco', landmark: 'monaco' },
  slovenia: { code: 'SI', city: 'Ljubljana', landmark: 'ljubljana' },
  liechtenstein: { code: 'LI', city: 'Vaduz', landmark: 'vaduz' },
  luxembourg: { code: 'LU', city: 'Luxembourg City', landmark: 'luxembourg' },
  netherlands: { code: 'NL', city: 'Amsterdam', landmark: 'amsterdam' },
  denmark: { code: 'DK', city: 'Copenhagen', landmark: 'copenhagen' },
  norway: { code: 'NO', city: 'Oslo', landmark: 'oslo' },
  sweden: { code: 'SE', city: 'Stockholm', landmark: 'dalahorse' },
  finland: { code: 'FI', city: 'Helsinki', landmark: 'helsinki' },
  estonia: { code: 'EE', city: 'Tallinn', landmark: 'tallinn' },
  latvia: { code: 'LV', city: 'Riga', landmark: 'riga' },
  belarus: { code: 'BY', city: 'Minsk', landmark: 'minsk' },
  ukraine: { code: 'UA', city: 'Kyiv', landmark: 'kyiv' },
  moldova: { code: 'MD', city: 'Chisinau', landmark: 'chisinau' },
  romania: { code: 'RO', city: 'Bucharest', landmark: 'bucharest' },
  bulgaria: { code: 'BG', city: 'Sofia', landmark: 'sofia' },
  albania: { code: 'AL', city: 'Tirana', landmark: 'tirana' },
  greece: { code: 'GR', city: 'Athens', landmark: 'athens' },
};

export const MAX_PENALTY_SIPS = 9;

export const DIFFICULTY_MULTIPLIERS = {
  easy: 1,
  medium: 2,
  hard: 3,
  lethal: 3,
};

export const getDifficultyMultiplier = (difficulty) => (
  DIFFICULTY_MULTIPLIERS[String(difficulty || '').toLowerCase()] || 1
);

export const resolvePenaltySips = (basePenaltySips, difficulty = 'easy') => {
  const base = Number(basePenaltySips);
  if (!Number.isFinite(base)) return 0;
  return Math.min(
    Math.max(0, Math.round(base)) * getDifficultyMultiplier(difficulty),
    MAX_PENALTY_SIPS
  );
};

export const getResolvedPenaltySips = (challenge, difficulty = 'easy') => {
  if (Number.isFinite(Number(challenge?.resolvedPenaltySips))) {
    return Math.min(MAX_PENALTY_SIPS, Math.max(0, Math.round(Number(challenge.resolvedPenaltySips))));
  }
  return resolvePenaltySips(challenge?.penaltySips, difficulty);
};

// Short badge for the resolved numeric penalty unless a challenge uses a custom tag.
export const getPenaltyTag = (challenge, difficulty = 'easy') => {
  if (challenge.penaltyTag) return tc(challenge.penaltyTag);
  const sips = getResolvedPenaltySips(challenge, difficulty);
  return t('challenge.units.sipsCaps', { count: sips });
};

// Optional timer chip, taken from the first "N seconds" in the challenge text.
// The untranslated card text is parsed, so pass the source challenge.
export const getChallengeTimer = (challenge) => {
  if (Number.isFinite(Number(challenge.durationSeconds))) {
    return t('challenge.units.seconds', { seconds: Number(challenge.durationSeconds) });
  }
  const match = `${challenge.prompt ?? ''} ${challenge.penalty ?? ''}`.match(/(\d+)\s*-?\s*seconds?/i);
  return match ? t('challenge.units.seconds', { seconds: match[1] }) : null;
};

import { t, tc } from '../../shared/i18n/core';
import {
  DEFAULT_MONUMENT_POOL,
  GEO_GUESSR_CHALLENGE_ID,
  GEO_GUESSR_CHALLENGE_TYPE,
  GEO_GUESSR_MAX_PENALTY_SIPS,
  GEO_GUESSR_MIN_PENALTY_SIPS,
  GEO_GUESSR_PENALTY_THRESHOLDS_KM,
  GEO_GUESSR_PHOTO_SECONDS,
  GEO_GUESSR_PIN_SECONDS,
  GEO_GUESSR_SUCCESS_POINTS,
  getGeoGuessrPenaltySips,
  getGeoGuessrTeamPenaltySips,
  selectMonumentFromPool,
} from './monumentPool.js';
import { getTeamPlayers } from '../drinkLedger';
import { DRINK_BUTLER_CHALLENGE, DRINK_BUTLER_ID } from './drinkButler';
import {
  HIVE_MIND_CHALLENGE,
  HIVE_MIND_CHALLENGE_ID,
  HIVE_MIND_FALLBACK_CHALLENGE,
  HIVE_MIND_FALLBACK_CHALLENGE_ID,
} from './partyActivities';
import { resolveTimerSeconds } from './roomRules';
import {
  selectSizeItUpRound,
  SIZE_IT_UP_ACCURACY_THRESHOLD_PERCENT,
  SIZE_IT_UP_CHALLENGE_ID,
  SIZE_IT_UP_CHALLENGE_TYPE,
  SIZE_IT_UP_DURATION_SECONDS,
  SIZE_IT_UP_POOL_VERSION,
  SIZE_IT_UP_ROUNDS,
} from './sizeItUp';
import {
  PERSONAL_MATCH_CHALLENGE_ID,
  PERSONAL_MATCH_CHALLENGE_TYPE,
  PERSONAL_MATCH_DURATION_SECONDS,
  PERSONAL_MATCH_POOL_VERSION,
  PERSONAL_MATCH_SUCCESS_POINTS,
  selectPersonalMatchQuestion,
} from './personalMatch';

export {
  GEO_GUESSR_CHALLENGE_ID,
  GEO_GUESSR_CHALLENGE_TYPE,
  GEO_GUESSR_MAX_PENALTY_SIPS,
  GEO_GUESSR_MIN_PENALTY_SIPS,
  GEO_GUESSR_PENALTY_THRESHOLDS_KM,
  GEO_GUESSR_PHOTO_SECONDS,
  GEO_GUESSR_PIN_SECONDS,
  GEO_GUESSR_SUCCESS_POINTS,
  getGeoGuessrPenaltySips,
  getGeoGuessrTeamPenaltySips,
  SIZE_IT_UP_ACCURACY_THRESHOLD_PERCENT,
  SIZE_IT_UP_CHALLENGE_ID,
  SIZE_IT_UP_CHALLENGE_TYPE,
  SIZE_IT_UP_DURATION_SECONDS,
  SIZE_IT_UP_POOL_VERSION,
  PERSONAL_MATCH_CHALLENGE_ID,
  PERSONAL_MATCH_CHALLENGE_TYPE,
  PERSONAL_MATCH_DURATION_SECONDS,
  PERSONAL_MATCH_POOL_VERSION,
  PERSONAL_MATCH_SUCCESS_POINTS,
};

export const COUNTRY_WORD_CHALLENGE_TYPE = 'countryWordGuess';
export const COUNTRY_WORD_EXPLANATION_SECONDS = 15;
export const CHALLENGE_TARGET_ROLES = ['describer', 'performer', 'judge', 'captain', 'respondent'];
export const CHALLENGE_DRINK_RECIPIENTS = [
  'target',
  'teamExceptTarget',
  'wholeTeam',
  'opponents',
  'none',
];

const hashSeed = (seed) => String(seed).split('').reduce((total, character) => (
  ((total * 31) + character.charCodeAt(0)) >>> 0
), 0);

export { getTeamPlayers };

export const isBotOnlyTeam = (teamMembers, teamId) => {
  const players = getTeamPlayers(teamMembers, teamId);
  if (!players.length) return false;
  return players.every((player) => (
    !player.deviceID
    || String(player.deviceID).startsWith('bot-')
    || String(player.deviceID).startsWith('dev-bot-')
    || String(player.deviceID).startsWith('local-')
  ));
};

/**
 * Returns true when the active team lands on a stop already occupied by another
 * team, or passes over (kickflips) another parked team along their move.
 */
export const didTriggerRoadsideDuel = ({ fromLeg = 0, targetLeg = 0, teamId, teamProgress = {} }) => {
  if (targetLeg <= 0) return false;
  return Object.entries(teamProgress || {}).some(([otherTeamId, progress]) => {
    if (!otherTeamId.startsWith('team') || otherTeamId === teamId || progress?.isDone) {
      return false;
    }
    const otherLeg = Number(progress?.currentLeg) || 0;
    if (otherLeg <= 0) return false;
    return otherLeg === targetLeg || (otherLeg > fromLeg && otherLeg < targetLeg);
  });
};

export const getChallengeIdForStop = (
  stop,
  seed = '',
  {
    teamPlayerCount = 0,
    forceType = null,
    usedChallengeKeys = [],
    // Beta scenarios fix the challenge per stop. A special event (forceType) still wins,
    // and used-challenge history must never replace an assignment for a later team.
    plannedChallengeId = null,
  } = {}
) => {
  const challenges = Array.isArray(stop?.challenges)
    ? stop.challenges
    : Object.values(stop?.challenges || {});
  if (forceType) {
    const forced = challenges.find((challenge) => challenge?.type === forceType
      && teamPlayerCount >= (Number(challenge.minPlayers) || (
        challenge.type === COUNTRY_WORD_CHALLENGE_TYPE ? 2 : 1
      )));
    if (forced?.id) return forced.id;
  }
  if (plannedChallengeId) {
    const planned = challenges.find((challenge) => challenge?.id === plannedChallengeId);
    const requiredPlayers = Number(planned?.minPlayers) || (
      planned?.type === COUNTRY_WORD_CHALLENGE_TYPE ? 2 : 1
    );
    if (planned && teamPlayerCount >= requiredPlayers) return planned.id;
  }
  const used = new Set(Array.isArray(usedChallengeKeys) ? usedChallengeKeys : []);
  const eligibleChallenges = challenges.filter((challenge) => (
    teamPlayerCount >= (Number(challenge?.minPlayers) || (
      challenge?.type === COUNTRY_WORD_CHALLENGE_TYPE ? 2 : 1
    ))
    && !used.has(`${stop?.id}:${challenge?.id}`)
  ));
  if (!eligibleChallenges.length) return null;
  const hash = hashSeed(seed);
  return eligibleChallenges[hash % eligibleChallenges.length]?.id || eligibleChallenges[0]?.id || null;
};

export const getChallengeKey = (stop, challengeId) => (
  stop?.id && challengeId ? `${stop.id}:${challengeId}` : null
);

export const getTargetCursorKey = (teamId, role = 'performer') => `${teamId}:${role}`;

const hashString = (value) => {
  let hash = 2166136261;
  const text = String(value);
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const shuffleWithSeed = (items, seed, moveEveryItem = false) => {
  const ordered = [...items];
  if (!seed || ordered.length < 2) return ordered;
  let state = hashString(seed) || 1;
  for (let index = ordered.length - 1; index > 0; index -= 1) {
    state = (state + 0x6D2B79F5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    const rand = ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    const swapIndex = Math.floor(rand * (moveEveryItem ? index : index + 1));
    [ordered[index], ordered[swapIndex]] = [ordered[swapIndex], ordered[index]];
  }
  return ordered;
};

const sanitizeCursorKeySegment = (value, fallback = 'performer') => (
  String(value || fallback).replace(/[.$#[\]/]/g, '_')
);

const readTeamTargetState = (targetCursors, teamId) => {
  const existing = targetCursors?.[teamId];
  if (existing && typeof existing === 'object') {
    return {
      count: Math.max(0, Math.round(Number(existing.count) || 0)),
      lastPlayerId: typeof existing.lastPlayerId === 'string' ? existing.lastPlayerId : null,
      counts: existing.counts && typeof existing.counts === 'object' ? existing.counts : {},
      byRole: existing.byRole && typeof existing.byRole === 'object' ? existing.byRole : {},
    };
  }
  // Compatibility for older rooms that stored numeric `${teamId}:${role}` cursors.
  const prefix = `${teamId}:`;
  const legacyCount = Object.entries(targetCursors || {}).reduce((total, [key, value]) => (
    key.startsWith(prefix) ? total + Math.max(0, Math.round(Number(value) || 0)) : total
  ), 0);
  return { count: legacyCount, lastPlayerId: null, counts: {}, byRole: {} };
};

export const selectTeamTargetPlayer = ({
  players = [],
  teamId,
  role = 'performer',
  targetCursors = {},
  sessionId = '',
}) => {
  if (!players.length) return null;
  const safeRole = sanitizeCursorKeySegment(role, 'performer');
  const teamState = readTeamTargetState(targetCursors, teamId);
  const shuffled = shuffleWithSeed(players, sessionId ? `${sessionId}:${teamId}` : '');
  const hasRecordedCounts = Object.keys(teamState.counts).length > 0;
  const rotationOffset = !hasRecordedCounts && teamState.count > 0
    ? teamState.count % shuffled.length
    : 0;
  const ordered = rotationOffset
    ? [...shuffled.slice(rotationOffset), ...shuffled.slice(0, rotationOffset)]
    : shuffled;
  const roleCounts = teamState.byRole[safeRole] && typeof teamState.byRole[safeRole] === 'object'
    ? teamState.byRole[safeRole]
    : {};

  let selectedPlayer = ordered[0];
  let bestScore = null;
  for (let index = 0; index < ordered.length; index += 1) {
    const candidate = ordered[index];
    const totalCount = Math.max(0, Math.round(Number(teamState.counts[candidate.playerId]) || 0));
    const roleCount = Math.max(0, Math.round(Number(roleCounts[candidate.playerId]) || 0));
    const isLast = ordered.length > 1 && candidate.playerId === teamState.lastPlayerId ? 1 : 0;
    const score = [totalCount, roleCount, isLast, index];
    if (
      !bestScore
      || score[0] < bestScore[0]
      || (score[0] === bestScore[0] && score[1] < bestScore[1])
      || (score[0] === bestScore[0] && score[1] === bestScore[1] && score[2] < bestScore[2])
      || (
        score[0] === bestScore[0]
        && score[1] === bestScore[1]
        && score[2] === bestScore[2]
        && score[3] < bestScore[3]
      )
    ) {
      bestScore = score;
      selectedPlayer = candidate;
    }
  }

  const nextCounts = {
    ...teamState.counts,
    [selectedPlayer.playerId]: Math.max(0, Math.round(Number(teamState.counts[selectedPlayer.playerId]) || 0)) + 1,
  };
  const nextByRole = {
    ...teamState.byRole,
    [safeRole]: {
      ...roleCounts,
      [selectedPlayer.playerId]: Math.max(0, Math.round(Number(roleCounts[selectedPlayer.playerId]) || 0)) + 1,
    },
  };

  return {
    selectedPlayer,
    targetCursor: teamState.count,
    nextTargetCursors: {
      ...(targetCursors || {}),
      [teamId]: {
        count: teamState.count + 1,
        lastPlayerId: selectedPlayer.playerId,
        counts: nextCounts,
        byRole: nextByRole,
      },
    },
  };
};

const resolveSelectedPlayer = (players, targetCursor = 0, selectedPlayerOverride = null) => {
  const cursor = Math.max(0, Math.round(Number(targetCursor) || 0));
  const selectedPlayer = (
    selectedPlayerOverride
    && players.find((player) => player.playerId === selectedPlayerOverride.playerId)
  ) || players[cursor % players.length];
  return { cursor, selectedPlayer };
};

// Earlier rooms opened targeted text cards as a result without an outcome.
export const normalizeTargetedChallengeRound = (challenge, round) => (
  !challenge?.type && challenge?.targeting?.role && round?.stage === 'result' && !round.result
    ? { ...round, stage: 'playing', drinkRules: { ...challenge.drinkRules } }
    : round
);

export const getTargetedChallengeRound = (
  challenge,
  players,
  targetCursor = 0,
  difficulty = 'easy',
  selectedPlayerOverride = null
) => {
  const role = challenge?.targeting?.role;
  if (!role || !players.length) return null;
  const { cursor, selectedPlayer } = resolveSelectedPlayer(players, targetCursor, selectedPlayerOverride);
  return {
    stage: 'playing',
    selectedPlayerId: selectedPlayer.playerId,
    selectedPlayerName: selectedPlayer.name,
    targetRole: role,
    targetCursor: cursor,
    resolvedPenaltySips: resolvePenaltySips(challenge.penaltySips, difficulty),
    drinkRules: { ...challenge.drinkRules },
  };
};

export const getCountryWordRound = (
  challenge,
  players,
  seed = '',
  difficulty = 'easy',
  timerPace = 'relaxed',
  targetCursor = 0,
  plannedContent = null,
  selectedPlayerOverride = null,
  excludedWords = []
) => {
  if (challenge?.type !== COUNTRY_WORD_CHALLENGE_TYPE || players.length < 2) return null;
  const plannedWord = typeof plannedContent?.secretWord === 'string'
    ? plannedContent.secretWord.trim()
    : '';
  const words = Array.isArray(challenge.words) ? challenge.words.filter(Boolean) : [];
  if (!plannedWord && !words.length) return null;
  const excluded = new Set(Array.isArray(excludedWords) ? excludedWords.filter(Boolean) : []);
  const availableWords = words.filter((word) => !excluded.has(word));
  const wordPool = availableWords.length ? availableWords : words;

  const { cursor, selectedPlayer } = resolveSelectedPlayer(players, targetCursor, selectedPlayerOverride);
  return {
    stage: 'intro',
    selectedPlayerId: selectedPlayer.playerId,
    selectedPlayerName: selectedPlayer.name,
    secretWord: plannedWord || wordPool[hashSeed(`${seed}:word`) % wordPool.length],
    startedAt: null,
    guessStartedAt: null,
    result: null,
    pointsAwarded: 0,
    durationSeconds: resolveTimerSeconds(Number(challenge.durationSeconds) || 30, timerPace),
    resolvedPenaltySips: resolvePenaltySips(challenge.penaltySips, difficulty),
    targetRole: challenge.targeting?.role || 'describer',
    targetCursor: cursor,
    drinkRules: { ...challenge.drinkRules },
  };
};

const getPlannedPersonalQuestion = (plannedContent) => {
  const prompt = typeof plannedContent?.prompt === 'string' ? plannedContent.prompt.trim() : '';
  const options = Array.isArray(plannedContent?.options)
    ? plannedContent.options.map((option) => String(option))
    : [];
  const id = String(plannedContent?.questionId || '');
  return id && prompt && options.length === 4 ? { id, prompt, options } : null;
};

const getPlannedMonument = (plannedContent, monumentPool) => {
  const planned = plannedContent?.monument;
  const id = planned?.id || plannedContent?.monumentId;
  if (!id) return null;
  const poolEntry = (Array.isArray(monumentPool) ? monumentPool : monumentPool?.monuments || [])
    .find((item) => item?.id === id);
  const merged = { ...(poolEntry || {}), ...(planned || {}) };
  const hasPosition = Number.isFinite(Number(merged.position?.x))
    && Number.isFinite(Number(merged.position?.y));
  return merged.name && hasPosition && merged.imageUrl ? merged : null;
};

export const getPersonalMatchRound = ({
  challenge,
  difficulty = 'easy',
  players = [],
  seed = '',
  targetCursor = 0,
  timerPace = 'relaxed',
  usedQuestionIds = [],
  reservedQuestionIds = [],
  plannedContent = null,
  shuffleGuessOptions = false,
  selectedPlayer: selectedPlayerOverride = null,
}) => {
  if (challenge?.type !== PERSONAL_MATCH_CHALLENGE_TYPE || players.length < 2) return null;

  const plannedQuestion = getPlannedPersonalQuestion(plannedContent);
  const selection = plannedQuestion
    ? {
        question: plannedQuestion,
        nextUsedQuestionIds: [...new Set([...(usedQuestionIds || []), plannedQuestion.id])],
      }
    : selectPersonalMatchQuestion({ difficulty, seed, usedQuestionIds, reservedQuestionIds });
  if (!selection) return null;

  const { cursor, selectedPlayer } = resolveSelectedPlayer(players, targetCursor, selectedPlayerOverride);
  const { question } = selection;
  return {
    nextUsedQuestionIds: selection.nextUsedQuestionIds,
    round: {
      stage: 'handoff',
      selectedPlayerId: selectedPlayer.playerId,
      selectedPlayerName: selectedPlayer.name,
      targetRole: challenge.targeting?.role || 'respondent',
      drinkRules: { ...challenge.drinkRules },
      targetCursor: cursor,
      personalQuestionId: question.id,
      personalQuestionPrompt: question.prompt,
      personalQuestionOptions: question.options,
      ...(shuffleGuessOptions ? {
        personalGuessOptionOrder: shuffleWithSeed(
          question.options.map((_, index) => index),
          `${seed}:personal-match-guess`,
          true,
        ),
      } : {}),
      selectedAnswerIndex: null,
      teamGuessIndex: null,
      guessStartedAt: null,
      result: null,
      pointsAwarded: 0,
      durationSeconds: resolveTimerSeconds(
        Number(challenge.durationSeconds) || PERSONAL_MATCH_DURATION_SECONDS,
        timerPace
      ),
      resolvedPenaltySips: resolvePenaltySips(challenge.penaltySips, difficulty),
    },
  };
};

export const getGeoGuessrRound = ({
  challenge,
  isRoadsideDuel = false,
  monumentPool = DEFAULT_MONUMENT_POOL,
  requiredTeamIds = ['team1', 'team2'],
  seed = '',
  startedAt = Date.now(),
  stopCountryId = null,
  usedMonumentIds = [],
  difficulty = 'easy',
  timerPace = 'relaxed',
  plannedContent = null,
  reservedMonumentIds = [],
}) => {
  if (challenge?.type !== GEO_GUESSR_CHALLENGE_TYPE) return null;

  const plannedMonument = isRoadsideDuel ? null : getPlannedMonument(plannedContent, monumentPool);
  const { monument, nextUsedMonumentIds } = plannedMonument
    ? {
        monument: plannedMonument,
        nextUsedMonumentIds: [...new Set([...(usedMonumentIds || []), plannedMonument.id])],
      }
    : selectMonumentFromPool({
        pool: monumentPool,
        usedMonumentIds,
        excludeCountryId: stopCountryId,
        reservedMonumentIds,
        seed,
      });

  return {
    nextUsedMonumentIds,
    round: {
      stage: 'photo',
      isRoadsideDuel: Boolean(isRoadsideDuel),
      monumentId: monument.id,
      monumentName: monument.name,
      monumentCity: monument.city,
      monumentCountryId: monument.countryId,
      monumentCountryName: monument.countryName,
      monumentClue: monument.clue,
      monumentCategory: monument.category,
      monumentSubjectType: monument.subjectType,
      monumentPalette: monument.palette,
      monumentImageUrl: monument.imageUrl,
      monumentImageSourceUrl: monument.imageSourceUrl,
      monumentImageAuthor: monument.imageAuthor,
      monumentImageLicense: monument.imageLicense,
      targetPosition: monument.position,
      photoStartedAt: startedAt + 1650,
      photoDurationSeconds: resolveTimerSeconds(
        Number(challenge.durationSeconds) || GEO_GUESSR_PHOTO_SECONDS,
        timerPace
      ),
      pinStartedAt: null,
      pinDurationSeconds: resolveTimerSeconds(
        Number(challenge.pinDurationSeconds) || GEO_GUESSR_PIN_SECONDS,
        timerPace
      ),
      requiredTeamIds: Array.isArray(requiredTeamIds) && requiredTeamIds.length
        ? requiredTeamIds
        : ['team1', 'team2'],
      activePinTeamIndex: 0,
      guesses: {},
      winnerTeamIds: [],
      bestDistanceKm: null,
      pointsAwarded: 0,
      resolvedPenaltySips: GEO_GUESSR_MAX_PENALTY_SIPS,
    },
  };
};

const getPlannedSizeRound = (plannedContent) => {
  const id = plannedContent?.sizeRoundId || plannedContent?.sizeRound?.id;
  if (!id) return null;
  const embedded = plannedContent?.sizeRound;
  if (embedded?.reference?.metres > 0 && embedded?.target?.metres > 0) return { ...embedded, id };
  return SIZE_IT_UP_ROUNDS.find((round) => round.id === id) || null;
};

export const getSizeItUpRound = ({
  challenge,
  difficulty = 'easy',
  seed = '',
  startedAt = Date.now(),
  timerPace = 'relaxed',
  usedRoundIds = [],
  reservedRoundIds = [],
  plannedContent = null,
}) => {
  if (challenge?.type !== SIZE_IT_UP_CHALLENGE_TYPE) return null;

  const plannedRound = getPlannedSizeRound(plannedContent);
  const { round, nextUsedRoundIds } = plannedRound
    ? {
        round: plannedRound,
        nextUsedRoundIds: [...new Set([...(usedRoundIds || []), plannedRound.id])],
      }
    : selectSizeItUpRound({ seed, usedRoundIds, reservedRoundIds });
  const trueRatio = Number(round.target.metres) / Number(round.reference.metres);
  return {
    nextUsedRoundIds,
    round: {
      stage: 'playing',
      sizePoolVersion: SIZE_IT_UP_POOL_VERSION,
      sizeRoundId: round.id,
      referenceItem: round.reference,
      targetItem: round.target,
      trueRatio,
      estimatedRatio: 1,
      accuracyThresholdPercent: Number(challenge.accuracyThresholdPercent)
        || SIZE_IT_UP_ACCURACY_THRESHOLD_PERCENT,
      startedAt: startedAt + 1650,
      durationSeconds: resolveTimerSeconds(
        Number(challenge.durationSeconds) || SIZE_IT_UP_DURATION_SECONDS,
        timerPace
      ),
      result: null,
      errorPercent: null,
      timedOut: false,
      resolvedPenaltySips: resolvePenaltySips(challenge.penaltySips, difficulty),
    },
  };
};

export const getChallengeForStop = (stopIndex, routeStops, challengeId) => {
  const stop = routeStops?.[stopIndex];
  const challenges = Array.isArray(stop?.challenges)
    ? stop.challenges
    : Object.values(stop?.challenges || {});
  // The Drink Butler card is not authored on a stop: it takes the place of an ordinary card.
  const selected = challengeId === DRINK_BUTLER_ID
    ? DRINK_BUTLER_CHALLENGE
    : challenges.find((challenge) => challenge.id === challengeId)
      || (challengeId === HIVE_MIND_CHALLENGE_ID ? HIVE_MIND_CHALLENGE : null)
      || (challengeId === HIVE_MIND_FALLBACK_CHALLENGE_ID ? HIVE_MIND_FALLBACK_CHALLENGE : null)
      || challenges[0];

  if (stop && selected) {
    const defaultVisuals = STOP_VISUALS[stop.id] || {};
    const penaltySips = Number.isFinite(Number(selected.penaltySips))
      ? Math.max(0, Math.round(Number(selected.penaltySips)))
      : selected.type === GEO_GUESSR_CHALLENGE_TYPE ? 2 : 1;
    return {
      stopIndex,
      country: stop.name,
      accent: stop.accent || '#1ba39c',
      ...defaultVisuals,
      code: stop.code || defaultVisuals.code,
      city: stop.city || defaultVisuals.city,
      landmark: stop.landmark || defaultVisuals.landmark,
      ...selected,
      penaltySips,
    };
  }

  return {
    stopIndex,
    ...(CHALLENGES_BY_STOP[stopIndex] || { ...DEFAULT_CHALLENGE, country: stop?.name || DEFAULT_CHALLENGE.country }),
    penaltySips: 1,
  };
};
