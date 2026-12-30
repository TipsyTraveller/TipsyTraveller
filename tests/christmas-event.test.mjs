import test from 'node:test';
import assert from 'node:assert/strict';

import { buildChristmasRoute, buildChristmasScenario } from '../app/GameScreen/constants/christmasEvent.js';
import {
  createChristmasPlan, createChristmasRoomSnapshot, getChristmasAssignmentKey, getChristmasContentOptions,
  validateChristmasPlan,
} from '../app/GameScreen/constants/christmasPlan.js';
import {
  DICE_RESULT_DURATION,
  DICE_THROW_DURATION,
  getSyncedDicePhase,
  HOST_THROW_BUFFER,
} from '../app/GameScreen/constants/diceBounds.js';
import { DEFAULT_COUNTRY_STOPS, resolveGameRouteStops, validateGeneratedRoute } from '../app/GameScreen/constants/countryStops.js';
import { createRouteModel } from '../app/GameScreen/constants/route.js';
import { FAST_DICE_TIMING_MULTIPLIER } from '../app/GameScreen/constants/roomRules.js';
import { getRollTiming } from '../app/GameScreen/gameplayState.js';
import { resolveLandingChallenge } from '../app/GameScreen/landingChallenge.js';
import { addDrinksByRule, getDrinkRecipientNames } from '../app/GameScreen/drinkLedger.js';
import { fitText } from '../app/GameScreen/fitText.js';
import { canBet, closeGift, describeBet, getResultDrinks, placeBet, stepParty } from '../app/GameScreen/party.js';

const routeStops = resolveGameRouteStops({ routeStops: buildChristmasRoute() });
const teamIds = ['team1', 'team2', 'team3'];
const members = Object.fromEntries(teamIds.map((teamId) => [teamId, Object.fromEntries(
  [1, 2, 3, 4].map((n) => [`${teamId}-p${n}`, { name: `${teamId} speler ${n}` }])
)]));
const progress = () => Object.fromEntries(teamIds.map((id) => [id, { playerDrinks: {} }]));

test('the christmas route is valid, long and ends in Greece', () => {
  assert.equal(routeStops.length, 25);
  assert.equal(routeStops[0].id, 'iceland');
  assert.equal(routeStops.at(-1).id, 'greece');
  assert.ok(validateGeneratedRoute(routeStops));
});

