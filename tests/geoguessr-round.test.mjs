import assert from 'node:assert/strict';
import test from 'node:test';
import { createMultiplayerHarness } from '../scripts/test-support/multiplayerHarness.mjs';
import { canBet } from '../app/GameScreen/party.js';
import { createChristmasPlan } from '../app/GameScreen/constants/christmasPlan.js';
import {
  calculateBoardDistanceKm,
  evaluateGeoGuessrGuesses,
  GEO_GUESSR_MAX_PENALTY_SIPS,
  getGeoGuessrPenaltySips,
  getGeoGuessrTeamPenaltySips,
} from '../app/GameScreen/constants/monumentPool.js';
import {
  computeGeoResultMapView,
  getBestGeoTeamGuesses,
  getGeoMapViewportSize,
  getGeoPlayerPinDeadline,
  getGeoRoundDeadline,
  RESULT_MAP_MAX_ZOOM,
  RESULT_MAP_MIN_ZOOM,
  RESULT_MAP_SINGLE_POINT_ZOOM,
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

  const closePos = { x: round.targetPosition.x + 0.15, y: round.targetPosition.y };
  const veryFarPos = {
    x: round.targetPosition.x > 0 ? -8 : 8,
    y: round.targetPosition.y > 0 ? -5 : 5,
  };
  const closePin = { ...submit, position: closePos };
  const veryFarPin = { ...submit, position: veryFarPos };
  const photoDeadline = round.photoStartedAt + round.photoDurationSeconds * 1000;
  h.setTime(photoDeadline);
  assert.equal(await h.client('team2').updateChallenge(closePin), true);
  assert.equal(await h.client('team3').updateChallenge(veryFarPin), true);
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
  assert.equal(resolved.challengeRound.guesses.team1.penaltySips, 0);
  assert.equal(resolved.challengeRound.guesses.team2.penaltySips, 1);
  assert.equal(resolved.challengeRound.guesses.team3.penaltySips, GEO_GUESSR_MAX_PENALTY_SIPS);
  assert.ok(resolved.challengeRound.guesses.team2.distanceKm < 100);
  assert.ok(resolved.challengeRound.guesses.team3.distanceKm >= 1000);
  const expectedByTeam = { team1: 0, team2: 1, team3: 5 };
  for (const [teamId, progress] of Object.entries(resolved.teamProgress)) {
    for (const player of Object.values(progress.playerDrinks)) {
      assert.equal(player.drinks, expectedByTeam[teamId]);
    }
  }
  assert.equal(await teammate().updateChallenge(expire), false);
  assert.deepEqual(h.room.gameplay, resolved);
});

test('GeoGuessr losing penalty scales from 1 to 5 sips by distance in km', () => {
  const cases = [
    [5, 1],
    [99, 1],
    [100, 2],
    [199, 2],
    [200, 3],
    [499, 3],
    [500, 4],
    [999, 4],
    [1000, 5],
    [4200, 5],
    [NaN, 5],
  ];
  for (const [distanceKm, expectedSips] of cases) {
    assert.equal(getGeoGuessrPenaltySips(distanceKm), expectedSips, `distance=${distanceKm} km`);
  }

  assert.equal(getGeoGuessrTeamPenaltySips({ guess: { distanceKm: 2500 }, isWinner: true }), 0);
  assert.equal(getGeoGuessrTeamPenaltySips({ guess: { distanceKm: 2500, penaltySips: 2 }, isWinner: false }), 2);
  assert.equal(getGeoGuessrTeamPenaltySips({ guess: { distanceKm: 90 }, isWinner: false }), 1);

  const target = { x: 0, y: 0 };
  const close = { x: 0.15, y: 0 };
  const far = { x: 8, y: 5 };
  assert.ok(calculateBoardDistanceKm(close, target) < 100);
  assert.ok(calculateBoardDistanceKm(far, target) >= 1000);

  const evaluated = evaluateGeoGuessrGuesses({
    guesses: { team1: target, team2: close, team3: far },
    requiredTeamIds: ['team1', 'team2', 'team3'],
    targetPosition: target,
    autoFillMissing: false,
  });
  assert.deepEqual(evaluated.winnerTeamIds, ['team1']);
  assert.equal(evaluated.guesses.team1.penaltySips, 0);
  assert.equal(evaluated.guesses.team2.penaltySips, 1);
  assert.equal(evaluated.guesses.team3.penaltySips, 5);

  // Tied winners both pay 0 sips while a third team pays by distance.
  const tied = evaluateGeoGuessrGuesses({
    guesses: { team1: target, team2: target, team3: far },
    requiredTeamIds: ['team1', 'team2', 'team3'],
    targetPosition: target,
    autoFillMissing: false,
  });
  assert.deepEqual(tied.winnerTeamIds, ['team1', 'team2']);
  assert.equal(tied.guesses.team1.penaltySips, 0);
  assert.equal(tied.guesses.team2.penaltySips, 0);
  assert.equal(tied.guesses.team3.penaltySips, 5);
});

