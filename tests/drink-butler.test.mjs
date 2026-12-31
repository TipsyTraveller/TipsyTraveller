import test from 'node:test';
import assert from 'node:assert/strict';
import { createChristmasPlan, getChristmasChallenges } from '../app/GameScreen/constants/christmasPlan.js';
import { getChallengeForStop } from '../app/GameScreen/constants/challenges.js';
import {
  applyButlerVerdict, DRINK_BUTLER_ID, getButlerLanding, getPendingButlerTask, isPartyButlerTurn,
} from '../app/GameScreen/drinkButler.js';
import { getTeamDrinkTotal } from '../app/GameScreen/drinkLedger.js';
import { resolveLandingChallenge } from '../app/GameScreen/landingChallenge.js';
import { canBet } from '../app/GameScreen/party.js';
import { createMultiplayerHarness } from '../scripts/test-support/multiplayerHarness.mjs';

const members = {
  team1: { a1: { name: 'Ann', deviceID: 'phone-a1' }, a2: { name: 'Abe', deviceID: '' } },
  team2: { b1: { name: 'Bot', deviceID: 'bot-1' }, b2: { name: 'Bea', deviceID: 'phone-b2' } },
  team3: { c1: { name: 'Cas', deviceID: 'phone-c1' } },
};
const land = (extra = {}) => getButlerLanding({
  challenge: { id: 'card', title: 'Card' }, force: true, seed: 'seed', sips: 2, teamId: 'team1', teamMembers: members, ...extra,
});
const hasUndefined = (value) => (
  value === undefined || (value && typeof value === 'object' && Object.values(value).some(hasUndefined))
);

test('the butler is a person from another team', () => {
  const seen = new Set();
  for (let seed = 0; seed < 40; seed += 1) {
    const { task } = land({ seed: `seed-${seed}` });
    assert.notEqual(task.butlerTeamId, 'team1');
    assert.ok(['b2', 'c1'].includes(task.butlerPlayerId), 'a bot is only drawn when nobody else is there');
    seen.add(task.butlerPlayerId);
  }
  assert.equal(seen.size, 2);
  assert.equal(land({ teamMembers: { team1: members.team1, team2: { b1: members.team2.b1 } } }).task.butlerPlayerId, 'b1');
});

test('only an ordinary card of a team without an open task becomes a butler card', () => {
  assert.equal(land({ challenge: { id: 'quiz', type: 'quiz' } }), null);
  assert.equal(land({ challenge: { id: 'card', isDetour: true } }), null);
  assert.equal(land({ isLastStop: true }), null);
  assert.equal(land({ butlerPlayed: true }), null, 'once per game');
  assert.equal(land({ butlerTasks: { team1: land().task } }), null);
  assert.equal(land({ teamMembers: { team1: members.team1 } }), null);
  assert.ok(land({ butlerTasks: { team2: land().task } }));
  assert.equal(land({ force: false }), null, 'not in the first half of the route');
  assert.ok(land({ force: false, due: true }), 'the first ordinary card from halfway on');
  assert.equal(land({ challenge: { id: 'word', type: 'countryWordGuess' } }), null, 'a minigame only at a party');
  assert.ok(land({ party: true, challenge: { id: 'word', type: 'countryWordGuess' } }));
  assert.equal(land({ party: true }), null, 'at a party only the common minigames');
  assert.equal(land({ party: true, challenge: { id: 'quiz', type: 'quiz' } }), null);
  assert.equal(land({
    teamProgress: {
      team1: { isDone: false },
      team2: { isDone: true },
      team3: { isDone: true },
    },
  }), null, 'never triggers when only one unfinished team remains');
  assert.ok(land({
    teamProgress: {
      team1: { isDone: false },
      team2: { isDone: false },
      team3: { isDone: true },
    },
  }), 'allowed while at least two teams are still racing');
});

