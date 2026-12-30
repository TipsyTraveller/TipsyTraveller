import test from 'node:test';
import assert from 'node:assert/strict';
import { createMultiplayerHarness } from '../scripts/test-support/multiplayerHarness.mjs';
import {
  COUNTRY_WORD_EXPLANATION_SECONDS,
  getChallengeIdForStop, getPersonalMatchRound, getTargetedChallengeRound,
  normalizeTargetedChallengeRound, selectTeamTargetPlayer,
} from '../app/GameScreen/constants/challenges.js';
import { resolveLandingChallenge } from '../app/GameScreen/landingChallenge.js';
import { DEFAULT_COUNTRY_STOPS } from '../app/GameScreen/constants/countryStops.js';

for (const type of ['sizeItUp', 'countryWordGuess', 'personalMatch']) {
  test(`${type}: deadline rejects late success, then timeout resolves exactly once`, async () => {
    const h = createMultiplayerHarness();
    await h.land(type);
    const act = action => h.client().updateChallenge(action);
    if (type === 'countryWordGuess') assert.equal(await act('start'), true);
    if (type === 'personalMatch') {
      assert.equal(await act('startPersonalAnswering'), true);
      assert.equal(await act({ type: 'submitPersonalAnswer', answerIndex: 1 }), true);
      assert.equal(await act('startPersonalGuessing'), true);
    }
    const round = h.room.gameplay.challengeRound;
    const late = type === 'sizeItUp' ? { type: 'submitSizeEstimate', estimatedRatio: round.trueRatio }
      : type === 'countryWordGuess' ? 'guessed' : { type: 'submitPersonalGuess', guessIndex: 1 };
    const timeout = type === 'sizeItUp' ? 'timeoutSizeEstimate'
      : type === 'countryWordGuess' ? 'timeout' : 'timeoutPersonalGuess';
    assert.equal(await act(timeout), false, 'early timeout rejected');
    h.setTime((round.guessStartedAt ?? round.startedAt) + round.durationSeconds * 1000);
    const before = structuredClone(h.room.gameplay);
    assert.equal(await act(late), false, 'submission at deadline rejected');
    assert.deepEqual(h.room.gameplay, before);
    h.advance(5000);
    assert.equal(await act(late), false, 'submission after deadline rejected');
    assert.equal(await act(timeout), true);
    const once = structuredClone(h.room.gameplay);
    assert.equal(once.teamProgress.team1.score, before.teamProgress.team1.score);
    for (const [id, player] of Object.entries(once.teamProgress.team1.playerDrinks)) {
      const selected = id === round.selectedPlayerId;
      const drinks = type === 'sizeItUp' || (type === 'countryWordGuess' ? selected : !selected);
      assert.equal(player.drinks, drinks ? round.resolvedPenaltySips : 0);
    }
    assert.equal(await act(timeout), false);
    assert.deepEqual(h.room.gameplay, once);
  });
}

test('Size It Up recovery waits for grace and ignores another leader’s supplied estimate', async () => {
  const h = createMultiplayerHarness();
  await h.land('sizeItUp');
  assert.equal(await h.client('team2').updateChallenge({ type: 'updateSizeEstimate', estimatedRatio: 2 }), false);
  assert.equal(await h.client().updateChallenge({ type: 'updateSizeEstimate', estimatedRatio: 1.2 }), true);
  const round = h.room.gameplay.challengeRound;
  h.setTime((round.guessStartedAt ?? round.startedAt) + round.durationSeconds * 1000);
  const recover = () => h.client('team2').updateChallenge({ type: 'timeoutSizeEstimate', estimatedRatio: round.trueRatio });
  assert.equal(await recover(), false);
  h.advance(1199);
  assert.equal(await recover(), false);
  h.advance(1);
  assert.equal(await recover(), true);
  assert.equal(h.room.gameplay.challengeRound.estimatedRatio, 1.2);
});

test('Size It Up controlling leader can finalize its local estimate at expiry', async () => {
  const h = createMultiplayerHarness();
  await h.land('sizeItUp');
  const round = h.room.gameplay.challengeRound;
  h.setTime((round.guessStartedAt ?? round.startedAt) + round.durationSeconds * 1000);
  assert.equal(await h.client().updateChallenge({ type: 'timeoutSizeEstimate', estimatedRatio: round.trueRatio }), true);
  assert.equal(h.room.gameplay.challengeRound.result, 'passed');
});

