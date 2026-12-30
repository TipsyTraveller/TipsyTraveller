import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getInitialSelectionTeamName,
  isDefaultTeamName,
  isTeamNameValidForGame,
  normalizeTeamName,
} from '../app/CharacterSelection/teamName.js';
import { buildChristmasRoute, buildChristmasScenario, isChristmasGame } from '../app/GameScreen/constants/christmasEvent.js';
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
import { resolveLandingChallenge } from '../app/GameScreen/landingChallenge.js';
import { addDrinksByRule, getDrinkRecipientNames } from '../app/GameScreen/drinkLedger.js';
import { fitText } from '../app/GameScreen/fitText.js';
import { canBet, closeGift, describeBet, getResultDrinks, placeBet, stepParty } from '../app/GameScreen/party.js';
import { createMultiplayerHarness } from '../scripts/test-support/multiplayerHarness.mjs';

const routeStops = resolveGameRouteStops({ routeStops: buildChristmasRoute() });
const teamIds = ['team1', 'team2', 'team3'];
const members = Object.fromEntries(teamIds.map((teamId) => [teamId, Object.fromEntries(
  [1, 2, 3, 4].map((n) => [`${teamId}-p${n}`, { name: `${teamId} speler ${n}` }])
)]));
const progress = () => Object.fromEntries(teamIds.map((id) => [id, { playerDrinks: {} }]));

test('isChristmasGame identifies Christmas rooms across event and scenario shapes', () => {
  assert.equal(isChristmasGame({ event: 'christmas' }), true);
  assert.equal(isChristmasGame({ eventScenario: buildChristmasScenario() }), true);
  assert.equal(isChristmasGame({ betaScenario: buildChristmasScenario() }), true);
  assert.equal(isChristmasGame({ duration: 'long' }), false);
  assert.equal(isChristmasGame(null), false);
});

test('Christmas rooms require a custom team name before selecting a ride', () => {
  const christmasRooms = [
    { event: 'christmas' },
    { eventScenario: buildChristmasScenario() },
    { betaScenario: buildChristmasScenario() },
  ];
  const normalRoom = { duration: 'long' };

  assert.equal(normalizeTeamName('  De   Elfen  '), 'De Elfen');
  assert.equal(isDefaultTeamName('Team 1'), true);
  assert.equal(isDefaultTeamName(' team   2 '), true);
  assert.equal(isDefaultTeamName('TEAM3'), true);
  assert.equal(isDefaultTeamName('Team Kerst'), false);

  for (const room of christmasRooms) {
    assert.equal(isTeamNameValidForGame(room, ''), false);
    assert.equal(isTeamNameValidForGame(room, '   '), false);
    assert.equal(isTeamNameValidForGame(room, 'Team 1'), false);
    assert.equal(isTeamNameValidForGame(room, 'team   2'), false);
    assert.equal(isTeamNameValidForGame(room, 'TEAM3'), false);
    assert.equal(isTeamNameValidForGame(room, 'De Elfen'), true);
    assert.equal(isTeamNameValidForGame(room, 'Team Kerst'), true);

    assert.equal(getInitialSelectionTeamName(room, 'team1'), '');
    assert.equal(getInitialSelectionTeamName(room, 'team1', 'Team 1'), '');
    assert.equal(getInitialSelectionTeamName(room, 'team1', 'De Elfen'), 'De Elfen');
    assert.equal(
      getInitialSelectionTeamName({ ...room, teamNames: { team1: 'Team 1' } }, 'team1'),
      ''
    );
    assert.equal(
      getInitialSelectionTeamName({ ...room, teamNames: { team1: 'Glühwein' } }, 'team1'),
      'Glühwein'
    );
  }

  assert.equal(isTeamNameValidForGame(normalRoom, ''), false);
  assert.equal(isTeamNameValidForGame(normalRoom, 'Team 1'), true);
  assert.equal(getInitialSelectionTeamName(normalRoom, 'team1'), 'Team 1');
  assert.equal(
    getInitialSelectionTeamName({ ...normalRoom, teamNames: { team1: 'Roadsters' } }, 'team1'),
    'Roadsters'
  );
});

test('the christmas route is valid, long and ends in Greece', () => {
  assert.equal(routeStops.length, 25);
  assert.equal(routeStops[0].id, 'iceland');
  assert.equal(routeStops.at(-1).id, 'greece');
  assert.ok(validateGeneratedRoute(routeStops));
});

