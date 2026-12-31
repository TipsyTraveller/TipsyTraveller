import { addDrinksByRule, getTeamPlayers } from './drinkLedger';
import { awardChallengePoints } from './gameplayState';
import { COUNTRY_WORD_CHALLENGE_TYPE, PERSONAL_MATCH_CHALLENGE_TYPE } from './constants/challenges';
import { CHRISTMAS_EVENT_ID } from './constants/christmasEvent';
import { CHRISTMAS_CHALLENGE_POINTS } from './constants/partyActivities';
import { BUTLER_POINTS, DRINK_BUTLER_KIND } from './constants/drinkButler';
import { SIZE_IT_UP_CHALLENGE_TYPE } from './constants/sizeItUp';

export * from './constants/drinkButler';

/**
 * Drink Butler: a card that replaces an ordinary text card, or at a party one of the
 * common minigames. One player of another team
 * becomes the butler. The landing team watches that player for one round and reacts each
 * time the butler lifts a glass. The task stays open in `butlerTasks[teamId]` after the
 * turn ends; before that team rolls again the butler gives the verdict.
 *
 * Everything here is pure, so the Firebase transactions and the local game share it.
 */
const hashSeed = (seed) => String(seed).split('').reduce((total, character) => (
  ((total * 31) + character.charCodeAt(0)) >>> 0
), 0);

const isBot = (player) => Boolean(
  player.isBot || !player.deviceID || /^(?:dev-bot|bot|local)-/.test(String(player.deviceID))
);

/** A player of another team, drawn by seed. People on a device win over bots. */
export const pickButler = ({ seed, teamId, teamMembers }) => {
  const others = Object.keys(teamMembers || {})
    .filter((id) => id.startsWith('team') && id !== teamId)
    .sort()
    .flatMap((id) => getTeamPlayers(teamMembers, id).map((player) => ({ ...player, teamId: id })));
  const people = others.filter((player) => !isBot(player));
  const pool = people.length ? people : others;
  return pool.length ? pool[hashSeed(`${seed}:butler`) % pool.length] : null;
};

// A party route has no ordinary cards, so there the butler takes one of the minigames
// that every team plays several times.
const PARTY_REPLACEABLE_TYPES = [
  COUNTRY_WORD_CHALLENGE_TYPE, PERSONAL_MATCH_CHALLENGE_TYPE, SIZE_IT_UP_CHALLENGE_TYPE,
];
// Turn 4 to 21: after every team played once, and before the shortest game of the
// 25-stop party route (8 rolls per team) can end.
const PARTY_BUTLER_FIRST_TURN = 4;
const PARTY_BUTLER_TURN_SPREAD = 18;

/**
 * True from the turn that this game drew for its party butler. The draw depends only on
 * the session, so a repeated transaction and every device agree on it. Whichever team
 * lands on a replaceable card from that turn on gets the butler.
 */
export const isPartyButlerTurn = ({ sessionId, turnNumber } = {}) => Boolean(sessionId)
  && Number(turnNumber) >= PARTY_BUTLER_FIRST_TURN + (hashSeed(`${sessionId}:butler-turn`) % PARTY_BUTLER_TURN_SPREAD);

/**
 * Decides whether this landing becomes a Drink Butler card. Outside a party only ordinary
 * text cards qualify: typed challenges (quiz, word, duel, charades, Hive Mind, ...) keep
 * their card. At a party (`party`) only the common minigames qualify.
 * The card comes up once per game (`butlerPlayed`), on the first card that qualifies once
 * it is `due`: from the halfway stop of the route (`isMidGameStop`), or at a party from
 * the drawn turn (`isPartyButlerTurn`).
 * A team has at most one open task, and never gets one on the last stop because it does
 * not roll again there. Returns null to keep the selected card.
 */
export const getButlerLanding = ({
  due = false,
  party = false,
  butlerPlayed = false,
  butlerTasks,
  challenge,
  force = false,
  isLastStop = false,
  seed,
  sips = 1,
  teamId,
  teamMembers,
  teamProgress = null,
}) => {
  const replaceable = challenge && (party ? PARTY_REPLACEABLE_TYPES.includes(challenge.type) : !challenge.type);
  if (butlerPlayed || !replaceable || challenge.isDetour || isLastStop || butlerTasks?.[teamId]) return null;
  if (teamProgress) {
    const unfinishedTeams = Object.entries(teamProgress)
      .filter(([id, progress]) => id.startsWith('team') && !progress?.isDone);
    if (unfinishedTeams.length < 2) return null;
  }
  if (!force && !due) return null;
  const butler = pickButler({ seed, teamId, teamMembers });
  if (!butler) return null;
  const task = {
    butlerPlayerId: butler.playerId,
    butlerName: butler.name || '',
    butlerTeamId: butler.teamId,
    sips,
  };
  return {
    task,
    // No stage: the card closes with the ordinary Next Turn button, the outcome comes later.
    challengeRound: { kind: DRINK_BUTLER_KIND, ...task, resolvedPenaltySips: sips },
  };
};

/** True from the halfway stop of the route on. */
export const isMidGameStop = (stopIndex, stopCount) => stopIndex >= Math.ceil((stopCount - 1) / 2);

export const isButlerRound = (round) => round?.kind === DRINK_BUTLER_KIND;

/** True while the active team may not roll because its butler still owes a verdict. */
export const getPendingButlerTask = ({ activeTeamId, butlerTasks, phase }) => (
  phase === 'waiting' && activeTeamId ? butlerTasks?.[activeTeamId] || null : null
);

export const getButlerPoints = (scenario) => (
  scenario?.eventId === CHRISTMAS_EVENT_ID ? CHRISTMAS_CHALLENGE_POINTS : BUTLER_POINTS
);

/** Closes the task of a team: points on success, otherwise the whole team drinks. */
export const applyButlerVerdict = ({
  butlerTasks,
  points = BUTLER_POINTS,
  resolvedAt,
  succeeded,
  teamId,
  teamMembers,
  teamProgress,
}) => {
  const task = butlerTasks?.[teamId];
  if (!task) return null;
  const { [teamId]: closed, ...openTasks } = butlerTasks;
  return {
    butlerTasks: openTasks,
    teamProgress: succeeded
      ? awardChallengePoints(teamProgress, teamId, points)
      : addDrinksByRule({ amount: task.sips, rule: 'wholeTeam', teamId, teamMembers, teamProgress }),
    butlerResult: {
      teamId,
      succeeded: Boolean(succeeded),
      points: succeeded ? points : 0,
      sips: succeeded ? 0 : task.sips,
      butlerName: task.butlerName,
      resolvedAt,
    },
  };
};