test('the Christmas road passes through every badge without crossing itself', () => {
  const { curve, markers, stopProgress } = createRouteModel(routeStops);
  markers.forEach((marker, index) => {
    assert.ok(curve.getPointAt(stopProgress[index]).distanceTo(marker) < 1e-6, routeStops[index].id);
  });

  const points = curve.getSpacedPoints(600);
  const side = (a, b, point) => (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
  for (let first = 0; first < points.length - 1; first += 1) {
    const [a, b] = [points[first], points[first + 1]];
    for (let second = first + 2; second < points.length - 1; second += 1) {
      const [c, d] = [points[second], points[second + 1]];
      assert.ok(
        side(a, b, c) * side(a, b, d) >= 0 || side(c, d, a) * side(c, d, b) >= 0,
        `road segments ${first} and ${second} cross`
      );
    }
  }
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

test('every playable Christmas stop has three different fixed assignments and playable rounds', () => {
  const plan = createChristmasPlan();
  const snapshot = createChristmasRoomSnapshot(plan);
  const stops = resolveGameRouteStops(snapshot);
  assert.deepEqual(createChristmasPlan(), plan);
  assert.equal(Object.keys(snapshot.eventScenario.stops).length, stops.length - 2);
  const assignments = Object.values(plan.stops).flatMap(Object.values);
  assert.equal(assignments.length, 69);
  assert.equal(new Set(assignments.map(getChristmasAssignmentKey)).size, assignments.length);
  assert.equal(assignments.filter(({ title }) => title).length, 15);

  const typesByTeam = Object.fromEntries(teamIds.map((teamId) => [teamId, new Set()]));
  const quizCountByTeam = Object.fromEntries(teamIds.map((teamId) => [teamId, 0]));
  for (const stop of stops.slice(1, -1)) {
    const stopAssignments = Object.values(plan.stops[stop.id]);
    assert.equal(new Set(stopAssignments.map(getChristmasAssignmentKey)).size, 3);
    assert.ok(stopAssignments.filter(({ type }) => type === 'quiz').length <= 1);
    for (const teamId of teamIds) {
      const expected = snapshot.eventScenario.stops[stop.id][teamId];
      const landing = resolveLandingChallenge({
        betaScenario: snapshot.eventScenario, actionId: 'fixed', current: { teamProgress: {} },
        difficulty: 'medium', monumentPool: [],
        players: [{ playerId: 'p1', name: 'A' }, { playerId: 'p2', name: 'B' }],
        requiredTeamIds: teamIds, routeStops: stops, startedAt: 0,
        stopIndex: stop.order, teamId, fromLeg: stop.order - 1, timerPace: 'relaxed',
      });
      assert.equal(landing.challenge.id, expected.challengeId);
      assert.ok(landing.challengeRound, `${stop.id}/${teamId}`);
      typesByTeam[teamId].add(landing.challenge.type || 'text');
      const content = expected.fixedContent;
      if (content?.monument) assert.equal(landing.challengeRound.monumentId, content.monument.id);
      if (content?.word) assert.equal(landing.challengeRound.secretWord, content.word);
      if (content?.question) assert.equal(landing.challengeRound.personalQuestionId, content.question.id);
      if (content?.round) assert.equal(landing.challengeRound.sizeRoundId, content.round.id);
      if (content?.type === 'quiz') {
        quizCountByTeam[teamId] += 1;
        assert.deepEqual(landing.challengeRound.quizOptions, content.options);
        assert.equal(landing.challengeRound.quizCorrectIndex, content.correctIndex);
      }
    }
  }
  for (const teamId of teamIds) {
    assert.equal(quizCountByTeam[teamId], 2);
    assert.deepEqual(typesByTeam[teamId], new Set(['geoGuessr', 'sizeItUp', 'personalMatch', 'countryWordGuess', 'text', 'quiz']));
  }
});

test('different teams can play the same Christmas minigame with fixed, different content', () => {
  const plan = createChristmasPlan();
  const stop = routeStops[1];
  const challengeId = 'guess-country-word';
  const [first, second] = getChristmasContentOptions(stop, challengeId);
  plan.stops[stop.id] = {
    team1: { challengeId, contentId: first.id },
    team2: { challengeId, contentId: second.id },
    team3: { title: 'Wintertest', prompt: 'Verzin een kerstgroet.' },
  };
  const snapshot = JSON.parse(JSON.stringify(createChristmasRoomSnapshot(validateChristmasPlan(plan))));
  const stops = resolveGameRouteStops(snapshot);

  const land = (teamId, actionId) => resolveLandingChallenge({
    betaScenario: snapshot.eventScenario, actionId,
    current: { teamProgress: { team1: { currentLeg: 1 } }, usedChallengeKeys: [`${stop.id}:${challengeId}`] },
    difficulty: 'medium', monumentPool: [],
    players: [{ playerId: 'p1', name: 'A' }, { playerId: 'p2', name: 'B' }],
    requiredTeamIds: teamIds, routeStops: stops, startedAt: 0, stopIndex: 1, teamId, fromLeg: 0,
    timerPace: 'relaxed',
  });

  assert.equal(land('team1', 'first-turn').challengeRound.secretWord, first.id);
  assert.equal(land('team2', 'later-turn').challengeRound.secretWord, second.id);
  assert.equal(land('team1', 'retry').challengeRound.secretWord, first.id);
  assert.equal(land('team3', 'text-turn').challenge.prompt, 'Verzin een kerstgroet.');
  assert.equal(land('team3', 'text-turn').challengeRound.stage, 'playing');

  plan.stops[stop.id].team2 = plan.stops[stop.id].team1;
  assert.throws(() => validateChristmasPlan(plan), /al gekozen/);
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
  assert.deepEqual(drinks('completed'), [['Team 2', 'Gokte juist', 1]]);
  assert.deepEqual(drinks('failed'), [['Heel Team 1', 'Opdracht mislukt', 2], ['Team 2', 'Gokte juist', 1]]);
  assert.deepEqual(
    drinks('completed', { drinkRules: { success: 'target' } })[0], ['Team 1', 'Opdracht gelukt', 2]
  );
  const [wrongGuess] = getResultDrinks({
    bets: [{ teamId: 'team3', won: false, name: 'Bram', sips: 3 }], challenge: { ...challenge, result: 'completed' }, getLabel, teamId: 'team1',
  });
  assert.deepEqual(wrongGuess, { key: 'team3', teamId: 'team3', name: 'Team 3', sips: 3, reason: 'Gokte fout' });
  assert.deepEqual(drinks('missed', { type: 'personalMatch', drinkRules: undefined })[0], ['Team 1', 'Iedereen behalve Anna', 2]);
});

test('in a Christmas room a guessed word is for the other teams, a missed one for the whole team', () => {
  const party = {
    team1: { a: { name: 'Anna' }, b: { name: 'Bram' } }, team2: { c: { name: 'Cleo' } }, team3: { d: { name: 'Daan' } },
  };
  const land = (betaScenario, stops) => resolveLandingChallenge({
    betaScenario, routeStops: stops, stopIndex: stops.findIndex(({ id }) => id === 'france'), teamId: 'team1',
    actionId: 'word', current: { teamProgress: {} }, difficulty: 'medium', requiredTeamIds: teamIds, startedAt: 1, fromLeg: 0,
    players: [{ playerId: 'a', name: 'Anna' }, { playerId: 'b', name: 'Bram' }],
  }).challengeRound;
  const snapshot = createChristmasRoomSnapshot();
  const round = land(snapshot.eventScenario, resolveGameRouteStops(snapshot));
  assert.equal(round.secretWord, 'croissant');
  assert.deepEqual(round.drinkRules, { success: 'opponents', failure: 'wholeTeam' });
  const names = (rule) => getDrinkRecipientNames({
    playerId: 'a', playerName: 'Anna', rule, teamId: 'team1', teamMembers: party,
    teamLabels: { team1: 'Rood', team2: 'Groen', team3: 'Blauw' },
  });
  assert.deepEqual(names(round.drinkRules.success), ['Groen', 'Blauw']);
  assert.deepEqual(names(round.drinkRules.failure), ['Anna', 'Bram']);
  assert.deepEqual(names('target'), ['Anna']);
  assert.deepEqual(names('teamExceptTarget'), ['Bram']);
  assert.deepEqual(names('none'), []);

  const drinks = (rule) => {
    const progress = addDrinksByRule({
      amount: 2, playerId: 'a', rule, teamId: 'team1', teamMembers: party, teamProgress: { team1: {}, team2: {}, team3: {} },
    });
    return Object.values(progress).flatMap(({ playerDrinks }) => Object.values(playerDrinks || {}))
      .filter((player) => player.drinks).map((player) => `${player.name} ${player.drinks}`);
  };
  assert.deepEqual(drinks(round.drinkRules.success), ['Cleo 2', 'Daan 2']);
  assert.deepEqual(drinks(round.drinkRules.failure), ['Anna 2', 'Bram 2']);
  // The normal game keeps its own rule.
  const france = DEFAULT_COUNTRY_STOPS.find(({ id }) => id === 'france');
  const words = france.challenges.filter(({ type }) => type === 'countryWordGuess');
  assert.deepEqual(land(null, [{ ...france, challenges: words }]).drinkRules, { success: 'teamExceptTarget', failure: 'target' });
});

test('names on the result sign shrink or wrap instead of being cut off', () => {
  const box = { max: 32, width: 262, height: 42 };
  assert.deepEqual(fitText('TEAM 1', box), { text: 'TEAM 1', lines: 1, fontSize: 32 });
  assert.equal(fitText('DE GLÜHWEINDRINKERS', { ...box, width: 320 }).lines, 1);
  assert.equal(fitText('DE VROLIJKE GLÜHWEINDRINKERS', box).text, 'DE VROLIJKE\nGLÜHWEINDRINKERS');
  const long = fitText('WWWWWWWWWWWWWWWWWWWW', box);
  assert.equal(long.lines, 1);
  assert.ok(long.fontSize * 20 * 1.25 <= box.width);
  assert.ok(fitText('', box).fontSize > 0);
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

test('synced dice phase stays in lockstep with startedAt and skips stale throws', () => {
  assert.deepEqual(getSyncedDicePhase({ elapsedSeconds: -0.2 }), { mode: 'throwing', elapsed: 0 });
  assert.deepEqual(getSyncedDicePhase({ elapsedSeconds: 0.35 }), { mode: 'throwing', elapsed: 0.35 });

  const inResult = getSyncedDicePhase({ elapsedSeconds: DICE_THROW_DURATION + 0.25 });
  assert.equal(inResult.mode, 'result');
  assert.ok(Math.abs(inResult.elapsed - 0.25) < 1e-9);

  assert.deepEqual(
    getSyncedDicePhase({ elapsedSeconds: DICE_THROW_DURATION + DICE_RESULT_DURATION + 0.01 }),
    { mode: 'hidden', elapsed: 0 }
  );

  const fastResultDuration = DICE_RESULT_DURATION * FAST_DICE_TIMING_MULTIPLIER;
  assert.deepEqual(
    getSyncedDicePhase({
      elapsedSeconds: DICE_THROW_DURATION + fastResultDuration + 0.01,
      resultDuration: fastResultDuration,
    }),
    { mode: 'hidden', elapsed: 0 }
  );
});

test('host-screen roll timing matches throw + result duration for normal and fast dice', () => {
  const routeModel = createRouteModel(routeStops);
  const normal = getRollTiming({
    fromLeg: 0,
    targetLeg: 2,
    hostScreen: true,
    roomRules: { fastDiceAnimations: false },
    routeModel,
    now: 10000,
  });
  const expectedNormalMs = (DICE_THROW_DURATION + DICE_RESULT_DURATION + HOST_THROW_BUFFER) * 1000;
  assert.equal(normal.startedAt, 10000);
  assert.equal(normal.movementStartsAt, 10000 + expectedNormalMs);
  assert.ok(normal.movementEndsAt > normal.movementStartsAt);

  const fast = getRollTiming({
    fromLeg: 0,
    targetLeg: 2,
    hostScreen: true,
    roomRules: { fastDiceAnimations: true },
    routeModel,
    now: 10000,
  });
  const expectedFastMs = (
    DICE_THROW_DURATION + DICE_RESULT_DURATION * FAST_DICE_TIMING_MULTIPLIER + HOST_THROW_BUFFER
  ) * 1000;
  assert.equal(fast.movementStartsAt, 10000 + expectedFastMs);
  assert.ok(fast.movementStartsAt < normal.movementStartsAt);
});
