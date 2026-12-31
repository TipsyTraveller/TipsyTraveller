import test from 'node:test';
import assert from 'node:assert/strict';
import { createChristmasPlan } from '../app/GameScreen/constants/christmasPlan.js';
import { getTeamDrinkTotal } from '../app/GameScreen/drinkLedger.js';
import { canBet, getResultDrinks, placeBet } from '../app/GameScreen/party.js';
import {
  getActivityDeadline,
  getCharadesPoints,
  getSipSyncTarget,
  SIP_HOST_OVERRIDE_DELAY_MS,
} from '../app/GameScreen/partyActivity.js';
import { toPlannedRoundContent } from '../app/GameScreen/plannedScenario.js';
import { createMultiplayerHarness } from '../scripts/test-support/multiplayerHarness.mjs';

const setup = (plan = createChristmasPlan()) => {
  const h = createMultiplayerHarness({ christmasPlan: plan });
  h.room.gameplay.roadblockHistory = [{ teamId: 'team1' }];
  return h;
};
const land = (h, country, teamId) => h.landAt(h.room.routeStops.findIndex(({ id }) => id === country), teamId);
const round = (h) => h.room.gameplay.challengeRound;
const progress = (h, teamId) => h.room.gameplay.teamProgress[teamId];
const act = (h, type, extra = {}, teamId) => h.client(teamId).updateChallenge({
  type, roundId: round(h).activityRoundId, ...extra,
});

test('each team gets charades assignments, every one with a different word', () => {
  const plan = createChristmasPlan();
  const words = ['team1', 'team2', 'team3'].flatMap((teamId) => {
    const cards = Object.values(plan.stops).map((stop) => stop[teamId]).filter(({ kind }) => kind === 'charades');
    assert.ok(cards.length >= 2, teamId);
    return cards.map(({ word }) => word);
  });
  assert.equal(new Set(words).size, words.length);
});

test('charades starts its timer on ready and awards 1 point per 2 remaining seconds (max 15) once on its own stop', async () => {
  const h = setup();
  await land(h, 'united-kingdom', 'team1');
  assert.equal(round(h).activityWord, 'sneeuwpop maken');
  assert.equal(round(h).stage, 'handoff');
  const score = progress(h, 'team1').score;
  assert.equal(await act(h, 'revealCharades', {}, 'team2'), false);
  assert.equal(await act(h, 'revealCharades'), true);
  assert.equal(round(h).stage, 'playing');
  assert.equal(round(h).durationSeconds, 30);
  const startedAt = round(h).startedAt;
  assert.equal(Number.isFinite(startedAt), true);
  assert.equal(getCharadesPoints(round(h), startedAt + 500), 15);
  assert.equal(getCharadesPoints(round(h), startedAt + 11500), 10);
  h.setTime(startedAt + 11500);
  assert.equal(await act(h, 'judgeActivity', { success: false }), false);
  assert.equal(await act(h, 'judgeActivity', { success: true }), true);
  assert.equal(await act(h, 'judgeActivity', { success: true }), false);
  assert.equal(round(h).result, 'completed');
  assert.equal(round(h).pointsAwarded, 10);
  assert.equal(progress(h, 'team1').score, score + 10);
});

test('every team arriving in Greece waits for the shared finale without an individual card', async () => {
  for (const teamId of ['team1', 'team2', 'team3']) {
    const h = setup();
    const finish = h.routeModel.finalStopIndex;
    await h.landAt(finish, teamId);
    assert.equal(progress(h, teamId).isDone, true);
    assert.equal(h.room.gameplay.phase, 'waiting');
    assert.equal(round(h), null);
    assert.equal(h.room.gameplay.challengeId ?? null, null);
  }
});

test('a Christmas room created before Greece had assignments finishes without a challenge', async () => {
  const h = setup();
  delete h.room.eventScenario.stops.greece;
  await h.landAt(h.routeModel.finalStopIndex, 'team2');
  assert.equal(progress(h, 'team2').isDone, true);
  assert.equal(round(h), null);
  assert.equal(h.room.gameplay.challengeId ?? null, null);
});

