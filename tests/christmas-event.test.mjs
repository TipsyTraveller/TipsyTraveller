import test from 'node:test';
import assert from 'node:assert/strict';

import { buildChristmasRoute, buildChristmasScenario, withPartyRules } from '../app/GameScreen/constants/christmasEvent.js';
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
import { compareTeamStandings, getRollTiming, getTeamScore } from '../app/GameScreen/gameplayState.js';
import { createRoadblockEvent, createRoadblockMovementPath, createRoadblockRouteModel } from '../app/GameScreen/constants/roadblocks.js';
import { getTeamDrinkTotal } from '../app/GameScreen/drinkLedger.js';
import { setLanguage } from '../app/shared/i18n/core.js';
import { resolveLandingChallenge } from '../app/GameScreen/landingChallenge.js';
import { addDrinksByRule, getDrinkRecipientNames } from '../app/GameScreen/drinkLedger.js';
import { fitText } from '../app/GameScreen/fitText.js';
import { canBet, closeGift, getResultDrinks, getResultVerdict, placeBet, stepParty } from '../app/GameScreen/party.js';
import { createMultiplayerHarness } from '../scripts/test-support/multiplayerHarness.mjs';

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

test('every Christmas stop after the start, the finish included, has three different fixed assignments and playable rounds', () => {
  const plan = createChristmasPlan();
  const snapshot = createChristmasRoomSnapshot(plan);
  const stops = resolveGameRouteStops(snapshot);
  assert.deepEqual(createChristmasPlan(), plan);
  assert.equal(stops.at(-1).id, 'greece');
  assert.equal(Object.keys(snapshot.eventScenario.stops).length, stops.length - 1);
  const assignments = Object.values(plan.stops).flatMap(Object.values);
  assert.equal(assignments.length, 72);
  // Hive Mind is the only card that repeats: every team can land on it once.
  for (const teamId of teamIds) {
    assert.equal(Object.values(plan.stops).filter((stop) => stop[teamId].kind === 'hiveMind').length, 1, teamId);
  }
  assert.equal(new Set(assignments.map(getChristmasAssignmentKey)).size, assignments.length - 2);
  assert.equal(assignments.filter(({ title, type }) => title && !type).length, 0, 'the bundled route has no plain text cards');

  const typesByTeam = Object.fromEntries(teamIds.map((teamId) => [teamId, new Set()]));
  const quizCountByTeam = Object.fromEntries(teamIds.map((teamId) => [teamId, 0]));
  for (const stop of stops.slice(1)) {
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
      if (content?.type === 'countryWordGuess') assert.equal(landing.challengeRound.secretWord, content.word);
      if (content?.kind === 'charades') assert.equal(landing.challengeRound.activityWord, content.word);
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
    assert.deepEqual(typesByTeam[teamId], new Set(['geoGuessr', 'sizeItUp', 'personalMatch', 'countryWordGuess', 'quiz', 'partyActivity']));
  }
});

