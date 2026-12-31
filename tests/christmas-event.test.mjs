import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getInitialSelectionTeamName,
  isDefaultTeamName,
  isTeamNameValidForGame,
  normalizeTeamName,
} from '../app/CharacterSelection/teamName.js';
import {
  getInitialVehicleIndex,
  getTakenVehicleOwners,
  getVehicleTakenByTeam,
  hasDuplicateTeamModels,
  isTeamSelectionReady,
  reduceVehicleSelection,
  transactVehicleSelection,
} from '../app/CharacterSelection/vehicleSelection.js';
import { getLobbyReadiness } from '../app/Lobby/lobbyState.js';
import {
  buildChristmasRoute, buildChristmasScenario, CHRISTMAS_DETOUR_CARDS, isChristmasGame, withPartyRules,
} from '../app/GameScreen/constants/christmasEvent.js';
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
import { SYNCHRONIZED_SIP } from '../app/GameScreen/constants/partyActivities.js';
import { createRouteModel } from '../app/GameScreen/constants/route.js';
import { FAST_DICE_TIMING_MULTIPLIER } from '../app/GameScreen/constants/roomRules.js';
import { compareTeamStandings, getRollTiming, getTeamScore } from '../app/GameScreen/gameplayState.js';
import { createRoadblockEvent, createRoadblockMovementPath, createRoadblockRouteModel } from '../app/GameScreen/constants/roadblocks.js';
import { getTeamDrinkTotal } from '../app/GameScreen/drinkLedger.js';
import { setLanguage } from '../app/shared/i18n/core.js';
import { resolveLandingChallenge } from '../app/GameScreen/landingChallenge.js';
import { addDrinksByRule, getDrinkRecipientNames, getTopDrinkers } from '../app/GameScreen/drinkLedger.js';
import { fitText } from '../app/GameScreen/fitText.js';
import { canBet, closeGift, getResultDrinks, getResultVerdict, placeBet, stepParty } from '../app/GameScreen/party.js';
import { createMultiplayerHarness } from '../scripts/test-support/multiplayerHarness.mjs';

const plannedTypesForTeam = (scenario, teamId) => Object.values(scenario.stops).flatMap((assignments) => {
  const content = assignments[teamId].fixedContent;
  return content ? [content.kind || content.type] : [];
});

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