test('charades times out after 30 seconds, awards 1 point just before expiry', async () => {
  const h = setup();
  await land(h, 'andorra', 'team2');
  assert.equal(await act(h, 'revealCharades'), true);
  assert.equal(round(h).stage, 'playing');
  assert.equal(await act(h, 'timeoutCharades'), false);
  h.setTime(getActivityDeadline(round(h)));
  assert.equal(await act(h, 'judgeActivity', { success: true }), false);
  assert.equal(await act(h, 'timeoutCharades', {}, 'team1'), true);
  assert.equal(round(h).result, 'failed');
  assert.equal(round(h).pointsAwarded, 0);

  const buzzer = setup();
  await land(buzzer, 'netherlands', 'team3');
  const beforeBuzzerScore = progress(buzzer, 'team3').score;
  assert.equal(await act(buzzer, 'revealCharades'), true);
  buzzer.setTime(getActivityDeadline(round(buzzer)) - 200);
  assert.equal(await act(buzzer, 'judgeActivity', { success: true }), true);
  assert.equal(round(buzzer).pointsAwarded, 1);
  assert.equal(progress(buzzer, 'team3').score, beforeBuzzerScore + 1);
});

test('Blinde Synchroon-Slok sync target requires 3 of 4 players and scales for smaller teams', () => {
  assert.deepEqual(getSipSyncTarget(4), { required: 3, total: 4 });
  assert.deepEqual(getSipSyncTarget(3), { required: 2, total: 3 });
  assert.deepEqual(getSipSyncTarget(2), { required: 2, total: 2 });
  assert.deepEqual(getSipSyncTarget(5), { required: 4, total: 5 });
  assert.deepEqual(getSipSyncTarget(1), { required: 3, total: 4 });
  assert.deepEqual(getSipSyncTarget(0), { required: 3, total: 4 });
  assert.deepEqual(getSipSyncTarget(undefined), { required: 3, total: 4 });
});

test('opposing teams can bet before the 15s countdown, then both leaders vote with unanimous yes worth ten points', async () => {
  const h = setup();
  await land(h, 'ireland', 'team3');
  assert.deepEqual(round(h).sipJuryTeamIds, ['team1', 'team2']);
  assert.equal(canBet(h.room.gameplay, 'team1'), true);
  assert.equal(canBet(h.room.gameplay, 'team2'), true);
  assert.equal(canBet(h.room.gameplay, 'team3'), false);
  h.room.gameplay = placeBet(h.room.gameplay, { teamId: 'team1', success: true, sips: 2 });
  assert.equal(canBet(h.room.gameplay, 'team1'), false);
  assert.equal(canBet(h.room.gameplay, 'team2'), true);
  const score = progress(h, 'team3').score;
  const vote = (teamId, success, extra = {}) => act(h, 'voteSynchronizedSip', { success, ...extra }, teamId);
  assert.equal(await vote('team1', true), false);
  assert.equal(await act(h, 'startActivity', {}, 'team1'), false);
  assert.equal(await act(h, 'startActivity'), true);
  // Starting the timer closes betting immediately for teams that have not bet yet.
  assert.equal(canBet(h.room.gameplay, 'team2'), false);
  assert.equal(placeBet(h.room.gameplay, { teamId: 'team2', success: false, sips: 1 }), undefined);
  h.setTime(getActivityDeadline(round(h)) - 1);
  assert.equal(await vote('team1', true), false);
  h.setTime(getActivityDeadline(round(h)));

  assert.equal(await vote('team3', true, { voterTeamId: 'team1' }), false);
  assert.equal(await vote('team1', true, { roundId: 'older-round' }), false);
  assert.equal(await h.client('team1', 'lobby-observer').updateChallenge({
    type: 'voteSynchronizedSip', roundId: round(h).activityRoundId, success: true,
  }), false);
  assert.equal(await act(h, 'judgeActivity', { success: true }), false);
  assert.equal(await vote('team1', true, { voterTeamId: 'team2' }), true);
  assert.deepEqual(round(h).sipVotes, { team1: true });
  assert.equal(round(h).stage, 'playing');
  assert.equal(progress(h, 'team3').score, score);
  const confirm = (teamId, success) => act(h, 'confirmSynchronizedSipVote', { success }, teamId);
  assert.equal(await confirm('team2', true), false);
  assert.equal(await confirm('team1', true), true);
  assert.equal(await vote('team1', false), true);
  assert.equal(round(h).sipConfirmedVotes.team1, false);
  assert.equal(await confirm('team1', true), false);
  assert.equal(await vote('team1', true), true);
  assert.equal(await vote('team2', true), true);
  assert.equal(round(h).stage, 'playing');
  assert.equal(await confirm('team2', true), true);
  assert.equal(await confirm('team1', true), true);
  assert.equal(await vote('team2', false), false);
  assert.deepEqual(round(h).sipVotes, { team1: true, team2: true });
  assert.equal(round(h).result, 'completed');
  assert.equal(round(h).pointsAwarded, 10);
  assert.equal(progress(h, 'team3').score, score + 10);
  // 1 round sip + 2 winning bet sips from team1 = 3 sips per player across 3 players.
  assert.equal(getTeamDrinkTotal(progress(h, 'team3').playerDrinks), 9);
  assert.equal(getTeamDrinkTotal(progress(h, 'team1').playerDrinks), 0);
  assert.deepEqual(h.room.gameplay.party.betResult.bets, [{ teamId: 'team1', won: true, sips: 2 }]);
  const resultDrinks = getResultDrinks({
    bets: h.room.gameplay.party.betResult.bets,
    challenge: round(h),
    difficulty: 'medium',
    getLabel: (id) => id,
    teamId: 'team3',
  });
  assert.equal(resultDrinks.length, 2);
  assert.equal(resultDrinks[0].key, 'penalty');
  assert.equal(resultDrinks[1].key, 'team1');
  assert.equal(resultDrinks[1].sips, 2);
});

