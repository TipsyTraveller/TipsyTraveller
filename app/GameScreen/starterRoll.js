import { isBotOnlyTeam } from './constants/challenges';

export const STARTER_ROLL_PHASE = 'starterRoll';
export const STARTER_DIE_MIN = 1;
export const STARTER_DIE_MAX = 6;
export const STARTER_HOST_OVERRIDE_DELAY_MS = 15000;
export const STARTER_TIE_PAUSE_MS = 2400;
export const STARTER_WINNER_AUTO_ADVANCE_MS = 3200;

const hashSeed = (value = '') => {
  let hash = 2166136261;
  const text = String(value);
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

/** Random 1-6 roll; call outside Firebase transactions so retries stay idempotent. */
export const rollRandomStarterDie = () => (
  STARTER_DIE_MIN + Math.floor(Math.random() * (STARTER_DIE_MAX - STARTER_DIE_MIN + 1))
);

/** Deterministic 1-6 roll for bot-only teams within a session and round. */
export const getBotStarterDie = (sessionId, round, teamId) => (
  STARTER_DIE_MIN + (hashSeed(`${sessionId || 'local'}:starter:${round}:${teamId}`) % STARTER_DIE_MAX)
);

export const createStarterRoll = ({ teamIds = [], now = Date.now() } = {}) => ({
  round: 1,
  contenders: [...teamIds],
  rolls: {},
  tieContenders: null,
  winnerTeamId: null,
  startedAt: now,
  roundStartedAt: now,
  resolvedAt: null,
});

export const canHostOverrideStarterRoll = (starterRoll, now = Date.now()) => Boolean(
  starterRoll
  && !starterRoll.winnerTeamId
  && !starterRoll.tieContenders
  && now >= Number(starterRoll.roundStartedAt || starterRoll.startedAt || 0) + STARTER_HOST_OVERRIDE_DELAY_MS
);

const sanitizeDieValue = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  const rounded = Math.round(parsed);
  if (rounded < STARTER_DIE_MIN || rounded > STARTER_DIE_MAX) return null;
  return rounded;
};

/**
 * Records a team's 1-6 opening die roll. When all contenders in the current round
 * have rolled, either marks the single winner or marks tied highest contenders for
 * a tie-breaker round (Monopoly-style).
 */
export const applyStarterRoll = ({
  gameplay,
  teamId = null,
  value,
  now = Date.now(),
  teamMembers = {},
  isHost = false,
  localTeamId = null,
  isTeamLeader = false,
  localMode = false,
}) => {
  if (gameplay?.phase !== STARTER_ROLL_PHASE || !gameplay.starterRoll) return undefined;
  const sr = gameplay.starterRoll;
  if (sr.winnerTeamId || sr.tieContenders) return undefined;

  const contenders = Array.isArray(sr.contenders) ? sr.contenders : [];
  const targetTeamId = teamId || localTeamId;
  if (!targetTeamId || !contenders.includes(targetTeamId)) return undefined;
  if (sr.rolls?.[targetTeamId] != null) return undefined;

  if (!localMode) {
    const isOwnLeader = targetTeamId === localTeamId && isTeamLeader;
    const isAllowedHostOverride = isHost && (
      isBotOnlyTeam(teamMembers, targetTeamId) || canHostOverrideStarterRoll(sr, now)
    );
    if (!isOwnLeader && !isAllowedHostOverride) return undefined;
  }

  const safeValue = sanitizeDieValue(value);
  if (safeValue === null) return undefined;

  const nextRolls = { ...(sr.rolls || {}), [targetTeamId]: safeValue };

  if (!localMode) {
    contenders.forEach((contenderId) => {
      if (nextRolls[contenderId] == null && isBotOnlyTeam(teamMembers, contenderId)) {
        nextRolls[contenderId] = getBotStarterDie(gameplay.sessionId, sr.round, contenderId);
      }
    });
  }

  const allRolled = contenders.every((contenderId) => Number.isFinite(Number(nextRolls[contenderId])));
  if (!allRolled) {
    return {
      ...gameplay,
      revision: (gameplay.revision || 0) + 1,
      starterRoll: { ...sr, rolls: nextRolls },
      updatedAt: now,
    };
  }

  const maxRoll = Math.max(...contenders.map((contenderId) => Number(nextRolls[contenderId])));
  const leaders = contenders.filter((contenderId) => Number(nextRolls[contenderId]) === maxRoll);

  const nextStarterRoll = leaders.length === 1
    ? { ...sr, rolls: nextRolls, winnerTeamId: leaders[0], tieContenders: null, resolvedAt: now }
    : { ...sr, rolls: nextRolls, winnerTeamId: null, tieContenders: leaders, resolvedAt: now };

  return {
    ...gameplay,
    revision: (gameplay.revision || 0) + 1,
    starterRoll: nextStarterRoll,
    updatedAt: now,
  };
};

/**
 * Advances a completed starter-roll round: either begins the next tie-breaker round
 * for tied highest teams, or enters phase 'waiting' with the winner as activeTeamId.
 */
export const advanceStarterRoll = ({ gameplay, now = Date.now(), force = false }) => {
  if (gameplay?.phase !== STARTER_ROLL_PHASE || !gameplay.starterRoll) return undefined;
  const sr = gameplay.starterRoll;

  if (sr.winnerTeamId) {
    if (!force && now < Number(sr.resolvedAt || 0) + STARTER_WINNER_AUTO_ADVANCE_MS) return undefined;
    return {
      ...gameplay,
      phase: 'waiting',
      activeTeamId: sr.winnerTeamId,
      starterRoll: null,
      revision: (gameplay.revision || 0) + 1,
      updatedAt: now,
    };
  }

  if (Array.isArray(sr.tieContenders) && sr.tieContenders.length > 1) {
    if (!force && now < Number(sr.resolvedAt || 0) + STARTER_TIE_PAUSE_MS) return undefined;
    return {
      ...gameplay,
      revision: (gameplay.revision || 0) + 1,
      starterRoll: {
        ...sr,
        round: (Number(sr.round) || 1) + 1,
        contenders: [...sr.tieContenders],
        rolls: {},
        lastRound: { round: Number(sr.round) || 1, rolls: { ...(sr.rolls || {}) } },
        tieContenders: null,
        winnerTeamId: null,
        roundStartedAt: now,
        resolvedAt: null,
      },
      updatedAt: now,
    };
  }

  return undefined;
};
