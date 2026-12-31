import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FINALE_COUNTDOWN_MS,
  FINALE_DURATION_MS,
  FINALE_PREVIEW_MS,
  MAZE_ROUTE,
  finaleComplete,
  updateFinale,
} from '../app/GameScreen/minotaurFinale.js';
import { createChristmasPlan } from '../app/GameScreen/constants/christmasPlan.js';
import { createMultiplayerHarness } from '../scripts/test-support/multiplayerHarness.mjs';

const initial = () => ({
  phase: 'done',
  teamProgress: Object.fromEntries(
    ['a', 'b'].map((id) => [
      id,
      {
        isDone: true,
        currentLeg: 24,
        challengePoints: 0,
        playerDrinks: {
          [`${id}_p1`]: { name: `${id} one`, drinks: 0 },
          [`${id}_p2`]: { name: `${id} two`, drinks: 0 },
        },
      },
    ])
  ),
});

test('shared start, preview guard, ordered symbols, retry protection and independent settlement', () => {
  let game = updateFinale(initial(), { type: 'start' }, 'a', 1000);
  assert.equal(game.minotaurFinale.startsAt, 1000 + FINALE_COUNTDOWN_MS);
  assert.equal(updateFinale(game, { type: 'move', cell: 1, revision: 0 }, 'a', 5000), game);
  for (const cell of MAZE_ROUTE.slice(1)) {
    const action = { type: 'move', cell, revision: game.minotaurFinale.teams.a.revision };
    game = updateFinale(game, action, 'a', 13000);
    assert.equal(updateFinale(game, action, 'a', 13000), game);
  }
  assert.equal(game.teamProgress.a.challengePoints, 20);
  assert.equal(finaleComplete(game.minotaurFinale), false);
  game = updateFinale(game, { type: 'expire' }, 'b', 42000);
  assert.equal(finaleComplete(game.minotaurFinale), true);
  assert.equal(game.teamProgress.a.challengePoints, 20);
  assert.equal(updateFinale(game, { type: 'expire' }, 'b', 43000), game);
});

test('wrong turns preserve checkpoint, rotate sips across members and cap at two total sips', () => {
  let game = updateFinale(initial(), { type: 'start' }, 'a', 0);
  game = updateFinale(game, { type: 'move', cell: 1, revision: 0 }, 'a', 12000);
  for (let revision = 1; revision <= 4; revision += 1) {
    game = updateFinale(game, { type: 'move', cell: 2, revision }, 'a', 12000);
  }
  assert.equal(game.minotaurFinale.teams.a.step, 1);
  game = updateFinale(game, { type: 'expire' }, 'a', 41000);
  assert.equal(game.teamProgress.a.playerDrinks.a_p1.drinks, 1);
  assert.equal(game.teamProgress.a.playerDrinks.a_p2.drinks, 1);
  assert.deepEqual(game.minotaurFinale.teams.a.sipRecipients, ['a one', 'a two']);
});

test('requires all arrivals, rejects unknown/premature actions, and settles before podium reveal', () => {
  assert.equal(finaleComplete({ teams: {} }), false);
  const waiting = initial();
  waiting.teamProgress.b.isDone = false;
  assert.equal(updateFinale(waiting, { type: 'start' }, 'a', 0), waiting);
  let game = updateFinale(initial(), { type: 'start' }, 'a', 0);
  assert.equal(updateFinale(game, { type: 'reveal' }, 'a', 5000), game);
  assert.equal(updateFinale(game, { type: 'unknown', cell: 1, revision: 0 }, 'a', 15000), game);
  assert.equal(updateFinale(game, { type: 'expire' }, 'a', 40999), game);
  game = updateFinale(game, { type: 'expire' }, 'a', 41000);
  game = updateFinale(game, { type: 'reveal' }, 'a', 41001);
  assert.equal(game.minotaurFinale.revealed, true);
  assert.equal(updateFinale(game, { type: 'reveal' }, 'a', 41002), game);
});

test('settles personal drinks from teamMembers fallback when playerDrinks ledger is missing', () => {
  const legacy = {
    phase: 'done',
    teamProgress: {
      team1: { isDone: true, currentLeg: 24, challengePoints: 0 },
    },
  };
  const teamMembers = {
    team1: { p1: { name: 'Niels', isLeader: true }, p2: { name: 'Sofie', isLeader: false } },
  };
  let game = updateFinale(legacy, { type: 'start' }, 'team1', 0, teamMembers);
  game = updateFinale(game, { type: 'move', cell: 1, revision: 0 }, 'team1', 12000, teamMembers);
  game = updateFinale(game, { type: 'move', cell: 2, revision: 1 }, 'team1', 12500, teamMembers);
  game = updateFinale(game, { type: 'expire' }, 'team1', 41000, teamMembers);
  assert.equal(game.teamProgress.team1.playerDrinks.p1.drinks, 1);
  assert.deepEqual(game.minotaurFinale.teams.team1.sipRecipients, ['Niels']);
});

