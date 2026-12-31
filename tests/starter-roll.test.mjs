import test from 'node:test';
import assert from 'node:assert/strict';
import { createChristmasPlan, createChristmasRoomSnapshot } from '../app/GameScreen/constants/christmasPlan.js';
import { createInitialGameplay } from '../app/GameScreen/gameplayState.js';
import { closeGift, stepParty } from '../app/GameScreen/party.js';
import {
  advanceStarterRoll,
  applyStarterRoll,
  rollRandomStarterDie,
  STARTER_HOST_OVERRIDE_DELAY_MS,
  STARTER_ROLL_PHASE,
  STARTER_TIE_PAUSE_MS,
  STARTER_WINNER_AUTO_ADVANCE_MS,
} from '../app/GameScreen/starterRoll.js';
import { createMultiplayerHarness } from '../scripts/test-support/multiplayerHarness.mjs';

const teamIds = ['team1', 'team2', 'team3'];
const members = Object.fromEntries(teamIds.map((id) => [id, {
  [`${id}-p0`]: { name: `${id} leader`, deviceID: `${id}-phone`, isLeader: true },
  [`${id}-p1`]: { name: `${id} member`, deviceID: '' },
}]));

test('Christmas rooms start in starterRoll phase while regular rooms start in waiting', () => {
  const christmasRoom = { ...createChristmasRoomSnapshot(createChristmasPlan()), nrOfPlayers: '9-12' };
  const christmasGame = createInitialGameplay(christmasRoom, 1000, members);
  assert.equal(christmasGame.phase, STARTER_ROLL_PHASE);
  assert.deepEqual(christmasGame.starterRoll.contenders, teamIds);
  assert.equal(christmasGame.starterRoll.round, 1);

  const regularGame = createInitialGameplay({ nrOfPlayers: '9-12' }, 1000, members);
  assert.equal(regularGame.phase, 'waiting');
  assert.equal(regularGame.starterRoll, undefined);
});

test('rollRandomStarterDie always produces integers in 1..6', () => {
  const seen = new Set();
  for (let i = 0; i < 300; i += 1) {
    const roll = rollRandomStarterDie();
    assert.equal(Number.isInteger(roll), true);
    assert.ok(roll >= 1 && roll <= 6);
    seen.add(roll);
  }
  assert.equal(seen.size, 6);
});

test('highest 1-6 roll wins and starts gameplay with party gift order anchored on the winner', () => {
  const room = { ...createChristmasRoomSnapshot(createChristmasPlan()), nrOfPlayers: '9-12' };
  let game = createInitialGameplay(room, 1000, members);
  assert.equal(stepParty(game, members), undefined, 'party stays idle during starterRoll');

  // Non-leader, out-of-range dice, and rolling for another team are rejected.
  assert.equal(applyStarterRoll({ gameplay: game, teamId: 'team1', value: 0, now: 1100, localTeamId: 'team1', isTeamLeader: true }), undefined);
  assert.equal(applyStarterRoll({ gameplay: game, teamId: 'team1', value: 7, now: 1100, localTeamId: 'team1', isTeamLeader: true }), undefined);
  assert.equal(applyStarterRoll({ gameplay: game, teamId: 'team1', value: 4, now: 1100, localTeamId: 'team1', isTeamLeader: false }), undefined);
  assert.equal(applyStarterRoll({ gameplay: game, teamId: 'team2', value: 4, now: 1100, localTeamId: 'team1', isTeamLeader: true }), undefined);

  game = applyStarterRoll({ gameplay: game, teamId: 'team1', value: 3, now: 1100, localTeamId: 'team1', isTeamLeader: true });
  assert.equal(game.starterRoll.rolls.team1, 3);
  // Duplicate roll rejected.
  assert.equal(applyStarterRoll({ gameplay: game, teamId: 'team1', value: 6, now: 1200, localTeamId: 'team1', isTeamLeader: true }), undefined);

  game = applyStarterRoll({ gameplay: game, teamId: 'team2', value: 6, now: 1300, localTeamId: 'team2', isTeamLeader: true });
  game = applyStarterRoll({ gameplay: game, teamId: 'team3', value: 2, now: 1400, localTeamId: 'team3', isTeamLeader: true });
  assert.equal(game.starterRoll.winnerTeamId, 'team2');
  assert.equal(game.starterRoll.tieContenders, null);

  // Premature auto-advance waits for the celebration window; force advances immediately.
  assert.equal(advanceStarterRoll({ gameplay: game, now: 1400 + STARTER_WINNER_AUTO_ADVANCE_MS - 1 }), undefined);
  const started = advanceStarterRoll({ gameplay: game, now: 1400 + STARTER_WINNER_AUTO_ADVANCE_MS });
  assert.equal(started.phase, 'waiting');
  assert.equal(started.activeTeamId, 'team2');
  assert.equal(started.starterRoll, null);

  // Party initializes turn 1 on team2, so gift 1 opens after team2 -> team3 -> team1 -> back to team2.
  let partyGame = stepParty(started, members);
  assert.equal(partyGame.party.turn.teamId, 'team2');
  partyGame = stepParty({ ...partyGame, turnNumber: 2, activeTeamId: 'team3' }, members);
  assert.equal(Boolean(partyGame.party.gift), false);
  partyGame = stepParty({ ...partyGame, turnNumber: 3, activeTeamId: 'team1' }, members);
  assert.equal(Boolean(partyGame.party.gift), false);
  partyGame = stepParty({ ...partyGame, turnNumber: 4, activeTeamId: 'team2' }, members);
  assert.equal(partyGame.party.gift.number, 1);
  assert.equal(closeGift(partyGame, 1).party.gift, null);
});