const splitJury = async ({ bets = [] } = {}) => {
  const h = setup();
  await land(h, 'ireland', 'team3');
  for (const bet of bets) {
    h.room.gameplay = placeBet(h.room.gameplay, bet);
  }
  assert.equal(await act(h, 'startActivity'), true);
  h.setTime(getActivityDeadline(round(h)));
  // A room already in progress may not have snapshotted its jury.
  delete round(h).sipJuryTeamIds;
  assert.equal(await act(h, 'voteSynchronizedSip', { success: false }, 'team2'), true);
  assert.equal(await act(h, 'voteSynchronizedSip', { success: true }, 'team1'), true);
  assert.equal(await act(h, 'confirmSynchronizedSipVote', { success: false }, 'team2'), true);
  assert.equal(await act(h, 'acceptSynchronizedSipSplit', { success: false }, 'team2'), false);
  assert.equal(await act(h, 'confirmSynchronizedSipVote', { success: true }, 'team1'), true);
  assert.deepEqual(round(h).sipVotes, { team2: false, team1: true });
  assert.equal(round(h).stage, 'playing');
  assert.equal(getTeamDrinkTotal(progress(h, 'team3').playerDrinks), 0);
  return h;
};

test('a split jury can switch after both confirmations and clear an earlier split acceptance', async () => {
  const h = await splitJury();
  const score = progress(h, 'team3').score;
  assert.equal(await act(h, 'acceptSynchronizedSipSplit', { success: true }, 'team1'), true);
  assert.equal(await act(h, 'voteSynchronizedSip', { success: true }, 'team2'), true);
  assert.equal(round(h).sipSplitAccepted, null);
  assert.equal(round(h).sipConfirmedVotes.team2, false);
  assert.equal(await act(h, 'acceptSynchronizedSipSplit', { success: false }, 'team2'), false);
  assert.equal(await act(h, 'confirmSynchronizedSipVote', { success: true }, 'team2'), true);
  assert.equal(round(h).result, 'completed');
  assert.equal(progress(h, 'team3').score, score + 10);
  assert.equal(getTeamDrinkTotal(progress(h, 'team3').playerDrinks), 3);
});

