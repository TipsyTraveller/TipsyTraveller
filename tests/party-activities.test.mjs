import test from 'node:test';
import assert from 'node:assert/strict';
import { createChristmasPlan } from '../app/GameScreen/constants/christmasPlan.js';
import { getTeamDrinkTotal } from '../app/GameScreen/drinkLedger.js';
import { canBet } from '../app/GameScreen/party.js';
import { getActivityDeadline } from '../app/GameScreen/partyActivity.js';
import { createMultiplayerHarness } from '../scripts/test-support/multiplayerHarness.mjs';

const setup = () => {
  const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });
  h.room.gameplay.roadblockHistory = [{ teamId: 'team1' }];
  return h;
};
const land = (h, country, teamId) => h.landAt(h.room.routeStops.findIndex(({ id }) => id === country), teamId);
const round = (h) => h.room.gameplay.challengeRound;
const progress = (h, teamId) => h.room.gameplay.teamProgress[teamId];
const act = (h, type, extra = {}, teamId) => h.client(teamId).updateChallenge({
  type, roundId: round(h).activityRoundId, ...extra,
});

test('each team gets exactly one charades assignment, with a different word', () => {
  const plan = createChristmasPlan();
  const words = ['team1', 'team2', 'team3'].map((teamId) => {
    const cards = Object.values(plan.stops).map((stop) => stop[teamId]).filter(({ kind }) => kind === 'charades');
    assert.equal(cards.length, 1);
    return cards[0].word;
  });
  assert.equal(new Set(words).size, 3);
});

test('the charades assignment catches up at the finish, starts timer on ready, and awards remaining seconds as points once', async () => {
  const h = setup();
  await h.landAt(h.routeModel.finalStopIndex, 'team1');
  assert.equal(round(h).activityWord, 'sneeuwengel');
  assert.equal(round(h).stage, 'handoff');
  assert.equal(progress(h, 'team1').isDone, true);
  const score = progress(h, 'team1').score;
  assert.equal(await act(h, 'revealCharades', {}, 'team2'), false);
  assert.equal(await act(h, 'revealCharades'), true);
  assert.equal(round(h).stage, 'playing');
  assert.equal(round(h).durationSeconds, 30);
  const startedAt = round(h).startedAt;
  assert.equal(Number.isFinite(startedAt), true);
  h.setTime(startedAt + 11500);
  assert.equal(await act(h, 'judgeActivity', { success: false }), false);
  assert.equal(await act(h, 'judgeActivity', { success: true }), true);
  assert.equal(await act(h, 'judgeActivity', { success: true }), false);
  assert.equal(round(h).result, 'completed');
  assert.equal(round(h).pointsAwarded, 19);
  assert.equal(progress(h, 'team1').score, score + 19);
  assert.equal(progress(h, 'team1').charadesPlayed, true);

  const alreadyPlayed = setup();
  progress(alreadyPlayed, 'team1').charadesPlayed = true;
  await alreadyPlayed.landAt(alreadyPlayed.routeModel.finalStopIndex, 'team1');
  assert.equal(round(alreadyPlayed), null);
});

test('charades times out after 30 seconds, awards 1 point just before expiry, and sync sip verdict requires 15 seconds', async () => {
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
  assert.equal(progress(h, 'team2').charadesPlayed, true);

  const buzzer = setup();
  await land(buzzer, 'netherlands', 'team3');
  const beforeBuzzerScore = progress(buzzer, 'team3').score;
  assert.equal(await act(buzzer, 'revealCharades'), true);
  buzzer.setTime(getActivityDeadline(round(buzzer)) - 200);
  assert.equal(await act(buzzer, 'judgeActivity', { success: true }), true);
  assert.equal(round(buzzer).pointsAwarded, 1);
  assert.equal(progress(buzzer, 'team3').score, beforeBuzzerScore + 1);

  const sync = setup();
  await land(sync, 'ireland', 'team3');
  await act(sync, 'startActivity');
  assert.equal(await act(sync, 'judgeActivity', { success: false }), false);
  sync.setTime(getActivityDeadline(round(sync)));
  assert.equal(await act(sync, 'judgeActivity', { success: false }), true);
  assert.equal(await act(sync, 'judgeActivity', { success: false }), false);
  assert.equal(getTeamDrinkTotal(progress(sync, 'team3').playerDrinks), 6);
  assert.equal(round(sync).pointsAwarded, 0);
});