test('ties trigger Monopoly-style tie-breaker rounds with only the tied highest teams', () => {
  const room = { ...createChristmasRoomSnapshot(createChristmasPlan()), nrOfPlayers: '9-12' };
  let game = createInitialGameplay(room, 1000, members);

  // Round 1: team1=5, team2=5, team3=2 -> team1 & team2 tie; team3 eliminated.
  game = applyStarterRoll({ gameplay: game, teamId: 'team1', value: 5, now: 1100, localMode: true });
  game = applyStarterRoll({ gameplay: game, teamId: 'team2', value: 5, now: 1200, localMode: true });
  game = applyStarterRoll({ gameplay: game, teamId: 'team3', value: 2, now: 1300, localMode: true });
  assert.equal(game.starterRoll.winnerTeamId, null);
  assert.deepEqual(game.starterRoll.tieContenders, ['team1', 'team2']);
  assert.equal(advanceStarterRoll({ gameplay: game, now: 1300 + STARTER_TIE_PAUSE_MS - 1 }), undefined);

  game = advanceStarterRoll({ gameplay: game, now: 1300 + STARTER_TIE_PAUSE_MS });
  assert.equal(game.starterRoll.round, 2);
  assert.deepEqual(game.starterRoll.contenders, ['team1', 'team2']);
  assert.deepEqual(game.starterRoll.rolls, {});

  // Eliminated team3 cannot roll in round 2.
  assert.equal(applyStarterRoll({ gameplay: game, teamId: 'team3', value: 6, now: 4000, localMode: true }), undefined);

  // Round 2: another tie (4 vs 4) -> round 3!
  game = applyStarterRoll({ gameplay: game, teamId: 'team1', value: 4, now: 4100, localMode: true });
  game = applyStarterRoll({ gameplay: game, teamId: 'team2', value: 4, now: 4200, localMode: true });
  assert.deepEqual(game.starterRoll.tieContenders, ['team1', 'team2']);
  game = advanceStarterRoll({ gameplay: game, now: 4300, force: true });
  assert.equal(game.starterRoll.round, 3);

  // Round 3: team1=1, team2=6 -> team2 wins!
  game = applyStarterRoll({ gameplay: game, teamId: 'team1', value: 1, now: 4400, localMode: true });
  game = applyStarterRoll({ gameplay: game, teamId: 'team2', value: 6, now: 4500, localMode: true });
  assert.equal(game.starterRoll.winnerTeamId, 'team2');
  const finished = advanceStarterRoll({ gameplay: game, now: 4600, force: true });
  assert.equal(finished.phase, 'waiting');
  assert.equal(finished.activeTeamId, 'team2');
});

test('host override after 15s and bot auto-rolls work cleanly inside multiplayer transactions', async () => {
  const h = createMultiplayerHarness({ christmasPlan: createChristmasPlan(), withStarterRoll: true });
  assert.equal(h.room.gameplay.phase, STARTER_ROLL_PHASE);
  // Make team3 a bot-only team.
  h.members.team3['team3-p0'].deviceID = 'bot-3';

  // Normal board roll is blocked during starterRoll.
  assert.equal(await h.client('team1').submitRoll(1), false);

  // Team 1 rolls 4 -> bot-only team3 auto-rolls deterministically in the same transaction!
  assert.equal(await h.client('team1').submitStarterRoll({ value: 4 }), true);
  assert.equal(h.room.gameplay.starterRoll.rolls.team1, 4);
  assert.ok(h.room.gameplay.starterRoll.rolls.team3 >= 1 && h.room.gameplay.starterRoll.rolls.team3 <= 6);

  // Host (team1-phone) cannot override team2 before the 15s wait expires.
  h.advance(STARTER_HOST_OVERRIDE_DELAY_MS - 100);
  assert.equal(await h.client('team1').submitStarterRoll({ teamId: 'team2', value: 6 }), false);

  // After 15s wait, host can roll on behalf of silent team2; team2 rolls 6 and wins (or ties 6 with bot).
  h.advance(200);
  assert.equal(await h.client('team1').submitStarterRoll({ teamId: 'team2', value: 6 }), true);
  if (h.room.gameplay.starterRoll.tieContenders) {
    assert.equal(await h.client('team1').advanceStarterRoll({ force: true }), true);
    assert.equal(await h.client('team2').submitStarterRoll({ value: 6 }), true);
    if (h.room.gameplay.starterRoll.tieContenders) {
      assert.equal(await h.client('team1').advanceStarterRoll({ force: true }), true);
      assert.equal(await h.client('team2').submitStarterRoll({ value: 6 }), true);
    }
  }
  assert.ok(h.room.gameplay.starterRoll.winnerTeamId);
  const winner = h.room.gameplay.starterRoll.winnerTeamId;
  assert.equal(await h.client('team1').advanceStarterRoll({ force: true }), true);
  assert.equal(h.room.gameplay.phase, 'waiting');
  assert.equal(h.room.gameplay.activeTeamId, winner);
  assert.equal(await h.client(winner).submitRoll(1), true);
});