test('multiplayer transactions enforce host/leader roles, allow dev jump to finale, and reset on rematch', async () => {
  const prevDevPortal = process.env.EXPO_PUBLIC_ENABLE_DEV_PORTAL;
  process.env.EXPO_PUBLIC_ENABLE_DEV_PORTAL = 'true';
  try {
    const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan() });

    // Non-host cannot jump a live room to the finale.
    assert.equal(await h.client('team2').jumpToMinotaurFinale(), false);

    // Host jumps the live room directly to Greece and clears pending gifts.
    assert.equal(await h.client('team1').jumpToMinotaurFinale(), true);
    assert.equal(h.room.gameplay.phase, 'done');
    assert.equal(h.room.gameplay.finaleForced, true);
    assert.equal(h.room.gameplay.minotaurFinale, null);
    assert.equal(h.room.gameplay.party.gifted.length, 9);
    for (const id of ['team1', 'team2', 'team3']) {
      assert.equal(h.room.gameplay.teamProgress[id].isDone, true);
      assert.equal(h.room.gameplay.teamProgress[id].currentLeg, h.routeModel.finalStopIndex);
    }

    // Only host can start the finale.
    assert.equal(await h.client('team2').updateMinotaurFinale({ type: 'start' }), false);
    assert.equal(await h.client('team1').updateMinotaurFinale({ type: 'start' }), true);
    const { startsAt } = h.room.gameplay.minotaurFinale;

    // Move during preview is rejected; advance into playing window.
    h.setTime(startsAt + FINALE_PREVIEW_MS - 1);
    assert.equal(await h.client('team1').updateMinotaurFinale({ type: 'move', cell: 1, revision: 0 }), false);
    h.setTime(startsAt + FINALE_PREVIEW_MS + 100);

    // Non-leader/spectator cannot submit moves.
    assert.equal(await h.client('team1', 'tv-screen').updateMinotaurFinale({ type: 'move', cell: 1, revision: 0 }), false);

    // Team 1 escapes with zero mistakes (+20 pts); Team 2 makes 1 mistake and expires (0 pts, 1 sip).
    for (const cell of MAZE_ROUTE.slice(1)) {
      const revision = h.room.gameplay.minotaurFinale.teams.team1.revision;
      assert.equal(await h.client('team1').updateMinotaurFinale({ type: 'move', cell, revision }), true);
    }
    assert.equal(await h.client('team2').updateMinotaurFinale({ type: 'move', cell: 1, revision: 0 }), true);
    assert.equal(await h.client('team2').updateMinotaurFinale({ type: 'move', cell: 2, revision: 1 }), true);

    // Any connected client (including TV) may expire once deadline arrives; second expire is a safe no-op.
    h.setTime(startsAt + FINALE_DURATION_MS);
    assert.equal(await h.client('team3', 'tv-screen').updateMinotaurFinale({ type: 'expire' }), true);
    assert.equal(await h.client('team2').updateMinotaurFinale({ type: 'expire' }), false);
    assert.equal(h.room.gameplay.teamProgress.team1.challengePoints, 20);
    assert.equal(h.room.gameplay.minotaurFinale.teams.team2.sips, 1);
    assert.deepEqual(h.room.gameplay.minotaurFinale.teams.team2.sipRecipients, ['team2 player 0']);

    // Only host reveals the podium.
    assert.equal(await h.client('team2').updateMinotaurFinale({ type: 'reveal' }), false);
    assert.equal(await h.client('team1').updateMinotaurFinale({ type: 'reveal' }), true);
    assert.equal(h.room.gameplay.minotaurFinale.revealed, true);

    // Dev jump can re-open a fresh finale without resetting the room.
    assert.equal(await h.client('team1').jumpToMinotaurFinale(), true);
    assert.equal(h.room.gameplay.minotaurFinale, null);
    assert.equal(h.room.gameplay.phase, 'done');
  } finally {
    if (prevDevPortal === undefined) delete process.env.EXPO_PUBLIC_ENABLE_DEV_PORTAL;
    else process.env.EXPO_PUBLIC_ENABLE_DEV_PORTAL = prevDevPortal;
  }
});