test('the verdict gives points or makes the whole team drink, and closes the task', () => {
  const teamProgress = { team1: { currentLeg: 2, score: 20, challengePoints: 0 }, team2: { currentLeg: 1, score: 10 } };
  const butlerTasks = { team1: land().task, team2: land({ teamId: 'team2' }).task };
  const yes = applyButlerVerdict({ butlerTasks, points: 10, resolvedAt: 5, succeeded: true, teamId: 'team1', teamMembers: members, teamProgress });
  assert.equal(yes.teamProgress.team1.score, 30);
  assert.deepEqual(Object.keys(yes.butlerTasks), ['team2']);
  assert.deepEqual(yes.butlerResult, { teamId: 'team1', succeeded: true, points: 10, sips: 0, butlerName: butlerTasks.team1.butlerName, resolvedAt: 5 });

  const no = applyButlerVerdict({ butlerTasks, points: 10, resolvedAt: 5, succeeded: false, teamId: 'team1', teamMembers: members, teamProgress });
  assert.equal(no.teamProgress.team1.score, 20);
  assert.equal(getTeamDrinkTotal(no.teamProgress.team1.playerDrinks), 4);
  assert.equal(no.teamProgress.team2, teamProgress.team2);
  assert.equal(applyButlerVerdict({ butlerTasks: {}, succeeded: true, teamId: 'team1', teamProgress }), null);
});

test('a party draws the butler turn per game, between turn 4 and 21', () => {
  const firstTurn = (sessionId) => Array.from({ length: 30 }, (_, index) => index + 1)
    .find((turnNumber) => isPartyButlerTurn({ sessionId, turnNumber }));
  const turns = Array.from({ length: 60 }, (_, index) => firstTurn(`session-${index}`));
  assert.ok(turns.every((turn) => turn >= 4 && turn <= 21), turns.join());
  assert.ok(new Set(turns).size >= 10, 'games differ');
  assert.ok(new Set(turns.map((turn) => turn % 3)).size === 3, 'any team can get it');
  assert.equal(isPartyButlerTurn({ sessionId: 'session-1', turnNumber: firstTurn('session-1') + 5 }), true, 'stays due until it lands');
  assert.equal(isPartyButlerTurn({ turnNumber: 30 }), false, 'a game without a session never draws');
});

test('a party landing replaces a common minigame without consuming it', () => {
  const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });
  const { routeStops, eventScenario } = h.room;
  const typeAt = (index) => getChallengeForStop(0, [{
    ...routeStops[index], challenges: getChristmasChallenges(routeStops[index]),
  }], eventScenario.stops[routeStops[index].id]?.team1?.challengeId).type;
  const playable = routeStops.map((stop, index) => index).slice(1, -1);
  const stopIndex = playable.find((index) => typeAt(index) === 'countryWordGuess');
  const quizStop = playable.find((index) => typeAt(index) === 'quiz');
  assert.ok(stopIndex > 0 && quizStop > 0);
  const dueTurn = Array.from({ length: 30 }, (_, index) => index + 1)
    .find((turnNumber) => isPartyButlerTurn({ sessionId: h.room.gameplay.sessionId, turnNumber }));
  const input = {
    betaScenario: eventScenario, actionId: 'action', current: { ...h.room.gameplay, turnNumber: dueTurn }, difficulty: 'medium', monumentPool: [],
    players: Object.entries(h.members.team1).map(([playerId, player]) => ({ ...player, playerId })),
    requiredTeamIds: ['team1', 'team2', 'team3'], routeStops, startedAt: 1, stopIndex, teamId: 'team1',
    teamMembers: h.members, fromLeg: stopIndex - 1,
  };
  assert.notEqual(resolveLandingChallenge({ ...input, current: { ...input.current, turnNumber: dueTurn - 1 } }).challengeId, DRINK_BUTLER_ID, 'not before the drawn turn');
  assert.notEqual(resolveLandingChallenge({ ...input, stopIndex: quizStop, fromLeg: quizStop - 1 }).challengeId, DRINK_BUTLER_ID, 'a quiz keeps its card');
  const landing = resolveLandingChallenge(input);
  assert.equal(landing.challengeId, DRINK_BUTLER_ID);
  assert.equal(landing.challenge.country, routeStops[stopIndex].name);
  assert.equal(landing.challengeRound.stage, undefined);
  assert.equal(landing.history.butlerTasks.team1.sips, 2);
  assert.equal(landing.history.butlerPlayed, true);
  assert.deepEqual(landing.history.usedChallengeKeys, []);
  assert.equal(hasUndefined(landing.history) || hasUndefined(landing.challengeRound), false, 'Firebase refuses undefined');
  assert.notEqual(resolveLandingChallenge({ ...input, current: { ...input.current, butlerPlayed: true } }).challengeId, DRINK_BUTLER_ID, 'once per game');
  assert.notEqual(resolveLandingChallenge({ ...input, stopIndex: routeStops.length - 1, forceButler: true }).challengeId, DRINK_BUTLER_ID);
});