for (const result of ['COMPLETED', 'FAILED']) {
  test(`targeted text challenge shows playable instructions before ${result} and awards drinks once`, async () => {
    const h = createMultiplayerHarness();
    // Use the real beta landing path with a fixed ordinary targeted card.
    const stop = h.room.routeStops[1];
    const card = DEFAULT_COUNTRY_STOPS.flatMap(s => s.challenges).find(c => !c.type && c.targeting?.role && c.drinkRules?.failure === 'target');
    h.room.betaScenario.stops[stop.id].challenge = structuredClone(card);
    h.room.betaScenario.stops[stop.id].contentByTeam = {};
    h.room.betaScenario.stops[stop.id].mustPlay = true;
    await h.land(undefined);
    const round = h.room.gameplay.challengeRound;
    assert.equal(round.stage, 'playing');
    assert.equal(round.result, undefined);
    assert.equal(await h.client().completeChallenge(), false, 'cannot skip unresolved result');
    const before = structuredClone(h.room.gameplay.teamProgress);
    assert.equal(await h.client('team2').updateChallenge(result), false);
    assert.equal(await h.client().updateChallenge(result), true);
    assert.equal(h.room.gameplay.challengeRound.result, result.toLowerCase());
    for (const [id, player] of Object.entries(h.room.gameplay.teamProgress.team1.playerDrinks)) {
      const expected = result === 'FAILED' && id === round.selectedPlayerId ? round.resolvedPenaltySips : 0;
      assert.equal(player.drinks - before.team1.playerDrinks[id].drinks, expected);
    }
    const once = structuredClone(h.room.gameplay);
    assert.equal(await h.client().updateChallenge(result), false);
    assert.deepEqual(h.room.gameplay, once);
    assert.equal(await h.client().completeChallenge(), true);
    assert.equal(h.room.gameplay.activeTeamId, 'team2');
  });
}

test('a second required card on the same landing follows the first one', async () => {
  const h = createMultiplayerHarness();
  const card = DEFAULT_COUNTRY_STOPS.flatMap(s => s.challenges).find(c => !c.type && c.targeting?.role && c.drinkRules?.failure === 'target');
  const [first, second] = h.room.routeStops.slice(1, 3).map((stop) => {
    Object.assign(h.room.betaScenario.stops[stop.id], { challenge: structuredClone(card), contentByTeam: {}, mustPlay: true });
    return stop.id;
  });
  h.room.gameplay.teamProgress.team1.currentLeg = 1;
  assert.equal(await h.client().submitRoll(1), true);
  h.setTime(h.room.gameplay.currentAction.movementEndsAt + 1000);
  assert.equal(await h.client().completeMovement(h.room.gameplay.currentAction.id), true);
  const played = () => [...h.room.gameplay.playedBetaStopIdsByTeam.team1];
  assert.deepEqual(played(), [first]);

  assert.equal(await h.client().updateChallenge('COMPLETED'), true);
  assert.equal(await h.client().completeChallenge(), true);
  assert.equal(h.room.gameplay.activeTeamId, 'team1');
  assert.deepEqual(played(), [first, second]);
  assert.equal(h.room.gameplay.challengeRound.stage, 'playing');
});

test('forced teammate challenge respects minimum players and produces a handoff with two teammates', () => {
  const stop = DEFAULT_COUNTRY_STOPS[1];
  const id = getChallengeIdForStop(stop, 'forced', { forceType: 'personalMatch', teamPlayerCount: 1 });
  assert.notEqual(id, 'personal-match');
  const challengeId = getChallengeIdForStop(stop, 'forced', { forceType: 'personalMatch', teamPlayerCount: 2 });
  const challenge = stop.challenges.find(c => c.id === challengeId);
  const players = [{ playerId: 'a', name: 'A' }, { playerId: 'b', name: 'B' }];
  assert.equal(getPersonalMatchRound({ challenge, players }).round.stage, 'handoff');
  const text = stop.challenges.find(c => !c.type && c.targeting);
  assert.equal(getTargetedChallengeRound(text, players).stage, 'playing');
});