test('both jurors have to accept a split before recording failure, one extra sip, and settled bets', async () => {
  const h = await splitJury({
    bets: [
      { teamId: 'team1', success: true, sips: 1 },
      { teamId: 'team2', success: false, sips: 2 },
    ],
  });
  const score = progress(h, 'team3').score;
  assert.equal(await act(h, 'acceptSynchronizedSipSplit', { success: true }, 'team3'), false);
  assert.equal(await act(h, 'acceptSynchronizedSipSplit', { success: false }, 'team1'), false);
  assert.equal(await act(h, 'acceptSynchronizedSipSplit', { success: true }, 'team1'), true);
  assert.equal(await act(h, 'acceptSynchronizedSipSplit', { success: true }, 'team1'), false);
  assert.equal(round(h).stage, 'playing');
  assert.equal(await act(h, 'acceptSynchronizedSipSplit', { success: false }, 'team2'), true);
  assert.equal(round(h).result, 'failed');
  assert.equal(round(h).pointsAwarded, 0);
  assert.equal(progress(h, 'team3').score, score);
  // 2 round sips + 2 winning bet sips from team2 = 4 sips per player across 3 players.
  assert.equal(getTeamDrinkTotal(progress(h, 'team3').playerDrinks), 12);
  // team1 lost its 1-sip bet across 3 players; team2 won so drinks 0.
  assert.equal(getTeamDrinkTotal(progress(h, 'team1').playerDrinks), 3);
  assert.equal(getTeamDrinkTotal(progress(h, 'team2').playerDrinks), 0);
  assert.deepEqual(h.room.gameplay.party.betResult.bets, [
    { teamId: 'team1', won: false, sips: 1 },
    { teamId: 'team2', won: true, sips: 2 },
  ]);
});

for (const result of ['COMPLETED', 'FAILED']) {
  test(`an ordinary Christmas challenge scores once on ${result}`, async () => {
    // A plan made in the planner can hold any plain text card.
    const plan = createChristmasPlan();
    plan.stops.slovenia.team1 = { title: 'Kerstkaart', prompt: 'Zing samen een kerstlied.' };
    const h = setup(plan);
    progress(h, 'team1').hiveMindPlayed = true;
    h.room.gameplay.playedChristmasTypesByTeam = {
      team1: ['countryWordGuess', 'geoGuessr', 'sizeItUp', 'personalMatch', 'quiz', 'charades', 'synchronizedSip'],
    };
    await land(h, 'slovenia', 'team1');
    const before = progress(h, 'team1');
    const points = result === 'COMPLETED' ? 10 : 0;
    assert.equal(await h.client().updateChallenge(result), true);
    assert.equal(await h.client().updateChallenge(result), false);
    assert.equal(round(h).pointsAwarded, points);
    assert.equal(progress(h, 'team1').challengePoints, before.challengePoints + points);
    assert.equal(progress(h, 'team1').score, before.score + points);
  });
}

test('Hive Mind assigns one sip per player per miss, rotates opposing pickers, forbids early stop, and scores within 3 attempts', async () => {
  const h = setup();
  await land(h, 'denmark', 'team1');
  const firstPicker = round(h).hiveCategoryPicker;
  assert.equal(firstPicker.teamId, 'team2');
  assert.equal(firstPicker.name, h.members.team2[firstPicker.playerId].name);
  assert.equal(canBet(h.room.gameplay, 'team2'), true);

  assert.equal(await act(h, 'judgeActivity', { success: false, misses: 0 }), true);
  assert.equal(round(h).stage, 'retry');
  assert.equal(canBet(h.room.gameplay, 'team2'), false);
  // Early quit is not allowed: the team must drink and keep trying until they match.
  assert.equal(await act(h, 'finishHive', { misses: 1 }), false);
  assert.equal(await act(h, 'retryHive', { misses: 1 }), true);
  const secondPicker = round(h).hiveCategoryPicker;
  assert.equal(secondPicker.teamId, 'team3');
  assert.equal(secondPicker.name, h.members.team3[secondPicker.playerId].name);
  assert.equal(canBet(h.room.gameplay, 'team2'), false);

  assert.equal(await act(h, 'judgeActivity', { success: false, misses: 0 }), false);
  assert.equal(await act(h, 'judgeActivity', { success: false, misses: 1 }), true);
  assert.equal(await act(h, 'retryHive', { misses: 2 }), true);
  assert.equal(round(h).hiveCategoryPicker.teamId, 'team2');
  assert.notEqual(round(h).hiveCategoryPicker.playerId, firstPicker.playerId);

  // Attempt 3 (2 misses) still earns 10 points.
  assert.equal(await act(h, 'judgeActivity', { success: true, misses: 2 }), true);
  assert.equal(round(h).stage, 'result');
  assert.equal(round(h).result, 'completed');
  assert.equal(getTeamDrinkTotal(progress(h, 'team1').playerDrinks), 6);
  assert.equal(round(h).pointsAwarded, 10);
  assert.equal(progress(h, 'team1').hiveMindPlayed, true);
});

