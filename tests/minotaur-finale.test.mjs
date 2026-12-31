import test from 'node:test';
import assert from 'node:assert/strict';
import { updateFinale, finaleComplete, MAZE_ROUTE } from '../app/GameScreen/minotaurFinale.js';
const initial = () => ({ phase: 'done', teamProgress: Object.fromEntries(['a', 'b'].map(id => [id, { isDone: true, currentLeg: 24, challengePoints: 0, playerDrinks: { p: { name: id, drinks: 0 } } }])) });
test('shared start, preview guard, ordered symbols, retry protection and independent settlement', () => {
 let game = updateFinale(initial(), { type: 'start' }, 'a', 1000);
 assert.equal(game.minotaurFinale.startsAt, 4000);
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
test('wrong turns preserve checkpoint and charge at most two total sips', () => {
 let game = updateFinale(initial(), { type: 'start' }, 'a', 0);
 game = updateFinale(game, { type: 'move', cell: 1, revision: 0 }, 'a', 12000);
 for (let revision = 1; revision <= 4; revision++) game = updateFinale(game, { type: 'move', cell: 2, revision }, 'a', 12000);
 assert.equal(game.minotaurFinale.teams.a.step, 1);
 game = updateFinale(game, { type: 'expire' }, 'a', 41000);
 assert.equal(game.teamProgress.a.playerDrinks.p.drinks, 2);
});
test('requires all arrivals and settles before podium reveal', () => {
 const waiting = initial();
 waiting.teamProgress.b.isDone = false;
 assert.equal(updateFinale(waiting, { type: 'start' }, 'a', 0), waiting);
 let game = updateFinale(initial(), { type: 'start' }, 'a', 0);
 assert.equal(updateFinale(game, { type: 'reveal' }, 'a', 5000), game);
 assert.equal(updateFinale(game, { type: 'expire' }, 'a', 40999), game);
 game = updateFinale(game, { type: 'expire' }, 'a', 41000);
 game = updateFinale(game, { type: 'reveal' }, 'a', 41001);
 assert.equal(game.minotaurFinale.revealed, true);
});