test('Christmas room snapshots omit missing landmarks and preserve city landmarks', () => {
  const snapshot = createChristmasRoomSnapshot();
  assert.deepEqual(snapshot, JSON.parse(JSON.stringify(snapshot)));
  const byCountry = Object.fromEntries(snapshot.routeStops.map((stop) => [stop.id, stop]));
  assert.equal(Object.hasOwn(byCountry.ireland, 'landmark'), false);
  assert.equal(byCountry.finland.landmark, 'tampere');
  assert.equal(byCountry.estonia.landmark, 'rakvere');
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
  assert.equal(assignments.filter(({ title, type }) => title && !type).length, 12);

  const typesByTeam = Object.fromEntries(teamIds.map((teamId) => [teamId, new Set()]));
  const quizCountByTeam = Object.fromEntries(teamIds.map((teamId) => [teamId, 0]));
  const personalMatchCountByTeam = Object.fromEntries(teamIds.map((teamId) => [teamId, 0]));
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
      if (content?.type === 'countryWordGuess') assert.equal(landing.challengeRound.secretWord, content.word);
      if (content?.kind === 'charades') assert.equal(landing.challengeRound.activityWord, content.word);
      if (content?.type === 'personalMatch') {
        personalMatchCountByTeam[teamId] += 1;
        const { personalQuestionId, personalQuestionOptions, personalGuessOptionOrder } = landing.challengeRound;
        assert.equal(personalQuestionId, content.question.id);
        assert.deepEqual(personalQuestionOptions, content.question.options);
        assert.deepEqual([...personalGuessOptionOrder].sort(), [0, 1, 2, 3]);
        assert.ok(personalGuessOptionOrder.every((optionIndex, position) => optionIndex !== position));
      }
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
    assert.equal(personalMatchCountByTeam[teamId], 2);
    assert.deepEqual(typesByTeam[teamId], new Set(['geoGuessr', 'sizeItUp', 'personalMatch', 'countryWordGuess', 'text', 'quiz', 'partyActivity']));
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

test('older Christmas plans load with Dutch word choices', () => {
  const plan = createChristmasPlan();
  plan.stops.france.team1.contentId = 'croissant';
  const validated = validateChristmasPlan(plan);
  const translated = validated.stops.france.team1;

  assert.notEqual(translated.contentId, 'croissant');
  assert.deepEqual(validateChristmasPlan(validated), validated);
  const snapshot = createChristmasRoomSnapshot(plan);
  assert.equal(snapshot.eventScenario.stops.france.team1.fixedContent.word, translated.contentId);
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
      assert.equal(h.members.team2[round().selectedPlayerId]?.name, round().selectedPlayerName);
      assert.equal(round().personalQuestionId, 'romantic-surprise');
      assert.equal(await h.client('team1').updateChallenge(startAnswering), false);
      assert.equal(await h.client().updateChallenge(startAnswering), true);
      assert.equal(round().stage, 'answering');
      const guessOrder = [...round().personalGuessOptionOrder];
      assert.equal(await h.client().updateChallenge({ type: 'submitPersonalAnswer', answerIndex: 1 }), true);
      assert.equal(round().stage, 'returnPhone');
      assert.equal(round().guessStartedAt, null);
      assert.equal(await h.client().updateChallenge({ type: 'startPersonalGuessing' }), true);
      assert.equal(round().stage, 'guessing');
      assert.ok(round().guessStartedAt > 0);
      assert.deepEqual(round().personalGuessOptionOrder, guessOrder);
      const guessPosition = guessOrder.indexOf(1);
      assert.notEqual(guessPosition, 1);
      assert.equal(await h.client().updateChallenge({ type: 'submitPersonalGuess', guessIndex: guessOrder[guessPosition] }), true);
      assert.equal(round().result, 'matched');
      assert.equal(round().pointsAwarded, 10);
      for (const [id, player] of Object.entries(h.room.gameplay.teamProgress.team2.playerDrinks)) {
        assert.equal(player.drinks, id === round().selectedPlayerId ? round().resolvedPenaltySips : 0);
      }
    }
    assert.equal(await h.client().completeChallenge(), true);
    assert.equal(h.room.gameplay.activeTeamId, 'team3');
  });
}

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

test('Christmas word scores and personal sips settle with the bets before the turn can advance', async () => {
  const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });
  await h.land('countryWordGuess');
  const initial = h.room.gameplay;
  assert.equal(initial.challengeRound.secretWord, 'chocolademousse');
  const { turnNumber } = initial;
  assert.equal(placeBet(initial, { teamId: 'team2', success: true, sips: 2, turnNumber: turnNumber - 1 }), undefined);
  h.room.gameplay = placeBet(initial, { teamId: 'team2', success: true, sips: 2, turnNumber });
  h.room.gameplay = placeBet(h.room.gameplay, { teamId: 'team3', success: false, sips: 3, turnNumber });

  assert.equal(await h.client().updateChallenge('start'), true);
  assert.equal(await h.client().updateChallenge('guessed'), true);
  const resolved = h.room.gameplay;
  const { selectedPlayerId, resolvedPenaltySips } = resolved.challengeRound;
  assert.equal(resolved.teamProgress.team1.score, initial.teamProgress.team1.score + 10);
  assert.equal(resolved.teamProgress.team1.challengePoints, 10);
  for (const [id, player] of Object.entries(resolved.teamProgress.team1.playerDrinks)) {
    assert.equal(player.drinks, id === selectedPlayerId ? 2 : 0);
  }
  const winningRivalSips = Object.values(resolved.teamProgress.team2.playerDrinks).map(({ drinks }) => drinks);
  assert.deepEqual(winningRivalSips, [resolvedPenaltySips, resolvedPenaltySips, resolvedPenaltySips]);
  const losingRivalSips = Object.values(resolved.teamProgress.team3.playerDrinks)
    .map(({ drinks }) => drinks).sort((a, b) => a - b);
  assert.deepEqual(losingRivalSips, [resolvedPenaltySips, resolvedPenaltySips, resolvedPenaltySips + 3]);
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
  assert.equal(round.secretWord, 'chocolademousse');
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
  const france = DEFAULT_COUNTRY_STOPS.find(({ id }) => id === 'france');
  const words = france.challenges.filter(({ type }) => type === 'countryWordGuess');
  const wordOnlyRoute = [{ ...france, challenges: words }];
  const unplannedRound = land(buildChristmasScenario(), wordOnlyRoute);
  const christmasOptions = getChristmasContentOptions(france, words[0].id);
  assert.ok(christmasOptions.some(({ id }) => id === unplannedRound.secretWord));
  assert.ok(christmasOptions.every(({ id }) => !words[0].words.includes(id)));

  const normalRound = land(null, wordOnlyRoute);
  assert.ok(words[0].words.includes(normalRound.secretWord));
  assert.deepEqual(normalRound.drinkRules, { success: 'teamExceptTarget', failure: 'target' });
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