test('existing broken text rounds recover without reopening completed results or typed challenges', () => {
  const card = DEFAULT_COUNTRY_STOPS.flatMap(s => s.challenges).find(c => !c.type && c.targeting);
  const broken = { stage: 'result', selectedPlayerId: 'player', targetCursor: 2, resolvedPenaltySips: 3 };
  const repaired = normalizeTargetedChallengeRound(card, broken);
  assert.equal(repaired.stage, 'playing');
  assert.equal(repaired.selectedPlayerId, 'player');
  assert.equal(repaired.targetCursor, 2);
  assert.deepEqual(repaired.drinkRules, card.drinkRules);
  assert.equal(broken.stage, 'result', 'do not mutate transaction input');
  for (const result of ['completed', 'failed']) {
    const completed = { ...broken, result };
    assert.equal(normalizeTargetedChallengeRound(card, completed), completed);
  }
  assert.equal(normalizeTargetedChallengeRound({ ...card, type: 'personalMatch' }, broken), broken);
});

test('Describe the Word and Match Your Teammate share fair per-team player distribution across roles and sessions', () => {
  const players = [
    { playerId: 'p0', name: 'Anna' },
    { playerId: 'p1', name: 'Bram' },
    { playerId: 'p2', name: 'Cleo' },
  ];

  // Across mixed roles (describer, respondent, performer, captain), nobody repeats until all teammates had a turn.
  let targetCursors = {};
  const sequence = ['describer', 'respondent', 'performer', 'captain', 'describer', 'respondent'];
  const picks = [];
  for (const role of sequence) {
    const pick = selectTeamTargetPlayer({
      players, teamId: 'team1', role, targetCursors, sessionId: 'session-fair-1',
    });
    assert.ok(pick);
    picks.push({ role, id: pick.selectedPlayer.playerId });
    targetCursors = pick.nextTargetCursors;
  }

  // First 3 rounds (Describe the Word, Match Your Teammate, Charades) must hit all 3 distinct teammates.
  assert.equal(new Set(picks.slice(0, 3).map((entry) => entry.id)).size, 3);
  // After 6 rounds, every teammate has been picked exactly twice overall.
  for (const player of players) {
    assert.equal(picks.filter((entry) => entry.id === player.playerId).length, 2);
  }
  // Neither Describe the Word nor Match Your Teammate repeats the same player twice.
  const describers = picks.filter((entry) => entry.role === 'describer').map((entry) => entry.id);
  const respondents = picks.filter((entry) => entry.role === 'respondent').map((entry) => entry.id);
  assert.equal(new Set(describers).size, 2);
  assert.equal(new Set(respondents).size, 2);
  // No back-to-back repeats for a 3-player team.
  for (let index = 1; index < picks.length; index += 1) {
    assert.notEqual(picks[index].id, picks[index - 1].id);
  }

  // For a 2-player team alternating word & personalMatch, both players get each role once and 2 turns total.
  const duo = players.slice(0, 2);
  let duoCursors = {};
  const duoPicks = [];
  for (const role of ['describer', 'respondent', 'describer', 'respondent']) {
    const pick = selectTeamTargetPlayer({
      players: duo, teamId: 'team1', role, targetCursors: duoCursors, sessionId: 'session-duo',
    });
    duoPicks.push({ role, id: pick.selectedPlayer.playerId });
    duoCursors = pick.nextTargetCursors;
  }
  assert.notEqual(duoPicks[0].id, duoPicks[1].id);
  assert.equal(new Set(duoPicks.filter((e) => e.role === 'describer').map((e) => e.id)).size, 2);
  assert.equal(new Set(duoPicks.filter((e) => e.role === 'respondent').map((e) => e.id)).size, 2);

  // Across different sessions, the first player is not always Anna (p0).
  const firstPlayers = new Set();
  for (let session = 0; session < 30; session += 1) {
    const pick = selectTeamTargetPlayer({
      players, teamId: 'team1', role: 'describer', targetCursors: {}, sessionId: `session-${session}`,
    });
    firstPlayers.add(pick.selectedPlayer.playerId);
  }
  assert.deepEqual([...firstPlayers].sort(), ['p0', 'p1', 'p2']);

  // Legacy numeric `${teamId}:${role}` cursors migrate cleanly without repeating index 0.
  const migrated = selectTeamTargetPlayer({
    players, teamId: 'team1', role: 'respondent', targetCursors: { 'team1:describer': 1 }, sessionId: '',
  });
  assert.equal(migrated.selectedPlayer.playerId, 'p1');
});