test('the watching team rolls again only after the butler answered', async () => {
  const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });
  const { task, challengeRound } = getButlerLanding({
    challenge: { id: 'card' }, force: true, seed: 'seed', sips: 2, teamId: 'team1', teamMembers: h.members,
  });
  const butlerTeam = task.butlerTeamId;
  const otherTeam = ['team2', 'team3'].find((teamId) => teamId !== butlerTeam);
  Object.assign(h.room.gameplay, {
    phase: 'challenge', challengeStop: 1, challengeId: DRINK_BUTLER_ID, challengeRound, butlerTasks: { team1: task },
  });
  Object.assign(h.room.gameplay.teamProgress.team1, { currentLeg: 1, score: 10 });
  assert.equal(canBet(h.room.gameplay, 'team2'), false, 'the outcome comes a round later');
  assert.equal(await h.client('team1').updateChallenge('COMPLETED'), false, 'the team cannot judge itself');
  assert.equal(await h.client('team1').completeChallenge(), true);
  assert.equal(h.room.gameplay.activeTeamId, 'team2');
  assert.deepEqual(h.room.gameplay.butlerTasks, { team1: task });
  assert.equal(getPendingButlerTask(h.room.gameplay), null, 'no question during the turn of another team');
  assert.equal(await h.client(butlerTeam).resolveButler(true), false);

  Object.assign(h.room.gameplay, { activeTeamId: 'team1', phase: 'waiting' });
  assert.deepEqual(getPendingButlerTask(h.room.gameplay), task);
  assert.equal(await h.client('team1').submitRoll(1), false);
  // Team 1 holds the host phone in this harness, so the third team is neither butler nor host.
  if (butlerTeam !== otherTeam) assert.equal(await h.client(otherTeam, `${otherTeam}-phone`).resolveButler(true), false);

  const scoreBefore = h.room.gameplay.teamProgress.team1.score;
  assert.equal(await h.client(butlerTeam, `${butlerTeam}-phone`).resolveButler(true), true);
  assert.equal(h.room.gameplay.teamProgress.team1.score, scoreBefore + 10);
  assert.deepEqual(h.room.gameplay.butlerTasks, {});
  assert.equal(h.room.gameplay.butlerResult.succeeded, true);
  assert.equal(await h.client(butlerTeam, `${butlerTeam}-phone`).resolveButler(false), false, 'one verdict per task');
  assert.equal(await h.client('team1').submitRoll(1), true);
});

test('the host can answer for a butler who is gone, and a no makes the team drink', async () => {
  const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });
  const { task } = getButlerLanding({
    challenge: { id: 'card' }, force: true, seed: 'seed', sips: 2, teamId: 'team2', teamMembers: h.members,
  });
  Object.assign(h.room.gameplay, { activeTeamId: 'team2', phase: 'waiting', butlerTasks: { team2: task } });
  assert.equal(await h.client('team1', 'team1-phone').resolveButler(false), true);
  assert.equal(getTeamDrinkTotal(h.room.gameplay.teamProgress.team2.playerDrinks), 6);
  assert.equal(h.room.gameplay.butlerResult.sips, 2);
});
