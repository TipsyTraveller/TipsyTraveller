import test from 'node:test';
import assert from 'node:assert/strict';

import { buildChristmasRoute, buildChristmasScenario } from '../app/GameScreen/constants/christmasEvent.js';
import { normalizeCountryStops, validateGeneratedRoute } from '../app/GameScreen/constants/countryStops.js';
import { resolveLandingChallenge } from '../app/GameScreen/landingChallenge.js';
import { canBet, closeGift, describeBet, getResultDrinks, placeBet, stepParty } from '../app/GameScreen/party.js';

const routeStops = normalizeCountryStops(buildChristmasRoute());
const teamIds = ['team1', 'team2', 'team3'];
const members = Object.fromEntries(teamIds.map((teamId) => [teamId, Object.fromEntries(
  [1, 2, 3, 4].map((n) => [`${teamId}-p${n}`, { name: `${teamId} speler ${n}` }])
)]));
const progress = () => Object.fromEntries(teamIds.map((id) => [id, { playerDrinks: {} }]));

test('the christmas route is valid, long and ends in Greece', () => {
  assert.equal(routeStops.length, 25);
  assert.equal(routeStops.at(-1).id, 'greece');
  assert.ok(validateGeneratedRoute(routeStops));
});

test('every party card has an outcome to bet on', () => {
  for (let stopIndex = 1; stopIndex < routeStops.length - 1; stopIndex += 1) {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const { challenge } = resolveLandingChallenge({
        betaScenario: buildChristmasScenario(), actionId: `${seed}${stopIndex}`, current: { teamProgress: {} },
        difficulty: 'medium', monumentPool: [], players: [{ playerId: 'p1', name: 'A' }, { playerId: 'p2', name: 'B' }],
        requiredTeamIds: teamIds, routeStops, startedAt: 0, stopIndex, teamId: 'team1', fromLeg: stopIndex - 1, timerPace: 'relaxed',
      });
      assert.ok(challenge.type || challenge.targeting?.role, `${routeStops[stopIndex].id}: ${challenge.id}`);
    }
  }
});

test('bets are locked, settle once and make someone drink', () => {
  let game = {
    phase: 'challenge', activeTeamId: 'team1', turnNumber: 1, sessionId: 's', teamProgress: progress(),
    challengeId: 'x', challengeRound: { stage: 'playing', selectedPlayerId: 'team1-p2' },
  };
  game = stepParty(game, members);
  assert.ok(!canBet(game, 'team1'));
  game = placeBet(game, { teamId: 'team2', success: true, sips: 2 });
  game = placeBet(game, { teamId: 'team3', success: false, sips: 3 });
  assert.equal(placeBet(game, { teamId: 'team2', success: false, sips: 1 }), undefined);
  game = stepParty({ ...game, challengeRound: { ...game.challengeRound, stage: 'result', result: 'completed' } }, members);
  assert.equal(game.teamProgress.team1.playerDrinks['team1-p2'].drinks, 2);
  assert.equal(Object.values(game.teamProgress.team3.playerDrinks).reduce((total, player) => total + player.drinks, 0), 3);
  assert.deepEqual(game.party.betResult.bets.map(({ teamId, won, sips }) => ({ teamId, won, sips })), [
    { teamId: 'team2', won: true, sips: 2 }, { teamId: 'team3', won: false, sips: 3 },
  ]);
  assert.equal(stepParty(game, members), undefined);
});

test('the result sign lists the penalty and the bets', () => {
  const getLabel = (teamId) => `Team ${teamId.slice(-1)}`;
  const bets = [{ teamId: 'team2', won: true, name: 'Anna', sips: 1 }];
  const challenge = {
    stage: 'result', selectedPlayerName: 'Anna', resolvedPenaltySips: 2, drinkRules: { success: 'none', failure: 'wholeTeam' },
  };
  const drinks = (result, extra) => getResultDrinks({
    bets, challenge: { ...challenge, result, ...extra }, getLabel, teamId: 'team1',
  }).map(({ name, reason, sips }) => [name, reason, sips]);
  assert.equal(describeBet(bets[0], getLabel), 'Team 2 gokte juist: Anna drinkt 1');
  assert.deepEqual(drinks('completed'), [['Anna', 'Team 2 gokte juist', 1]]);
  assert.deepEqual(drinks('failed'), [['Heel Team 1', 'Opdracht mislukt', 2], ['Anna', 'Team 2 gokte juist', 1]]);
  assert.deepEqual(drinks('missed', { type: 'personal-match', drinkRules: undefined })[0], ['Team 1', 'Iedereen behalve Anna', 2]);
});

test('each finished round opens exactly one gift and nobody gets two', () => {
  let game = { phase: 'waiting', activeTeamId: 'team1', turnNumber: 1, sessionId: 's', teamProgress: progress() };
  game = stepParty(game, members);
  const winners = [];
  for (let turn = 2; turn <= 37; turn += 1) {
    game = stepParty({ ...game, turnNumber: turn, activeTeamId: teamIds[(turn - 1) % 3] }, members);
    assert.equal(Boolean(game.party.gift), turn % 3 === 1, `turn ${turn}`);
    if (game.party.gift) {
      winners.push(game.party.gift.playerId);
      game = closeGift(game, game.party.gift.number);
    }
  }
  assert.equal(new Set(winners).size, 12);
});

test('gifts left at the finish open one after another', () => {
  let game = stepParty({ phase: 'done', activeTeamId: 'team1', turnNumber: 9, sessionId: 's', teamProgress: progress() }, members);
  let opened = 0;
  for (;;) {
    const next = stepParty(game, members);
    if (!next) break;
    game = closeGift(next, next.party.gift.number);
    opened += 1;
  }
  assert.equal(opened, 12);
});