test('a plan saved before Greece had assignments gets the bundled ones', () => {
  const plan = createChristmasPlan();
  const { greece } = plan.stops;
  delete plan.stops.greece;
  assert.deepEqual(validateChristmasPlan(JSON.parse(JSON.stringify(plan))).stops.greece, greece);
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

for (const solo of [false, true]) {
  test(`Christmas FR-03 ${solo ? 'lets a solo team move on' : 'runs the secret handoff and timed guess'}`, async () => {
    const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });
    const stopIndex = h.routeModel.countryStops.findIndex(({ id }) => id === 'france');
    const { gameplay } = h.room;
    gameplay.activeTeamId = 'team2';
    gameplay.teamProgress.team2.currentLeg = stopIndex - 1;
    if (solo) {
      delete h.members.team2['team2-p1'];
      delete h.members.team2['team2-p2'];
    }

    assert.equal(await h.client().submitRoll(1), true);
    const movement = h.room.gameplay.currentAction;
    h.setTime(movement.movementEndsAt + 1000);
    assert.equal(await h.client().completeMovement(movement.id), true);
    assert.equal(h.room.gameplay.challengeId, 'personal-match');

    const round = () => h.room.gameplay.challengeRound;
    const startAnswering = { type: 'startPersonalAnswering' };
    if (solo) {
      assert.deepEqual(round(), { stage: 'result', resolvedPenaltySips: 0 });
      assert.equal(canBet(h.room.gameplay, 'team1'), false);
      assert.equal(await h.client().updateChallenge(startAnswering), false);
      assert.equal(h.room.gameplay.usedPersonalQuestionIds.includes('romantic-surprise'), false);
    } else {
      assert.equal(round().stage, 'handoff');
      assert.equal(round().selectedPlayerName, 'team2 player 0');
      assert.equal(round().personalQuestionId, 'romantic-surprise');
      assert.equal(await h.client('team1').updateChallenge(startAnswering), false);
      assert.equal(await h.client().updateChallenge(startAnswering), true);
      assert.equal(round().stage, 'answering');
      assert.equal(await h.client().updateChallenge({ type: 'submitPersonalAnswer', answerIndex: 1 }), true);
      assert.equal(round().stage, 'returnPhone');
      assert.equal(round().guessStartedAt, null);
      assert.equal(await h.client().updateChallenge({ type: 'startPersonalGuessing' }), true);
      assert.equal(round().stage, 'guessing');
      assert.ok(round().guessStartedAt > 0);
      assert.equal(await h.client().updateChallenge({ type: 'submitPersonalGuess', guessIndex: 1 }), true);
      assert.equal(round().result, 'matched');
      assert.equal(round().pointsAwarded, 10);
      assert.equal(getTeamDrinkTotal(h.room.gameplay.teamProgress.team2.playerDrinks), 0);
    }
    assert.equal(await h.client().completeChallenge(), true);
    assert.equal(h.room.gameplay.activeTeamId, 'team3');
  });
}

test('bets are locked, settle once and make a whole team drink', () => {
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
  const sips = (teamId) => Object.values(game.teamProgress[teamId].playerDrinks || {}).map(({ drinks }) => drinks);
  assert.deepEqual(sips('team1'), Object.keys(members.team1).map(() => 2));
  assert.deepEqual(sips('team2').filter(Boolean), []);
  assert.deepEqual(sips('team3'), Object.keys(members.team3).map(() => 3));
  assert.deepEqual(game.party.betResult.bets.map(({ teamId, won, sips }) => ({ teamId, won, sips })), [
    { teamId: 'team2', won: true, sips: 2 }, { teamId: 'team3', won: false, sips: 3 },
  ]);
  assert.equal(stepParty(game, members), undefined);
});

test('Christmas word scores and team sips settle with the bets before the turn can advance', async () => {
  const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });
  await h.land('countryWordGuess');
  const initial = h.room.gameplay;
  assert.equal(initial.challengeRound.secretWord.toLowerCase(), 'croissant');
  const { turnNumber } = initial;
  assert.equal(placeBet(initial, { teamId: 'team2', success: true, sips: 2, turnNumber: turnNumber - 1 }), undefined);
  h.room.gameplay = placeBet(initial, { teamId: 'team2', success: true, sips: 2, turnNumber });
  h.room.gameplay = placeBet(h.room.gameplay, { teamId: 'team3', success: false, sips: 3, turnNumber });

  assert.equal(await h.client().updateChallenge('start'), true);
  assert.equal(await h.client().updateChallenge('guessed'), true);
  const resolved = h.room.gameplay;
  const { resolvedPenaltySips } = resolved.challengeRound;
  assert.equal(resolved.teamProgress.team1.score, initial.teamProgress.team1.score + 10);
  assert.equal(resolved.teamProgress.team1.challengePoints, 10);
  assert.deepEqual(Object.values(resolved.teamProgress.team1.playerDrinks).map(({ drinks }) => drinks), [2, 2, 2]);
  const winningRivalSips = Object.values(resolved.teamProgress.team2.playerDrinks).map(({ drinks }) => drinks);
  assert.deepEqual(winningRivalSips, [resolvedPenaltySips, resolvedPenaltySips, resolvedPenaltySips]);
  const losingRivalSips = Object.values(resolved.teamProgress.team3.playerDrinks).map(({ drinks }) => drinks);
  assert.deepEqual(losingRivalSips, Array(3).fill(resolvedPenaltySips + 3));
  assert.equal(resolved.party.settledTurn, turnNumber);
  assert.equal(await h.client().updateChallenge('guessed'), false);
  assert.equal(stepParty(h.room.gameplay, h.members), undefined);
  assert.equal(await h.client().completeChallenge(), true);
  assert.deepEqual(h.room.gameplay.teamProgress, resolved.teamProgress);
});

