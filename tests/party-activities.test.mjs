import test from 'node:test';
import assert from 'node:assert/strict';
import { createChristmasPlan } from '../app/GameScreen/constants/christmasPlan.js';
import { getTeamDrinkTotal } from '../app/GameScreen/drinkLedger.js';
import { getActivityDeadline } from '../app/GameScreen/partyActivity.js';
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

test('charades awards 10 points once on its own stop', async () => {
  const h = setup();
  await land(h, 'united-kingdom', 'team1');
  assert.equal(round(h).activityWord, 'sneeuwengel');
  assert.equal(round(h).stage, 'handoff');
  const score = progress(h, 'team1').score;
  assert.equal(await act(h, 'revealCharades', {}, 'team2'), false);
  assert.equal(await act(h, 'revealCharades'), true);
  assert.equal(await act(h, 'startActivity'), true);
  assert.equal(round(h).durationSeconds, 30);
  assert.equal(await act(h, 'judgeActivity', { success: true }), true);
  assert.equal(await act(h, 'judgeActivity', { success: true }), false);
  assert.equal(progress(h, 'team1').score, score + 10);
});

test('every team that arrives in Greece plays its own final assignment, never a skipped charades card', async () => {
  for (const teamId of ['team1', 'team2', 'team3']) {
    const h = setup();
    const finish = h.routeModel.finalStopIndex;
    await h.landAt(finish, teamId);
    assert.equal(progress(h, teamId).isDone, true);
    assert.equal(h.room.gameplay.phase, 'challenge');
    assert.equal(h.room.gameplay.challengeStop, finish);
    assert.equal(h.room.gameplay.challengeId, h.room.eventScenario.stops.greece[teamId].challengeId);
    assert.ok(round(h));
    assert.notEqual(round(h).activityKind, 'charades');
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

test('charades times out after 30 seconds and sync sip verdict requires 15 seconds', async () => {
  const h = setup();
  await land(h, 'andorra', 'team2');
  await act(h, 'revealCharades');
  await act(h, 'startActivity');
  assert.equal(await act(h, 'timeoutCharades'), false);
  h.setTime(getActivityDeadline(round(h)));
  assert.equal(await act(h, 'judgeActivity', { success: true }), false);
  assert.equal(await act(h, 'timeoutCharades', {}, 'team1'), true);
  assert.equal(round(h).pointsAwarded, 0);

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
    // The bundled route has no plain text cards, but a plan made in the planner can.
    const plan = createChristmasPlan();
    plan.stops.slovenia.team1 = { title: 'Kerstkaart', prompt: 'Zing samen een kerstlied.' };
    const h = setup(plan);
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

test('Hive Mind assigns one sip per player per miss, with optional retries', async () => {
  const h = setup();
  await land(h, 'denmark', 'team1');
  const firstPicker = round(h).hiveCategoryPicker;
  assert.equal(firstPicker.teamId, 'team2');
  assert.equal(firstPicker.name, h.members.team2[firstPicker.playerId].name);
  assert.equal(await act(h, 'judgeActivity', { success: false, misses: 0 }), true);
  assert.equal(await act(h, 'retryHive', { misses: 1 }), true);
  const secondPicker = round(h).hiveCategoryPicker;
  assert.equal(secondPicker.teamId, 'team3');
  assert.equal(secondPicker.name, h.members.team3[secondPicker.playerId].name);
  assert.equal(await act(h, 'judgeActivity', { success: false, misses: 0 }), false);
  assert.equal(await act(h, 'judgeActivity', { success: false, misses: 1 }), true);
  assert.equal(await act(h, 'retryHive', { misses: 2 }), true);
  assert.equal(round(h).hiveCategoryPicker.teamId, 'team2');
  assert.notEqual(round(h).hiveCategoryPicker.playerId, firstPicker.playerId);
  assert.equal(await act(h, 'judgeActivity', { success: true, misses: 2 }), true);
  assert.equal(getTeamDrinkTotal(progress(h, 'team1').playerDrinks), 6);
  assert.equal(round(h).pointsAwarded, 10);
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