const assertAllPointsVisible = (points, view, layoutWidth, layoutHeight, minEdgeFraction = 0.05) => {
  const viewport = getGeoMapViewportSize({ zoom: view.zoom, layoutWidth, layoutHeight });
  const left = view.centerX - viewport.width / 2;
  const right = view.centerX + viewport.width / 2;
  const top = view.centerY - viewport.height / 2;
  const bottom = view.centerY + viewport.height / 2;
  for (const point of points) {
    assert.ok(
      point.x >= left + viewport.width * minEdgeFraction,
      `point.x=${point.x} too close to left=${left} (width=${viewport.width})`
    );
    assert.ok(
      point.x <= right - viewport.width * minEdgeFraction,
      `point.x=${point.x} too close to right=${right} (width=${viewport.width})`
    );
    assert.ok(
      point.y >= top + viewport.height * minEdgeFraction,
      `point.y=${point.y} too close to top=${top} (height=${viewport.height})`
    );
    assert.ok(
      point.y <= bottom - viewport.height * minEdgeFraction,
      `point.y=${point.y} too close to bottom=${bottom} (height=${viewport.height})`
    );
  }
  return viewport;
};

test('result map zooms tightly onto team points while keeping every point visible', () => {
  // Close cluster around Paris/Brussels/Lyon on a wide phone layout
  const regionalPoints = [
    { x: 0.273, y: 0.562 },
    { x: 0.293, y: 0.52 },
    { x: 0.298, y: 0.625 },
  ];
  const regionalView = computeGeoResultMapView({
    points: regionalPoints,
    layoutWidth: 530,
    layoutHeight: 205,
  });
  assert.ok(regionalView.zoom > 5, `expected tight zoom > 5, got ${regionalView.zoom}`);
  const regionalViewport = assertAllPointsVisible(regionalPoints, regionalView, 530, 205, 0.12);
  assert.ok(regionalViewport.height < 0.2, `expected tight vertical framing, got ${regionalViewport.height}`);

  // Very close cluster caps cleanly at RESULT_MAP_MAX_ZOOM
  const tightPoints = [
    { x: 0.2934, y: 0.5203 },
    { x: 0.294, y: 0.5135 },
  ];
  const tightView = computeGeoResultMapView({
    points: tightPoints,
    layoutWidth: 700,
    layoutHeight: 450,
  });
  assert.equal(tightView.zoom, RESULT_MAP_MAX_ZOOM);
  assertAllPointsVisible(tightPoints, tightView, 700, 450, 0.12);

  // Points near the left edge (Iceland + Scotland) stay strictly inside with margin
  const edgePoints = [
    { x: 0.017, y: 0.22 },
    { x: 0.218, y: 0.415 },
  ];
  const edgeView = computeGeoResultMapView({
    points: edgePoints,
    layoutWidth: 530,
    layoutHeight: 205,
  });
  assert.ok(edgeView.zoom > 3, `expected zoom > 3 for edge points, got ${edgeView.zoom}`);
  assertAllPointsVisible(edgePoints, edgeView, 530, 205, 0.12);

  // Extreme opposite edges still keep all points unclipped inside the viewport
  const fullSpanPoints = [
    { x: 0.01, y: 0.02 },
    { x: 0.99, y: 0.98 },
  ];
  const fullSpanView = computeGeoResultMapView({
    points: fullSpanPoints,
    layoutWidth: 700,
    layoutHeight: 500,
  });
  assert.ok(fullSpanView.zoom >= RESULT_MAP_MIN_ZOOM);
  assertAllPointsVisible(fullSpanPoints, fullSpanView, 700, 500, 0.06);

  // Single valid point and coincident points behave cleanly
  const singleView = computeGeoResultMapView({
    points: [{ x: 0.4, y: 0.6 }, { x: NaN, y: 0.5 }],
    layoutWidth: 600,
    layoutHeight: 300,
  });
  assert.equal(singleView.zoom, RESULT_MAP_SINGLE_POINT_ZOOM);
  assertAllPointsVisible([{ x: 0.4, y: 0.6 }], singleView, 600, 300, 0.12);
});