test('a solo team can move past a fixed Christmas word challenge', async () => {
  const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });
  delete h.members.team1['team1-p1'];
  delete h.members.team1['team1-p2'];
  await h.land('countryWordGuess');
  assert.equal(h.room.gameplay.challengeRound.stage, 'result');
  assert.equal(canBet(h.room.gameplay, 'team2'), false);
  assert.equal(await h.client().completeChallenge(), true);
});

test('Christmas drink adjustments update personal and team totals without changing points', async () => {
  const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });
  const progress = () => h.room.gameplay.teamProgress.team1;
  const score = getTeamScore({ currentLeg: 3, challengePoints: 10 });
  Object.assign(progress(), { score, currentLeg: 3, challengePoints: 10 });
  const adjust = (delta, playerId) => h.client().adjustDrinks({ teamId: 'team1', delta, playerId });
  assert.equal(await adjust(1), true);
  assert.equal(await adjust(2, 'team1-p1'), true);
  assert.equal(await adjust(-4, 'team1-p0'), true);
  assert.equal(await adjust(-1, 'team1-p0'), false);
  assert.deepEqual(Object.values(progress().playerDrinks).map(({ drinks }) => drinks), [0, 3, 1]);
  assert.equal(getTeamDrinkTotal(progress().playerDrinks), 4);
  assert.equal(progress().score, score);
  assert.equal(progress().challengePoints, 10);
});

test('each Christmas finish approach has a detour that rejoins at its next stop', () => {
  const routeModel = createRouteModel(routeStops);
  for (let fromLeg = routeModel.finalStopIndex - 5; fromLeg < routeModel.finalStopIndex; fromLeg += 1) {
    const targetLeg = fromLeg + 1;
    const event = createRoadblockEvent({
      action: { id: `test-${fromLeg}`, teamId: 'team1', fromLeg, targetLeg },
      routeModel, christmas: true, turnNumber: 10,
    });
    const path = createRoadblockRouteModel(createRoadblockMovementPath({ event, routeModel, type: 'detour' }));
    assert.equal(path.finalStopIndex, 3);
    assert.equal(path.countryStops[0].id, routeStops[fromLeg].id);
    assert.equal(path.countryStops[3].id, routeStops[targetLeg].id);
    assert.ok(path.length > routeModel.stopDistances[targetLeg] - routeModel.stopDistances[fromLeg]);
  }
});