test('Hive Mind awards zero points after more than 3 attempts but continues until a match', async () => {
  const h = setup();
  await land(h, 'denmark', 'team1');
  const startScore = progress(h, 'team1').score;

  for (let miss = 0; miss < 3; miss += 1) {
    assert.equal(await act(h, 'judgeActivity', { success: false, misses: miss }), true);
    assert.equal(round(h).stage, 'retry');
    assert.equal(await act(h, 'finishHive', { misses: miss + 1 }), false);
    assert.equal(await act(h, 'retryHive', { misses: miss + 1 }), true);
    assert.equal(round(h).stage, 'playing');
  }

  // Attempt 4 (3 misses) -> still can miss again and continue, then match for 0 points.
  assert.equal(await act(h, 'judgeActivity', { success: false, misses: 3 }), true);
  assert.equal(await act(h, 'retryHive', { misses: 4 }), true);
  assert.equal(await act(h, 'judgeActivity', { success: true, misses: 4 }), true);
  assert.equal(round(h).stage, 'result');
  assert.equal(round(h).result, 'failed');
  assert.equal(round(h).pointsAwarded, 0);
  assert.equal(round(h).resolvedPenaltySips, 4);
  assert.equal(progress(h, 'team1').score, startScore);
  assert.equal(getTeamDrinkTotal(progress(h, 'team1').playerDrinks), 12);
  assert.equal(progress(h, 'team1').hiveMindPlayed, true);
});

test('each team gets Hive Mind once on its first normal challenge, never repeats it, and is not forced at the finish', async () => {
  // Team 2 lands on its plain text card (romania) before its planned stop -> upgraded to Hive Mind.
  const h2 = setup();
  await land(h2, 'romania', 'team2');
  assert.equal(round(h2).activityKind, 'hiveMind');
  assert.notEqual(round(h2).hiveCategoryPicker.teamId, 'team2');
  assert.equal(await act(h2, 'judgeActivity', { success: true, misses: 0 }, 'team2'), true);
  assert.equal(progress(h2, 'team2').hiveMindPlayed, true);
  assert.equal(await h2.client('team2').completeChallenge(), true);

  // Its planned Hive Mind stop (slovenia) also obeys the text card gate.
  await land(h2, 'slovenia', 'team2');
  assert.equal(round(h2).activityKind, undefined);
  assert.notEqual(h2.room.gameplay.challengeId, 'christmas-hive-mind-fallback');

  // Team 3 lands on its first normal text challenge (united-kingdom) -> upgraded to Hive Mind.
  const h3 = setup();
  await land(h3, 'united-kingdom', 'team3');
  assert.equal(round(h3).activityKind, 'hiveMind');
  assert.notEqual(round(h3).hiveCategoryPicker.teamId, 'team3');

  // An older room can have the Hive Mind flag without a type history.
  const h1 = setup();
  progress(h1, 'team1').hiveMindPlayed = true;
  await land(h1, 'denmark', 'team1');
  assert.equal(round(h1).activityKind, undefined);
  assert.notEqual(h1.room.gameplay.challengeId, 'christmas-hive-mind-fallback');

  // Finishing without ever playing Hive Mind does NOT force Hive Mind at the finish.
  const finish = setup();
  await finish.landAt(finish.routeModel.finalStopIndex, 'team2');
  assert.notEqual(round(finish)?.activityKind, 'hiveMind');
});