test('a successful Blinde Synchroon-Slok awards Team 3 ten points once', async () => {
  const h = setup();
  await land(h, 'ireland', 'team3');
  const score = progress(h, 'team3').score;
  await act(h, 'startActivity');
  h.setTime(getActivityDeadline(round(h)));
  assert.equal(await act(h, 'judgeActivity', { success: true }), true);
  assert.equal(await act(h, 'judgeActivity', { success: true }), false);
  assert.equal(round(h).pointsAwarded, 10);
  assert.equal(progress(h, 'team3').score, score + 10);
  assert.equal(getTeamDrinkTotal(progress(h, 'team3').playerDrinks), 3);
});

for (const result of ['COMPLETED', 'FAILED']) {
  test(`an ordinary Christmas challenge scores once on ${result}`, async () => {
    const h = setup();
    progress(h, 'team1').hiveMindPlayed = true;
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
  // Team 2 lands on its first normal text challenge (luxembourg) -> upgraded to Hive Mind.
  const h2 = setup();
  await land(h2, 'luxembourg', 'team2');
  assert.equal(round(h2).activityKind, 'hiveMind');
  assert.notEqual(round(h2).hiveCategoryPicker.teamId, 'team2');
  assert.equal(await act(h2, 'judgeActivity', { success: true, misses: 0 }, 'team2'), true);
  assert.equal(progress(h2, 'team2').hiveMindPlayed, true);
  assert.equal(await h2.client('team2').completeChallenge(), true);

  // Subsequent normal challenge (norway) plays normally, not Hive Mind.
  await land(h2, 'norway', 'team2');
  assert.equal(round(h2).activityKind, undefined);
  assert.equal(round(h2).stage, 'playing');

  // Team 3 lands on its first normal text challenge (united-kingdom) -> upgraded to Hive Mind.
  const h3 = setup();
  await land(h3, 'united-kingdom', 'team3');
  assert.equal(round(h3).activityKind, 'hiveMind');
  assert.notEqual(round(h3).hiveCategoryPicker.teamId, 'team3');

  // Team 1 already played Hive Mind -> landing on a planned Hive Mind stop (denmark) falls back to a normal challenge.
  const h1 = setup();
  progress(h1, 'team1').hiveMindPlayed = true;
  await land(h1, 'denmark', 'team1');
  assert.equal(round(h1).activityKind, undefined);
  assert.equal(round(h1).stage, 'playing');

  // Finishing without ever playing Hive Mind does NOT force Hive Mind at the finish.
  const finish = setup();
  progress(finish, 'team2').charadesPlayed = true;
  await finish.landAt(finish.routeModel.finalStopIndex, 'team2');
  assert.equal(round(finish), null);
});

test('Tirana weather is fixed for the round and only a valid distribution can finish it', async () => {
  const h = setup();
  await land(h, 'albania', 'team3');
  assert.equal(round(h).weatherLocation.city, 'Tirana');
  assert.equal(await act(h, 'publishTemperature', { celsius: 14.2 }), true);
  assert.equal(round(h).weatherSips, 14);
  assert.equal(await act(h, 'publishTemperature', { celsius: -2 }), false);
  assert.equal(await act(h, 'distributeWeatherSips', { amounts: { 'team3-p0': 15 } }), false);
  assert.equal(await act(h, 'distributeWeatherSips', { amounts: { 'team2-p0': 14 } }), false);
  const score = progress(h, 'team3').score;
  const amounts = { 'team3-p0': 4, 'team3-p1': 5, 'team3-p2': 5 };
  assert.equal(await act(h, 'distributeWeatherSips', { amounts }), true);
  assert.equal(await act(h, 'distributeWeatherSips', { amounts }), false);
  assert.equal(progress(h, 'team3').score, score);
  for (const [id, sips] of Object.entries(amounts)) assert.equal(progress(h, 'team3').playerDrinks[id].drinks, sips);
});