for (const resolution of ['completed', 'timeout']) {
  test(`Christmas uses only one late barrier after ${resolution}`, async () => {
    const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });
    const finalLeg = h.routeModel.finalStopIndex;
    const setLegs = (first, second, third) => {
      [first, second, third].forEach((currentLeg, index) => {
        Object.assign(h.room.gameplay.teamProgress[teamIds[index]], { currentLeg, score: getTeamScore({ currentLeg }) });
      });
    };
    const roll = () => h.client().submitRoll(1);
    const reachWaiting = () => {
      h.room.gameplay.phase = 'waiting';
      h.room.gameplay.activeTeamId = 'team1';
      h.room.gameplay.turnNumber += 3;
    };
    setLegs(finalLeg - 6, 8, 8);
    assert.equal(await roll(), true);
    assert.equal(h.room.gameplay.phase, 'moving');
    reachWaiting();
    setLegs(finalLeg - 1, finalLeg - 5, finalLeg - 8);
    assert.equal(await roll(), true);
    assert.equal(h.room.gameplay.phase, 'moving');
    reachWaiting();
    setLegs(finalLeg - 1, finalLeg - 6, finalLeg - 8);
    const before = structuredClone(h.room.gameplay.teamProgress);
    assert.equal(await roll(), true);
    assert.equal(h.room.gameplay.phase, 'roadblock');
    assert.ok(h.room.gameplay.roadblock.detourStops.length === 2);
    assert.equal(await h.client('team2').resolveRoadblock('challenge'), false);
    assert.equal(await h.client().resolveRoadblock('challenge'), true);
    const event = h.room.gameplay.roadblock;
    assert.equal(await h.client('team2').resolveRoadblock('timeout'), false);
    if (resolution === 'timeout') {
      h.setTime(event.challengeStartedAt + event.challenge.durationSeconds * 1000);
      assert.equal(await h.client().resolveRoadblock('completed'), false);
    }
    assert.equal(await h.client(resolution === 'timeout' ? 'team2' : 'team1').resolveRoadblock(resolution), true);
    assert.equal(h.room.gameplay.activeTeamId, 'team2');
    assert.equal(h.room.gameplay.teamProgress.team1.score, before.team1.score);
    assert.deepEqual(h.room.gameplay.teamProgress.team1.playerDrinks, before.team1.playerDrinks);

    reachWaiting();
    if (resolution === 'timeout') {
      assert.equal(await roll(), true);
      const checkpoint = h.room.gameplay.currentAction;
      assert.equal(checkpoint.detourSegmentType, 'waypoint');
      h.setTime(checkpoint.movementEndsAt + 1000);
      assert.equal(await h.client().completeMovement(checkpoint.id), true);
      assert.equal(h.room.gameplay.challengeRound.stage, 'playing');
      assert.equal(h.room.gameplay.teamProgress.team1.score, before.team1.score);
      assert.equal(await h.client().updateChallenge('COMPLETED'), true);
      assert.equal(await h.client().completeChallenge(), true);
      reachWaiting();
      assert.equal(await h.client().submitRoll(2), true);
    } else {
      assert.equal(await roll(), true);
    }
    const finish = h.room.gameplay.currentAction;
    h.setTime(finish.movementEndsAt + 1000);
    assert.equal(await h.client().completeMovement(finish.id), true);
    assert.equal(h.room.gameplay.teamProgress.team1.score, getTeamScore({ currentLeg: finalLeg, finishPosition: 1 }));
    assert.equal(h.room.gameplay.roadblockHistory.length, 1);
  });
}

test('Christmas ranks by team points and uses arrival order to break ties', () => {
  const first = { score: 270, currentLeg: 24, finishPosition: 1 };
  const second = { score: 275, currentLeg: 24, finishPosition: 2 };
  assert.ok(compareTeamStandings(first, second, true) > 0);
  assert.ok(compareTeamStandings(first, { ...second, score: 270 }, true) < 0);
  assert.ok(compareTeamStandings(first, second) < 0);
});

test('the result sign lists the penalty and the bets', (context) => {
  // The sign text is asserted in Dutch, the language the party edition is written in.
  setLanguage('nl');
  context.after(() => setLanguage('en'));
  const getLabel = (teamId) => `Team ${teamId.slice(-1)}`;
  const bets = [{ teamId: 'team2', won: true, sips: 1 }];
  const challenge = {
    stage: 'result', selectedPlayerName: 'Anna', resolvedPenaltySips: 2, drinkRules: { success: 'none', failure: 'wholeTeam' },
  };
  const drinks = (result, extra) => getResultDrinks({
    bets, challenge: { ...challenge, result, ...extra }, getLabel, teamId: 'team1',
  }).map(({ name, reason, sips }) => [name, reason, sips]);
  assert.deepEqual(drinks('completed'), [['Team 2', 'Gokte juist: Team 1 drinkt', 1]]);
  assert.deepEqual(drinks('failed'), [
    ['Team 1', 'Mislukt: Team 1 drinkt', 2], ['Team 2', 'Gokte juist: Team 1 drinkt', 1],
  ]);
  assert.deepEqual(
    drinks('guessed', { drinkRules: { success: 'opponents' } })[0], ['Team 1', 'Gelukt: andere teams drinken', 2]
  );
  assert.deepEqual(
    drinks('completed', { type: 'partyActivity', activityKind: 'hiveMind', hiveMisses: 3 })[0],
    ['Team 1', '3 keer gemist: Team 1 drinkt', 3]
  );
  assert.deepEqual(
    drinks('completed', { drinkRules: { success: 'target' } })[0], ['Team 1', 'Gelukt: Team 1 drinkt', 2]
  );
  const [wrongGuess] = getResultDrinks({
    bets: [{ teamId: 'team3', won: false, sips: 3 }], challenge: { ...challenge, result: 'completed' }, getLabel, teamId: 'team1',
  });
  assert.deepEqual(wrongGuess, { key: 'team3', teamId: 'team3', name: 'Team 3', sips: 3, reason: 'Gokte fout: Team 3 drinkt' });
  assert.deepEqual(drinks('missed', { type: 'personalMatch', drinkRules: undefined })[0], ['Team 1', 'Mislukt: Team 1 drinkt', 2]);
  assert.deepEqual(drinks('matched', { type: 'personalMatch', drinkRules: { success: 'none', failure: 'wholeTeam' } }), drinks('completed'));
});