test('a Christmas text card waits for all playable types in its own team plan', async () => {
  const h = setup();
  progress(h, 'team2').hiveMindPlayed = true;
  const team2 = ['countryWordGuess', 'geoGuessr', 'personalMatch', 'quiz', 'charades', 'synchronizedSip'];
  h.room.gameplay.playedChristmasTypesByTeam = { team2, team3: [...team2, 'sizeItUp', 'weatherSips'] };

  await land(h, 'romania', 'team2');
  assert.ok(round(h).sizeRoundId);
  assert.ok(h.room.gameplay.playedChristmasTypesByTeam.team2.includes('sizeItUp'));
  assert.equal(await h.client('team2').updateChallenge({ type: 'submitSizeEstimate', estimatedRatio: round(h).trueRatio }), true);
  assert.equal(await h.client('team2').completeChallenge(), true);

  await land(h, 'romania', 'team2');
  assert.equal(h.room.gameplay.challengeId, 'christmas-text-romania-team2');
});

test('Tirana weather ends the round on the rounded temperature, with the sips left to the team', async () => {
  const h = setup();
  await land(h, 'albania', 'team3');
  assert.equal(round(h).weatherLocation.city, 'Tirana');
  const { score, playerDrinks } = progress(h, 'team3');
  assert.equal(await act(h, 'publishTemperature', { celsius: 5.8 }), true);
  assert.deepEqual([round(h).stage, round(h).celsius, round(h).weatherSips], ['result', 6, 6]);
  assert.equal(await act(h, 'publishTemperature', { celsius: -2 }), false);
  assert.equal(progress(h, 'team3').score, score);
  assert.deepEqual(progress(h, 'team3').playerDrinks, playerDrinks);
});

test('Freezing weather rounds to a whole temperature and costs no sips', async () => {
  const h = setup();
  await land(h, 'albania', 'team3');
  assert.equal(await act(h, 'publishTemperature', { celsius: -0.4 }), true);
  assert.deepEqual([Object.is(round(h).celsius, 0), round(h).weatherSips], [true, 0]);
});

test('Blinde Synchroon-Slok allows host override after 20s grace for a silent jury team or unconfirmed split', async () => {
  const h = setup();
  await land(h, 'ireland', 'team3');
  assert.equal(await act(h, 'startActivity'), true);
  const deadline = getActivityDeadline(round(h));
  h.setTime(deadline);
  assert.equal(await act(h, 'voteSynchronizedSip', { success: true }, 'team1'), true);
  assert.equal(await act(h, 'confirmSynchronizedSipVote', { success: true }, 'team1'), true);
  // Before 20s grace expires, host cannot override silent team2.
  h.setTime(deadline + SIP_HOST_OVERRIDE_DELAY_MS - 1);
  assert.equal(await act(h, 'hostOverrideSynchronizedSip', { targetTeamId: 'team2', success: true }, 'team1'), false);
  // Non-host (team2 or team3) can never use host override.
  h.setTime(deadline + SIP_HOST_OVERRIDE_DELAY_MS);
  assert.equal(await act(h, 'hostOverrideSynchronizedSip', { targetTeamId: 'team2', success: true }, 'team3'), false);
  // Host (team1-phone) steps in for silent team2 and resolves the round.
  const scoreBefore = progress(h, 'team3').score;
  assert.equal(await act(h, 'hostOverrideSynchronizedSip', { targetTeamId: 'team2', success: true }, 'team1'), true);
  assert.equal(round(h).stage, 'result');
  assert.equal(round(h).result, 'completed');
  assert.equal(round(h).pointsAwarded, 10);
  assert.equal(progress(h, 'team3').score, scoreBefore + 10);

  // Also test host override resolving a stuck split verdict.
  const split = await splitJury();
  const splitDeadline = getActivityDeadline(round(split));
  assert.equal(await act(split, 'acceptSynchronizedSipSplit', { success: true }, 'team1'), true);
  split.setTime(splitDeadline + SIP_HOST_OVERRIDE_DELAY_MS);
  assert.equal(await act(split, 'hostOverrideSynchronizedSip', { targetTeamId: 'team2' }, 'team1'), true);
  assert.equal(round(split).stage, 'result');
  assert.equal(round(split).result, 'failed');
  assert.equal(getTeamDrinkTotal(progress(split, 'team3').playerDrinks), 6);
});