test('every Christmas stop after the start, the finish included, has three different fixed assignments and playable rounds', () => {
  const plan = createChristmasPlan();
  const snapshot = createChristmasRoomSnapshot(plan);
  const stops = resolveGameRouteStops(snapshot);
  assert.deepEqual(createChristmasPlan(), plan);
  assert.equal(stops.at(-1).id, 'greece');
  assert.equal(Object.keys(snapshot.eventScenario.stops).length, stops.length - 1);
  const assignments = Object.values(plan.stops).flatMap(Object.values);
  assert.equal(assignments.length, 72);
  for (const teamId of teamIds) {
    const teamAssignments = Object.values(plan.stops).map((stop) => stop[teamId]);
    assert.equal(teamAssignments.filter(({ kind }) => kind === 'hiveMind').length, 1, teamId);
    assert.equal(teamAssignments.filter(({ kind }) => kind === SYNCHRONIZED_SIP).length, 1, teamId);
  }
  const otherAssignments = assignments.filter(({ kind }) => (
    kind !== SYNCHRONIZED_SIP && kind !== 'hiveMind'
  ));
  const otherKeys = new Set(otherAssignments.map(getChristmasAssignmentKey));
  assert.equal(otherKeys.size, otherAssignments.length);
  assert.equal(assignments.filter(({ title, type }) => title && !type).length, 2);

  const geoGuessrCounts = teamIds.map((teamId) => Object.values(snapshot.eventScenario.stops)
    .filter((stop) => stop[teamId].fixedContent?.type === 'geoGuessr').length);
  assert.deepEqual(geoGuessrCounts.sort((left, right) => left - right), [3, 4, 4]);

  const typesByTeam = Object.fromEntries(teamIds.map((teamId) => [teamId, new Set()]));
  const quizCountByTeam = Object.fromEntries(teamIds.map((teamId) => [teamId, 0]));
  const personalMatchCountByTeam = Object.fromEntries(teamIds.map((teamId) => [teamId, 0]));
  for (const stop of stops.slice(1)) {
    const stopAssignments = Object.values(plan.stops[stop.id]);
    assert.equal(new Set(stopAssignments.map(getChristmasAssignmentKey)).size, 3);
    assert.ok(stopAssignments.filter(({ type }) => type === 'quiz').length <= 1);
    for (const teamId of teamIds) {
      const expected = snapshot.eventScenario.stops[stop.id][teamId];
      const playedChristmasTypesByTeam = expected.fixedContent ? {} : {
        [teamId]: plannedTypesForTeam(snapshot.eventScenario, teamId),
      };
      const landing = resolveLandingChallenge({
        betaScenario: snapshot.eventScenario, actionId: 'fixed', current: { teamProgress: {}, playedChristmasTypesByTeam },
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
    assert.ok(personalMatchCountByTeam[teamId] >= 2, teamId);
    const expectedTypes = new Set(['geoGuessr', 'sizeItUp', 'personalMatch', 'countryWordGuess', 'quiz', 'partyActivity']);
    if (teamId !== 'team1') expectedTypes.add('text');
    assert.deepEqual(typesByTeam[teamId], expectedTypes);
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
    current: {
      teamProgress: { team1: { currentLeg: 1 } }, usedChallengeKeys: [`${stop.id}:${challengeId}`],
      playedChristmasTypesByTeam: { team3: plannedTypesForTeam(snapshot.eventScenario, 'team3') },
    },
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
  assert.equal(initial.challengeRound.secretWord, 'chocolademousse');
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

const moldovaLeg = routeStops.findIndex(({ id }) => id === 'moldova');

test('Christmas detour length scales with the lead and rejoins in Moldova', () => {
  const routeModel = createRouteModel(routeStops);
  const fromLeg = moldovaLeg - 1;
  for (const [lead, checkpoints] of [[0, 1], [1, 1], [2, 2], [3, 2], [4, 3], [5, 3], [6, 4]]) {
    const event = createRoadblockEvent({
      action: { id: 'moldova-roll', teamId: 'team1', fromLeg, targetLeg: moldovaLeg },
      routeModel, christmas: true, turnNumber: 10, lead,
    });
    const path = createRoadblockRouteModel(createRoadblockMovementPath({ event, routeModel, type: 'detour' }));
    assert.equal(event.detourStops.length, checkpoints);
    assert.equal(path.finalStopIndex, checkpoints + 1);
    assert.equal(path.countryStops[0].id, 'ukraine');
    assert.equal(path.countryStops[path.finalStopIndex].id, 'moldova');
  }
});

const setupChristmasRoadblock = (lead, activeTeamId = 'team1') => {
  const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });
  const fromLeg = moldovaLeg - 1;
  const teamLegs = [fromLeg, fromLeg - lead, fromLeg - lead - 1];
  h.room.gameplay.activeTeamId = activeTeamId;
  [activeTeamId, ...teamIds.filter((teamId) => teamId !== activeTeamId)].forEach((teamId, index) => {
    const currentLeg = teamLegs[index];
    Object.assign(h.room.gameplay.teamProgress[teamId], { currentLeg, score: getTeamScore({ currentLeg }) });
  });
  return h;
};

test('completing the Christmas roadblock challenge ends the turn and the barrier only appears once', async () => {
  const h = setupChristmasRoadblock(4);
  const before = structuredClone(h.room.gameplay.teamProgress);
  assert.equal(await h.client().submitRoll(1), true);
  assert.equal(h.room.gameplay.phase, 'roadblock');
  assert.equal(await h.client('team2').resolveRoadblock('challenge'), false);
  assert.equal(await h.client().resolveRoadblock('challenge'), true);
  assert.equal(await h.client('team2').resolveRoadblock('timeout'), false);
  assert.equal(await h.client().resolveRoadblock('completed'), true);
  assert.equal(h.room.gameplay.activeTeamId, 'team2');
  assert.deepEqual(h.room.gameplay.teamProgress, before);

  h.room.gameplay.activeTeamId = 'team1';
  assert.equal(await h.client().submitRoll(1), true);
  assert.equal(h.room.gameplay.phase, 'moving');
  assert.equal(h.room.gameplay.roadblockHistory.length, 1);
});

for (const [lead, checkpoints] of [[1, 1], [2, 2], [4, 3], [6, 4]]) {
  test(`Christmas detour tier ${checkpoints} requires a result at each landing and awards zero challenge points`, async () => {
    const h = setupChristmasRoadblock(lead);
    const getProgress = () => h.room.gameplay.teamProgress.team1;
    getProgress().challengePoints = 20;
    getProgress().score = getTeamScore(getProgress());
    const before = structuredClone(getProgress());
    const rollDetour = async () => {
      h.room.gameplay.activeTeamId = 'team1';
      assert.equal(await h.client().submitRoll(1), true);
      const action = h.room.gameplay.currentAction;
      h.setTime(action.movementEndsAt + 1000);
      assert.equal(await h.client().completeMovement(action.id), true);
    };

    assert.equal(await h.client().submitRoll(1), true);
    assert.equal(h.room.gameplay.phase, 'roadblock');
    assert.equal(await h.client().resolveRoadblock('detour'), true);
    assert.equal(h.room.gameplay.activeTeamId, 'team2');
    assert.equal(getProgress().detour.detourStops.length, checkpoints);

    for (let step = 1; step <= checkpoints; step += 1) {
      await rollDetour();
      const gameplay = h.room.gameplay;
      assert.equal(gameplay.phase, 'challenge');
      assert.equal(gameplay.roadblock.detourStep, step);
      assert.equal(gameplay.challengeRound.stage, 'playing');
      assert.equal(await h.client().completeChallenge(), false);
      const result = step === 2 ? 'FAILED' : 'COMPLETED';
      assert.equal(await h.client().updateChallenge(result), true);
      assert.equal(h.room.gameplay.challengeRound.result, result.toLowerCase());
      assert.equal(h.room.gameplay.challengeRound.pointsAwarded, 0);
      assert.equal(getProgress().challengePoints, before.challengePoints);
      assert.equal(getProgress().score, before.score);
      assert.equal(await h.client().completeChallenge(), true);
      assert.equal(h.room.gameplay.activeTeamId, 'team2');
    }

    await rollDetour();
    assert.equal(h.room.gameplay.phase, 'challenge');
    assert.equal(h.room.gameplay.challengeStop, moldovaLeg);
    assert.equal(h.room.gameplay.challengeId, h.room.eventScenario.stops.moldova.team1.challengeId);
    assert.equal(h.room.gameplay.activeTeamId, 'team1');
    assert.equal(getProgress().currentLeg, moldovaLeg);
    assert.equal(getProgress().detour, undefined);
    assert.equal(getProgress().challengePoints, before.challengePoints);
    assert.equal(getProgress().score, getTeamScore({ currentLeg: moldovaLeg, challengePoints: before.challengePoints }));
  });
}

// Team 3 has a word card in Moldova, which has its own flow; Team 2's card covers the scoring.
for (const teamId of ['team2']) {
  test(`${teamId} earns points for winning its Moldova challenge after the Christmas detour`, async () => {
    const h = setupChristmasRoadblock(1, teamId);
    h.room.gameplay.teamProgress[teamId].hiveMindPlayed = true;
    assert.equal(await h.client().submitRoll(1), true);
    assert.equal(await h.client().resolveRoadblock('detour'), true);

    h.room.gameplay.activeTeamId = teamId;
    assert.equal(await h.client().submitRoll(2), true);
    const action = h.room.gameplay.currentAction;
    assert.equal(action.detourSegmentType, 'destination');
    h.setTime(action.movementEndsAt + 1000);
    assert.equal(await h.client().completeMovement(action.id), true);
    assert.equal(h.room.gameplay.challengeId, h.room.eventScenario.stops.moldova[teamId].challengeId);
    assert.equal(await h.client().completeChallenge(), false);

    const round = h.room.gameplay.challengeRound;
    const success = { type: 'submitSizeEstimate', estimatedRatio: round.trueRatio };
    assert.equal(await h.client().updateChallenge(success), true);
    assert.equal(await h.client().updateChallenge(success), false);
    assert.equal(h.room.gameplay.challengeRound.pointsAwarded, 10);
    assert.equal(h.room.gameplay.teamProgress[teamId].challengePoints, 10);
    assert.equal(h.room.gameplay.teamProgress[teamId].score, getTeamScore({ currentLeg: moldovaLeg, challengePoints: 10 }));
    assert.equal(await h.client().completeChallenge(), true);
    assert.notEqual(h.room.gameplay.activeTeamId, teamId);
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
    ['Team 1', '3 missers, al gedronken', 3]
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
    type: 'geoGuessr', stage: 'result', winnerTeamIds: ['team2'], monumentName: 'Atomium', monumentCity: 'Brussel', resolvedPenaltySips: 5,
    guesses: { team1: { distanceKm: 900 }, team2: { distanceKm: 40 }, team3: { distanceKm: 120 } },
  };
  assert.deepEqual(verdict(duel), [true, 'Team 2 wint!', 'Atomium, Brussel']);
  assert.deepEqual(getResultDrinks({ challenge: duel, getLabel, teamId: 'team1' }).map(({ name, reason, sips }) => [name, reason, sips]), [
    ['Team 1', '900 km ernaast: Team 1 drinkt', 4], ['Team 3', '120 km ernaast: Team 3 drinkt', 2],
  ]);
  assert.deepEqual(
    getResultDrinks({
      challenge: { ...duel, guesses: { team1: { distanceKm: 1000 }, team2: { distanceKm: 40 }, team3: { distanceKm: 200 } } },
      getLabel,
      teamId: 'team1',
    }).map(({ name, sips }) => [name, sips]),
    [['Team 1', 5], ['Team 3', 3]]
  );
  assert.deepEqual(
    getResultDrinks({
      challenge: { ...duel, guesses: { team1: { distanceKm: 60 }, team2: { distanceKm: 40 } } },
      getLabel,
      teamId: 'team1',
    }).map(({ name, sips }) => [name, sips]),
    [['Team 1', 1]]
  );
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

test('Blinde Synchroon-Slok ResultSign clearly states already taken on success and 1 extra sip on failure', (context) => {
  setLanguage('nl');
  context.after(() => setLanguage('en'));
  const getLabel = (teamId) => `Team ${teamId.slice(-1)}`;
  const successDrinks = getResultDrinks({
    bets: [],
    challenge: {
      type: 'partyActivity',
      activityKind: SYNCHRONIZED_SIP,
      stage: 'result',
      result: 'completed',
      resolvedPenaltySips: 1,
    },
    difficulty: 'medium',
    getLabel,
    teamId: 'team1',
  });
  assert.equal(successDrinks.length, 1);
  assert.equal(successDrinks[0].sips, 1);
  assert.equal(successDrinks[0].reason, 'Synchroon: 1 slok al gedronken');

  const failDrinks = getResultDrinks({
    bets: [],
    challenge: {
      type: 'partyActivity',
      activityKind: SYNCHRONIZED_SIP,
      stage: 'result',
      result: 'failed',
      resolvedPenaltySips: 2,
    },
    difficulty: 'medium',
    getLabel,
    teamId: 'team1',
  });
  assert.equal(failDrinks.length, 1);
  assert.equal(failDrinks[0].sips, 1);
  assert.equal(failDrinks[0].reason, 'Niet synchroon: Team 1 neemt 1 extra slok');
});

test('Christmas detour checkpoints use drinking pool cards with whole-team failure penalties and safe Belarus approach', async () => {
  assert.equal(CHRISTMAS_DETOUR_CARDS.length, 4);
  CHRISTMAS_DETOUR_CARDS.forEach((card) => {
    assert.equal(card.drinkRules.failure, 'wholeTeam');
  });

  // Failing a detour checkpoint charges every player on the team, not just one player.
  const h = setupChristmasRoadblock(4);
  assert.equal(await h.client().submitRoll(1), true);
  assert.equal(await h.client().resolveRoadblock('detour'), true);
  h.room.gameplay.activeTeamId = 'team1';
  assert.equal(await h.client().submitRoll(1), true);
  const action = h.room.gameplay.currentAction;
  h.setTime(action.movementEndsAt + 1000);
  assert.equal(await h.client().completeMovement(action.id), true);
  assert.equal(h.room.gameplay.challengeRound.drinkRules.failure, 'wholeTeam');
  const beforeDrinks = getTeamDrinkTotal(h.room.gameplay.teamProgress.team1.playerDrinks);
  assert.equal(await h.client().updateChallenge('FAILED'), true);
  const afterDrinks = getTeamDrinkTotal(h.room.gameplay.teamProgress.team1.playerDrinks);
  // Medium difficulty (2x) * 1 base sip * 3 players = 6 sips across the whole team.
  assert.equal(afterDrinks - beforeDrinks, 6);

  // Triggering the Christmas roadblock from Belarus (leg 18) routes via Ukraine (leg 19) before branching east.
  const routeModel = createRouteModel(routeStops);
  const belarusLeg = routeStops.findIndex(({ id }) => id === 'belarus');
  const ukraineLeg = routeStops.findIndex(({ id }) => id === 'ukraine');
  const belarusEvent = createRoadblockEvent({
    action: { id: 'belarus-roll', teamId: 'team1', fromLeg: belarusLeg, targetLeg: moldovaLeg },
    routeModel, christmas: true, turnNumber: 12, lead: 2,
  });
  const movement = createRoadblockMovementPath({ event: belarusEvent, routeModel, type: 'detour' });
  assert.equal(movement.approachStops.length, 1);
  assert.equal(movement.approachStops[0].id, 'ukraine');
  const model = createRoadblockRouteModel(movement);
  assert.equal(model.finalStopIndex, belarusEvent.detourStops.length + 1);
  assert.equal(model.countryStops[0].id, 'belarus');
  assert.equal(model.countryStops[model.finalStopIndex].id, 'moldova');
  // Verify the detour curve passes right by Ukraine before turning east around the barrier.
  const ukrainePos = routeModel.countryStops[ukraineLeg].position;
  let minDistToUkraine = Number.POSITIVE_INFINITY;
  for (let i = 0; i <= 100; i += 1) {
    const pt = model.curve.getPointAt((model.stopProgress[1] * i) / 100);
    minDistToUkraine = Math.min(minDistToUkraine, Math.hypot(pt.x - ukrainePos.x, pt.y - ukrainePos.y));
  }
  assert.ok(minDistToUkraine < 0.05, `expected Belarus detour to route via Ukraine, minDist=${minDistToUkraine}`);
});

test('getTopDrinkers ranks individual drinkers across teams and assigns shared ranks on ties', () => {
  const pieces = [
    { id: 'team1', label: 'Rood', color: '#E8412F' },
    { id: 'team2', label: 'Blauw', color: '#2F80ED' },
  ];
  const roster = {
    team1: { p1: { name: 'Anna' }, p2: { name: 'Bram' } },
    team2: { p3: { name: 'Cas' }, p4: { name: 'Daan' } },
  };
  const zeroProgress = {
    team1: { playerDrinks: { p1: { name: 'Anna', drinks: 0 }, p2: { name: 'Bram', drinks: 0 } } },
    team2: { playerDrinks: { p3: { name: 'Cas', drinks: 0 }, p4: { name: 'Daan', drinks: 0 } } },
  };
  assert.deepEqual(getTopDrinkers({ gamePieces: pieces, teamMembers: roster, teamProgress: zeroProgress }), []);

  const progressWithTies = {
    team1: { playerDrinks: { p1: { name: 'Anna', drinks: 8 }, p2: { name: 'Bram', drinks: 5 } } },
    team2: { playerDrinks: { p3: { name: 'Cas', drinks: 8 }, p4: { name: 'Daan', drinks: 2 } } },
  };
  const ranked = getTopDrinkers({ gamePieces: pieces, teamMembers: roster, teamProgress: progressWithTies });
  assert.equal(ranked.length, 3);
  assert.deepEqual(ranked.map(({ name, drinks, rank }) => ({ name, drinks, rank })), [
    { name: 'Anna', drinks: 8, rank: 1 },
    { name: 'Cas', drinks: 8, rank: 1 },
    { name: 'Bram', drinks: 5, rank: 3 },
  ]);
});

test('Christmas rooms prevent teams from choosing the same vehicle while normal rooms allow it', () => {
  const christmasModels = [
    { id: 'reindeer_quad' },
    { id: 'sleigh_hotrod' },
    { id: 'gluhwein_truck' },
  ];
  const allowedModelIds = christmasModels.map((model) => model.id);
  const christmasRooms = [
    { event: 'christmas', nrOfPlayers: '9-12', status: 'characterSelection' },
    { eventScenario: buildChristmasScenario(), nrOfPlayers: '9-12', status: 'characterSelection' },
    { betaScenario: buildChristmasScenario(), nrOfPlayers: '9-12', status: 'characterSelection' },
  ];

  for (const baseRoom of christmasRooms) {
    const first = reduceVehicleSelection(baseRoom, {
      teamKey: 'team1',
      modelId: 'sleigh_hotrod',
      teamName: 'De Elfen',
      allowedModelIds,
    });
    assert.equal(first.outcome.ok, true);
    assert.equal(first.nextGame.teamModels.team1, 'sleigh_hotrod');

    assert.equal(getVehicleTakenByTeam(first.nextGame, 'sleigh_hotrod', 'team1'), null);
    assert.equal(getVehicleTakenByTeam(first.nextGame, 'sleigh_hotrod', 'team2'), 'team1');
    assert.deepEqual(getTakenVehicleOwners(first.nextGame, 'team2'), { sleigh_hotrod: 'team1' });
    assert.equal(hasDuplicateTeamModels(first.nextGame), false);
    assert.equal(isTeamSelectionReady(first.nextGame, 'team1'), true);

    // Another team cannot claim the same Christmas ride.
    const duplicate = reduceVehicleSelection(first.nextGame, {
      teamKey: 'team2',
      modelId: 'sleigh_hotrod',
      teamName: 'Rendieren',
      allowedModelIds,
    });
    assert.equal(duplicate.nextGame, undefined);
    assert.deepEqual(duplicate.outcome, {
      ok: false,
      code: 'vehicle_taken',
      takenByTeam: 'team1',
      takenByLabel: 'De Elfen',
    });

    // The owning team can still rename itself while keeping its own ride.
    const renamed = reduceVehicleSelection(first.nextGame, {
      teamKey: 'team1',
      modelId: 'sleigh_hotrod',
      teamName: 'Super Elfen',
      allowedModelIds,
    });
    assert.equal(renamed.outcome.ok, true);
    assert.equal(renamed.nextGame.teamNames.team1, 'Super Elfen');

    // Switching rides releases the previous one so another team can take it.
    const switched = reduceVehicleSelection(renamed.nextGame, {
      teamKey: 'team1',
      modelId: 'gluhwein_truck',
      teamName: 'Super Elfen',
      allowedModelIds,
    });
    assert.equal(switched.outcome.ok, true);
    assert.equal(getVehicleTakenByTeam(switched.nextGame, 'sleigh_hotrod', 'team2'), null);

    const claimed = reduceVehicleSelection(switched.nextGame, {
      teamKey: 'team2',
      modelId: 'sleigh_hotrod',
      teamName: 'Rendieren',
      allowedModelIds,
    });
    assert.equal(claimed.outcome.ok, true);
    assert.equal(claimed.nextGame.teamModels.team2, 'sleigh_hotrod');

    // Already-duplicated state is flagged as not ready.
    const forcedDuplicate = {
      ...claimed.nextGame,
      teamModels: { team1: 'reindeer_quad', team2: 'reindeer_quad', team3: 'gluhwein_truck' },
      teamNames: { team1: 'A', team2: 'B', team3: 'C' },
    };
    assert.equal(hasDuplicateTeamModels(forcedDuplicate), true);
    assert.equal(isTeamSelectionReady(forcedDuplicate, 'team1'), false);
    assert.equal(isTeamSelectionReady(forcedDuplicate, 'team2'), false);
    assert.equal(isTeamSelectionReady(forcedDuplicate, 'team3'), true);
  }

  // Normal rooms still allow two teams to pick the same vehicle.
  const normalRoom = { duration: 'long', nrOfPlayers: '1-4', status: 'characterSelection' };
  const normalFirst = reduceVehicleSelection(normalRoom, {
    teamKey: 'team1',
    modelId: 'barrel_roadster',
    teamName: 'Team 1',
  });
  const normalSecond = reduceVehicleSelection(normalFirst.nextGame, {
    teamKey: 'team2',
    modelId: 'barrel_roadster',
    teamName: 'Team 2',
  });
  assert.equal(normalSecond.outcome.ok, true);
  assert.equal(normalSecond.nextGame.teamModels.team1, 'barrel_roadster');
  assert.equal(normalSecond.nextGame.teamModels.team2, 'barrel_roadster');
  assert.equal(hasDuplicateTeamModels(normalSecond.nextGame), false);

  // Selections are rejected once the room leaves characterSelection.
  const closed = reduceVehicleSelection(
    { event: 'christmas', nrOfPlayers: '9-12', status: 'game' },
    { teamKey: 'team1', modelId: 'reindeer_quad', teamName: 'De Elfen', allowedModelIds }
  );
  assert.equal(closed.nextGame, undefined);
  assert.equal(closed.outcome.code, 'closed');
});

test('concurrent Christmas vehicle picks commit at most once and cold caches retry cleanly', async () => {
  let state = { event: 'christmas', nrOfPlayers: '9-12', status: 'characterSelection' };
  let revision = 0;
  const transact = async (updater) => {
    const before = revision;
    let next = updater(structuredClone(state));
    await Promise.resolve();
    if (before !== revision) next = updater(structuredClone(state));
    if (next === undefined) return { committed: false };
    state = structuredClone(next);
    revision += 1;
    return { committed: true };
  };

  const results = await Promise.all([
    transactVehicleSelection(transact, {
      teamKey: 'team1',
      modelId: 'reindeer_quad',
      teamName: 'De Elfen',
    }),
    transactVehicleSelection(transact, {
      teamKey: 'team2',
      modelId: 'reindeer_quad',
      teamName: 'Kerstballen',
    }),
  ]);

  assert.equal(results.filter((result) => result.ok).length, 1);
  const rejected = results.find((result) => !result.ok);
  assert.equal(rejected.code, 'vehicle_taken');
  assert.equal(rejected.takenByTeam, 'team1');
  assert.equal(rejected.takenByLabel, 'De Elfen');
  assert.deepEqual(state.teamModels, { team1: 'reindeer_quad' });

  // Cold RTDB cache first calls updater with null, then retries with server data.
  let coldCalls = 0;
  const coldTransact = async (updater) => {
    coldCalls += 1;
    const first = updater(null);
    assert.equal(first, null);
    coldCalls += 1;
    const retried = updater(structuredClone(state));
    assert.ok(retried);
    state = structuredClone(retried);
    return { committed: true };
  };
  const coldResult = await transactVehicleSelection(coldTransact, {
    teamKey: 'team2',
    modelId: 'sleigh_hotrod',
    teamName: 'Kerstballen',
  });
  assert.equal(coldCalls, 2);
  assert.equal(coldResult.ok, true);
  assert.equal(state.teamModels.team2, 'sleigh_hotrod');

  // Truly missing room returns unavailable even though writing null commits.
  const missingResult = await transactVehicleSelection(
    async (updater) => {
      assert.equal(updater(null), null);
      return { committed: true };
    },
    { teamKey: 'team1', modelId: 'reindeer_quad', teamName: 'De Elfen' }
  );
  assert.deepEqual(missingResult, { ok: false, code: 'unavailable' });
});

test('getInitialVehicleIndex skips taken Christmas vehicles and spreads teams cleanly', () => {
  const models = [
    { id: 'reindeer_quad' },
    { id: 'sleigh_hotrod' },
    { id: 'gluhwein_truck' },
  ];
  const emptyChristmas = { event: 'christmas', nrOfPlayers: '9-12' };
  assert.equal(getInitialVehicleIndex({ gameData: emptyChristmas, modelOptions: models, teamKey: 'team1' }), 0);
  assert.equal(getInitialVehicleIndex({ gameData: emptyChristmas, modelOptions: models, teamKey: 'team2' }), 1);
  assert.equal(getInitialVehicleIndex({ gameData: emptyChristmas, modelOptions: models, teamKey: 'team3' }), 2);

  // Uses preferred Christmas vehicle when free, skips it when already taken.
  const takenFirst = { ...emptyChristmas, teamModels: { team1: 'sleigh_hotrod' } };
  assert.equal(
    getInitialVehicleIndex({
      gameData: emptyChristmas,
      modelOptions: models,
      teamKey: 'team2',
      preferredVehicleId: 'sleigh_hotrod',
    }),
    1
  );
  assert.equal(
    getInitialVehicleIndex({
      gameData: takenFirst,
      modelOptions: models,
      teamKey: 'team2',
      preferredVehicleId: 'sleigh_hotrod',
    }),
    0
  );

  // When two rides are taken, lands directly on the only remaining ride.
  const twoTaken = {
    ...emptyChristmas,
    teamModels: { team1: 'reindeer_quad', team2: 'sleigh_hotrod' },
  };
  assert.equal(
    getInitialVehicleIndex({
      gameData: twoTaken,
      modelOptions: models,
      teamKey: 'team3',
      preferredVehicleId: 'reindeer_quad',
    }),
    2
  );
});

test('getLobbyReadiness blocks duplicate Christmas vehicles before starting the game', () => {
  const players = {
    team1: { p1: { name: 'A', isLeader: true, deviceID: 'd1' } },
    team2: { p2: { name: 'B', isLeader: true, deviceID: 'd2' } },
    team3: { p3: { name: 'C', isLeader: true, deviceID: 'd3' } },
  };
  const christmasDuplicate = {
    event: 'christmas',
    nrOfPlayers: '9-12',
    teamModels: { team1: 'reindeer_quad', team2: 'reindeer_quad', team3: 'gluhwein_truck' },
  };
  const duplicateReadiness = getLobbyReadiness(christmasDuplicate, players, { requireVehicles: true });
  assert.equal(duplicateReadiness.isReady, false);
  assert.equal(duplicateReadiness.issues.length, 1);

  const christmasUnique = {
    ...christmasDuplicate,
    teamModels: { team1: 'reindeer_quad', team2: 'sleigh_hotrod', team3: 'gluhwein_truck' },
  };
  assert.equal(getLobbyReadiness(christmasUnique, players, { requireVehicles: true }).isReady, true);

  // Normal rooms remain ready with duplicate vehicles.
  const normalDuplicate = {
    nrOfPlayers: '9-12',
    teamModels: { team1: 'barrel_roadster', team2: 'barrel_roadster', team3: 'barrel_roadster' },
  };
  assert.equal(getLobbyReadiness(normalDuplicate, players, { requireVehicles: true }).isReady, true);

  // Beta Christmas rooms also reject duplicate vehicles.
  const betaPlayers = {
    team1: { p1: { name: 'A', isLeader: true, deviceID: 'd1' }, g1: { name: 'G1', isLeader: false }, g2: { name: 'G2', isLeader: false } },
    team2: { p2: { name: 'B', isLeader: true, deviceID: 'd2' }, g3: { name: 'G3', isLeader: false }, g4: { name: 'G4', isLeader: false } },
    team3: { p3: { name: 'C', isLeader: true, deviceID: 'd3' }, g5: { name: 'G5', isLeader: false }, g6: { name: 'G6', isLeader: false } },
  };
  const betaChristmasDuplicate = {
    betaScenario: { ...buildChristmasScenario(), playerCount: 9 },
    nrOfPlayers: '9-12',
    hostDeviceID: 'd1',
    teamModels: { team1: 'sleigh_hotrod', team2: 'reindeer_quad', team3: 'sleigh_hotrod' },
  };
  assert.equal(getLobbyReadiness(betaChristmasDuplicate, betaPlayers, { requireVehicles: true }).isReady, false);
  assert.equal(
    getLobbyReadiness(
      { ...betaChristmasDuplicate, teamModels: { team1: 'sleigh_hotrod', team2: 'reindeer_quad', team3: 'gluhwein_truck' } },
      betaPlayers,
      { requireVehicles: true }
    ).isReady,
    true
  );
});
