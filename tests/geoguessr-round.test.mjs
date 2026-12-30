import assert from 'node:assert/strict';
import test from 'node:test';
import { createMultiplayerHarness } from '../scripts/test-support/multiplayerHarness.mjs';
import { canBet } from '../app/GameScreen/party.js';
import { createChristmasPlan } from '../app/GameScreen/constants/christmasPlan.js';
import {
  getBestGeoTeamGuesses,
  getGeoPlayerPinDeadline,
  getGeoRoundDeadline,
  updateGeoPlayer,
} from '../app/GameScreen/geoGuessrRound.js';

const fixture = () => ({
  photoStartedAt: 1000,
  photoDurationSeconds: 18,
  pinDurationSeconds: 20,
  targetPosition: { x: 0, y: 0 },
  geoPlayers: {
    a: { teamId: 'team1' },
    b: { teamId: 'team1' },
    c: { teamId: 'team2' },
  },
});

test('players get a full pin window from their own open time or the photo deadline', () => {
  const round = fixture();
  const open = { type: 'openGeoMap' };
  round.geoPlayers.a = updateGeoPlayer(round, 'a', 'team1', open, 3000);
  round.geoPlayers.b = updateGeoPlayer(round, 'b', 'team1', open, 6000);

  assert.equal(getGeoPlayerPinDeadline(round, round.geoPlayers.a), 23000);
  assert.equal(getGeoPlayerPinDeadline(round, round.geoPlayers.b), 26000);
  assert.equal(getGeoPlayerPinDeadline(round, round.geoPlayers.c), 39000);
  assert.equal(getGeoRoundDeadline(round), 39000);
  assert.equal(updateGeoPlayer(round, 'a', 'team1', open, 4000), undefined);
  assert.equal(updateGeoPlayer(round, 'c', 'team2', open, 19000), undefined);
});

test('pins lock once, stay within the personal window, and score by best team pin', () => {
  const round = fixture();
  const aGuess = { type: 'submitPin', position: { x: 1, y: 1 } };
  const bGuess = { type: 'submitPin', position: { x: 0, y: 0 } };

  assert.equal(updateGeoPlayer(round, 'a', 'team1', aGuess, 18999), undefined);
  assert.equal(updateGeoPlayer(round, 'a', 'team2', aGuess, 19000), undefined);
  assert.equal(updateGeoPlayer(round, 'c', 'team2', aGuess, 39000), undefined);

  round.geoPlayers.a = updateGeoPlayer(round, 'a', 'team1', aGuess, 19000);
  round.geoPlayers.b = updateGeoPlayer(round, 'b', 'team1', bGuess, 22000);
  assert.equal(updateGeoPlayer(round, 'a', 'team1', bGuess, 23000), undefined);
  assert.equal(getGeoRoundDeadline(round), 39000);

  round.geoPlayers.c = updateGeoPlayer(round, 'c', 'team2', aGuess, 38999);
  assert.equal(getGeoRoundDeadline(round), 0);
  assert.deepEqual(getBestGeoTeamGuesses(round.geoPlayers), {
    team1: round.geoPlayers.b.guess,
    team2: round.geoPlayers.c.guess,
  });
});

test('multiplayer transactions let teammates play independently and award the result once', async () => {
  const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });
  h.members.team1['team1-p1'].deviceID = 'teammate-phone';
  await h.land('geoGuessr');
  const round = h.room.gameplay.challengeRound;
  const roundId = round.geoRoundId;
  assert.ok(roundId);
  assert.equal(Object.keys(round.geoPlayers).length, 4);
  assert.equal(canBet(h.room.gameplay, 'team2'), false);

  const teammate = () => h.client('team1', 'teammate-phone');
  const open = { type: 'openGeoMap', roundId };
  const submit = { type: 'submitPin', roundId, position: round.targetPosition };
  const expire = { type: 'timeoutPinning', roundId };
  h.setTime(round.photoStartedAt);
  assert.equal(await teammate().updateChallenge({ ...open, roundId: 'old-round' }), false);
  assert.equal(await teammate().updateChallenge(open), true);
  assert.equal(h.room.gameplay.challengeRound.geoPlayers['team1-p1'].pinStartedAt, round.photoStartedAt);
  assert.equal(h.room.gameplay.challengeRound.geoPlayers['team1-p0'].pinStartedAt, undefined);

  h.advance(5000);
  assert.equal(await h.client('team1').updateChallenge(open), true);
  const leadersStart = round.photoStartedAt + 5000;
  assert.equal(h.room.gameplay.challengeRound.geoPlayers['team1-p0'].pinStartedAt, leadersStart);
  assert.equal(await teammate().updateChallenge(submit), true);
  assert.equal(await teammate().updateChallenge(submit), false);
  assert.equal(await h.client('team2').updateChallenge(expire), false);
  assert.equal(await h.client('team1').completeChallenge(), false);

  const farPin = { ...submit, position: { x: round.targetPosition.x + 1, y: round.targetPosition.y } };
  const photoDeadline = round.photoStartedAt + round.photoDurationSeconds * 1000;
  h.setTime(photoDeadline);
  assert.equal(await h.client('team2').updateChallenge(farPin), true);
  assert.equal(await h.client('team3').updateChallenge(farPin), true);
  assert.equal(h.room.gameplay.challengeRound.stage, 'photo');

  const leaderDeadline = leadersStart + round.pinDurationSeconds * 1000;
  h.setTime(leaderDeadline - 1);
  assert.equal(await h.client('team2').updateChallenge(expire), false);
  h.advance(1);
  assert.equal(await h.client('team1').updateChallenge(submit), false);
  assert.equal(await h.client('team2').updateChallenge(expire), true);
  const resolved = structuredClone(h.room.gameplay);
  assert.equal(resolved.challengeRound.stage, 'result');
  assert.deepEqual(resolved.challengeRound.winnerTeamIds, ['team1']);
  assert.equal(resolved.teamProgress.team1.challengePoints, 15);
  for (const [teamId, progress] of Object.entries(resolved.teamProgress)) {
    const expectedSips = teamId === 'team1' ? 0 : round.resolvedPenaltySips;
    for (const player of Object.values(progress.playerDrinks)) assert.equal(player.drinks, expectedSips);
  }
  assert.equal(await teammate().updateChallenge(expire), false);
  assert.deepEqual(h.room.gameplay, resolved);
});