test('Size It Up always awards 10 points on pass and 0 on fail on any Christmas stop', async () => {
  const passGame = setup();
  await land(passGame, 'andorra', 'team1');
  assert.equal(round(passGame).sizeRoundId, 'cross-human-tuktuk');
  const beforePass = progress(passGame, 'team1').score;
  assert.equal(await passGame.client('team1').updateChallenge({
    type: 'submitSizeEstimate',
    estimatedRatio: round(passGame).trueRatio,
  }), true);
  assert.equal(round(passGame).result, 'passed');
  assert.equal(round(passGame).pointsAwarded, 10);
  assert.equal(progress(passGame, 'team1').score, beforePass + 10);

  const failGame = setup();
  await land(failGame, 'andorra', 'team1');
  const beforeFail = progress(failGame, 'team1').score;
  assert.equal(await failGame.client('team1').updateChallenge({
    type: 'submitSizeEstimate',
    estimatedRatio: round(failGame).trueRatio * 3,
  }), true);
  assert.equal(round(failGame).result, 'failed');
  assert.equal(round(failGame).pointsAwarded, 0);
  assert.equal(progress(failGame, 'team1').score, beforeFail);
});

test('replacesChristmasText never duplicates any planned or used word, personalMatch question, or sizeItUp pair', async () => {
  const h = setup();
  const stops = h.room.eventScenario.stops;
  const planned = Object.values(stops).flatMap((row) => Object.values(row)
    .map(({ fixedContent }) => fixedContent && toPlannedRoundContent(fixedContent)).filter(Boolean));
  const plannedWords = new Set(planned.map((content) => content.secretWord).filter(Boolean));
  const plannedQuestions = new Set(planned.map((content) => content.questionId).filter(Boolean));
  const plannedSizes = new Set(planned.map((content) => content.sizeRoundId || content.sizeRound?.id).filter(Boolean));
  assert.ok(plannedWords.size >= 14, 'expected planned words from preset');
  assert.ok(plannedQuestions.size >= 6, 'expected planned personalMatch questions from preset');
  assert.ok(plannedSizes.size >= 10, 'expected planned sizeItUp pairs from preset');

  // Force Team 2 to hit romania text replacement while missing only countryWordGuess, personalMatch, or sizeItUp.
  for (const missingType of ['countryWordGuess', 'personalMatch', 'sizeItUp']) {
    const game = setup();
    progress(game, 'team2').hiveMindPlayed = true;
    const allOther = ['countryWordGuess', 'geoGuessr', 'sizeItUp', 'personalMatch', 'quiz', 'charades', 'synchronizedSip']
      .filter((type) => type !== missingType);
    game.room.gameplay.playedChristmasTypesByTeam = { team2: allOther };
    await land(game, 'romania', 'team2');
    const landed = round(game);
    if (missingType === 'countryWordGuess') {
      assert.ok(landed.secretWord);
      assert.equal(plannedWords.has(landed.secretWord), false, `word ${landed.secretWord} collided with planned words`);
      assert.ok(game.room.gameplay.usedCountryWords.includes(landed.secretWord));
    } else if (missingType === 'personalMatch') {
      assert.ok(landed.personalQuestionId);
      assert.equal(plannedQuestions.has(landed.personalQuestionId), false, `question ${landed.personalQuestionId} collided`);
    } else {
      assert.ok(landed.sizeRoundId);
      assert.equal(plannedSizes.has(landed.sizeRoundId), false, `size round ${landed.sizeRoundId} collided`);
    }
  }
});
