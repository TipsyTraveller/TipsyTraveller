import { awardChallengePoints } from './gameplayState';
import { addDrinksToPlayer } from './drinkLedger';

// A connected maze with a single golden route and short dead ends.
export const MAZE_ROUTE = [0, 1, 6, 11, 12, 7, 8, 13, 18, 17, 22, 23, 24];
export const MAZE_BRANCHES = [[1, 2, 3, 4], [6, 5, 10, 15, 20, 21], [11, 16], [8, 9, 14, 19], [17, 16]];
export const MAZE_SYMBOLS = { 11: '🦉', 8: '⚡', 22: '🏺' };
export const MAZE_EDGES = [...MAZE_ROUTE.slice(1).map((cell, index) => [MAZE_ROUTE[index], cell]), ...MAZE_BRANCHES.flatMap((branch) => branch.slice(1).map((cell, index) => [branch[index], cell]))];
export const mazeConnected = (a, b) => MAZE_EDGES.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
export const finaleComplete = (finale) => Boolean(finale?.teams && Object.values(finale.teams).every((team) => team.finished));
export function updateFinale(current, action, teamId, timestamp) {
  if (!current || current.phase !== 'done') return current;
  let finale = current.minotaurFinale;
  if (action.type === 'start') {
    if (finale || !Object.values(current.teamProgress || {}).length || !Object.values(current.teamProgress).every((team) => team.isDone)) return current;
    return { ...current, minotaurFinale: { startsAt: timestamp + 3000, teams: Object.fromEntries(Object.keys(current.teamProgress).map((id) => [id, { step: 0, mistakes: 0, revision: 0, finished: false }])) } };
  }
  if (action.type === 'reveal' && finaleComplete(finale) && !finale.revealed) return { ...current, minotaurFinale: { ...finale, revealed: true } };
  if (!finale || finaleComplete(finale)) return current;
  const deadline = finale.startsAt + 38000;
  const teams = { ...finale.teams };
  if (action.type === 'expire') {
    if (timestamp < deadline) return current;
    for (const id of Object.keys(teams)) teams[id] = { ...teams[id], finished: true };
  } else {
    const team = teams[teamId];
    if (!team || team.finished || timestamp < finale.startsAt + 8000 || timestamp >= deadline || action.revision !== team.revision) return current;
    const position = MAZE_ROUTE[team.step];
    if (!mazeConnected(position, action.cell)) return current;
    const correct = action.cell === MAZE_ROUTE[team.step + 1];
    const step = correct ? team.step + 1 : team.step;
    teams[teamId] = { ...team, step, mistakes: team.mistakes + (correct ? 0 : 1), revision: team.revision + 1, finished: step === MAZE_ROUTE.length - 1 };
  }
  let teamProgress = current.teamProgress;
  for (const [id, team] of Object.entries(teams)) {
    if (!team.finished || team.settled) continue;
    const points = Object.keys(MAZE_SYMBOLS).filter((cell) => MAZE_ROUTE.indexOf(Number(cell)) <= team.step).length * 5 + (team.step === MAZE_ROUTE.length - 1 ? 5 : 0);
    teamProgress = awardChallengePoints(teamProgress, id, points);
    const progress = teamProgress[id];
    let ledger = progress.playerDrinks || {};
    const players = Object.keys(ledger).sort();
    const sips = Math.min(2, team.mistakes);
    for (let sip = 0; sip < sips && players.length; sip += 1) ledger = addDrinksToPlayer(ledger, players[sip % players.length], 1);
    teamProgress = { ...teamProgress, [id]: { ...progress, playerDrinks: ledger } };
    teams[id] = { ...team, points, sips, settled: true };
  }
  return { ...current, teamProgress, minotaurFinale: { ...finale, teams } };
}