test('the result sign covers every kind of challenge, with its answer', (context) => {
  // The sign text is asserted in Dutch, the language the party edition is written in.
  setLanguage('nl');
  context.after(() => setLanguage('en'));
  const getLabel = (teamId) => `Team ${teamId.slice(-1)}`;
  const verdict = (challenge) => {
    const sign = getResultVerdict({ stage: 'result', ...challenge }, getLabel);
    return sign && [sign.success, sign.verdict, sign.detail];
  };
  assert.equal(getResultVerdict({ stage: 'playing', type: 'geoGuessr', guesses: {} }, getLabel), null);
  assert.equal(verdict({}), null);
  assert.deepEqual(verdict({ result: 'completed' }), [true, 'Gelukt!', null]);
  assert.deepEqual(verdict({ type: 'countryWordGuess', result: 'timeout', secretWord: 'ski lift' }), [false, 'Mislukt!', 'Het woord: skilift']);
  assert.deepEqual(
    verdict({ type: 'personalMatch', result: 'missed', personalQuestionOptions: ['A', 'B'], selectedAnswerIndex: 0, teamGuessIndex: 1 }),
    [false, 'Mislukt!', 'Antwoord: A. Team koos: B']
  );
  const weather = {
    type: 'partyActivity', activityKind: 'weatherSips', result: 'completed', celsius: 3, weatherLocation: { city: 'Praag' },
    weatherSips: 3,
  };
  assert.deepEqual(verdict(weather), [true, '3 °C', 'Praag']);
  assert.deepEqual(
    getResultDrinks({ challenge: { stage: 'result', ...weather, resolvedPenaltySips: 0 }, getLabel, teamId: 'team1' })
      .map(({ name, reason, sips }) => [name, reason, sips]),
    [[getLabel('team1'), '3 °C: onderling te verdelen', 3]]
  );

  const duel = {
    type: 'geoGuessr', stage: 'result', winnerTeamIds: ['team2'], monumentName: 'Atomium', monumentCity: 'Brussel', resolvedPenaltySips: 2,
    guesses: { team1: { distanceKm: 900 }, team2: { distanceKm: 40 }, team3: { distanceKm: 120 } },
  };
  assert.deepEqual(verdict(duel), [true, 'Team 2 wint!', 'Atomium, Brussel']);
  assert.deepEqual(getResultDrinks({ challenge: duel, getLabel, teamId: 'team1' }).map(({ name, reason, sips }) => [name, reason, sips]), [
    ['Team 1', '900 km ernaast: Team 1 drinkt', 2], ['Team 3', '120 km ernaast: Team 3 drinkt', 2],
  ]);
});

test('party sips are for whole teams and a guessed team match costs nothing', () => {
  const rules = (type, drinkRules) => withPartyRules({ type, drinkRules }).drinkRules;
  const match = { success: 'target', failure: 'teamExceptTarget' };
  assert.deepEqual(rules('personalMatch', match), { success: 'none', failure: 'wholeTeam' });
  assert.deepEqual(rules(undefined, match), { success: 'wholeTeam', failure: 'wholeTeam' });
  assert.deepEqual(rules(undefined, { success: 'none', failure: 'opponents' }), { success: 'none', failure: 'opponents' });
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

test('the Christmas route holds no undefined value, which Firebase rejects', () => {
  const findUndefined = (value, path) => (
    value === undefined
      ? [path]
      : value && typeof value === 'object'
        ? Object.keys(value).flatMap((key) => findUndefined(value[key], `${path}.${key}`))
        : []
  );
  assert.deepEqual(findUndefined(buildChristmasRoute(), 'routeStops'), []);
});