test('resolveLandingChallenge rotates players fairly between Describe the Word and Match Your Teammate', () => {
  const stops = DEFAULT_COUNTRY_STOPS.slice(0, 4);
  const players = [
    { playerId: 'p0', name: 'Anna' },
    { playerId: 'p1', name: 'Bram' },
    { playerId: 'p2', name: 'Cleo' },
  ];
  const scenario = {
    schemaVersion: 1,
    stops: [
      { stopId: stops[1].id, challengeId: 'guess-country-word', content: {} },
      { stopId: stops[2].id, challengeId: 'personal-match', content: {} },
      { stopId: stops[3].id, challengeId: 'guess-country-word', content: {} },
    ],
  };

  let current = { sessionId: 'sess-landing-fair', teamProgress: {}, targetCursors: {} };
  const picked = [];
  for (const stopIndex of [1, 2, 3]) {
    const landing = resolveLandingChallenge({
      betaScenario: scenario,
      actionId: `action-${stopIndex}`,
      current,
      difficulty: 'medium',
      monumentPool: [],
      players,
      requiredTeamIds: ['team1'],
      routeStops: stops,
      startedAt: 1000,
      stopIndex,
      teamId: 'team1',
      fromLeg: stopIndex - 1,
      timerPace: 'relaxed',
    });
    picked.push(landing.challengeRound.selectedPlayerName);
    current = { ...current, ...landing.history };
  }
  // Describe the Word -> Match Your Teammate -> Describe the Word picks all 3 teammates once each.
  assert.deepEqual([...picked].sort(), ['Anna', 'Bram', 'Cleo']);
});

test('countryWordGuess schedules full guessing window after explanation and supports dismissing instructions', async () => {
  const h = createMultiplayerHarness();
  await h.land('countryWordGuess');
  assert.equal(await h.client().updateChallenge('start'), true);

  const started = h.room.gameplay.challengeRound;
  assert.equal(started.stage, 'playing');
  assert.equal(started.guessStartedAt, started.startedAt + COUNTRY_WORD_EXPLANATION_SECONDS * 1000);
  assert.equal(COUNTRY_WORD_EXPLANATION_SECONDS, 15);

  // Rival team cannot dismiss instructions, even if hostDeviceID belongs to a rival player.
  h.room.hostDeviceID = 'team2-phone';
  h.advance(3000);
  assert.equal(await h.client('team2').updateChallenge('dismissInstructions'), false);
  assert.equal(h.room.gameplay.challengeRound.guessStartedAt, started.guessStartedAt);

  // Active team leader can dismiss instructions early and gets the full guessing duration from that moment.
  assert.equal(await h.client('team1').updateChallenge('dismissInstructions'), true);
  const dismissedAt = h.room.gameplay.challengeRound.guessStartedAt;
  assert.equal(dismissedAt, started.startedAt + 3000);
  assert.equal(await h.client('team1').updateChallenge('dismissInstructions'), false, 'second dismiss is a no-op');

  // Timeout is rejected before dismissedAt + durationSeconds, then accepted at deadline.
  h.setTime(dismissedAt + started.durationSeconds * 1000 - 1);
  assert.equal(await h.client().updateChallenge('timeout'), false);
  h.advance(1);
  assert.equal(await h.client().updateChallenge('timeout'), true);
});

test('countryWordGuess dedicated host screen can dismiss instructions for the room', async () => {
  const h = createMultiplayerHarness();
  h.room.hostDeviceID = 'host-laptop';
  await h.land('countryWordGuess');
  assert.equal(await h.client('team1').updateChallenge('start'), true);
  const startedAt = h.room.gameplay.challengeRound.startedAt;

  h.advance(4000);
  assert.equal(await h.client('host', 'host-laptop').updateChallenge('dismissInstructions'), true);
  assert.equal(h.room.gameplay.challengeRound.guessStartedAt, startedAt + 4000);
});
