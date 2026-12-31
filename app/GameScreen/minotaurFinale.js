import { awardChallengePoints } from './gameplayState';
import { addDrinksToPlayer, createPlayerDrinkLedger } from './drinkLedger';

export const FINALE_COUNTDOWN_MS = 3000;
export const FINALE_PREVIEW_MS = 8000;
export const FINALE_PLAY_MS = 30000;
export const FINALE_DURATION_MS = FINALE_PREVIEW_MS + FINALE_PLAY_MS;

// A connected maze with a single golden route and tempting dead ends/shortcuts.
export const MAZE_ROUTE = [0, 1, 6, 11, 12, 7, 8, 13, 18, 17, 22, 23, 24];
export const MAZE_BRANCHES = [[1, 2, 3, 4], [6, 5, 10, 15, 20, 21], [11, 16], [8, 9, 14, 19], [17, 16]];
export const MAZE_SYMBOLS = { 11: '🦉', 8: '⚡', 22: '🏺' };
export const MAZE_EDGES = [
  ...MAZE_ROUTE.slice(1).map((cell, index) => [MAZE_ROUTE[index], cell]),
  ...MAZE_BRANCHES.flatMap((branch) => branch.slice(1).map((cell, index) => [branch[index], cell])),
];
export const mazeConnected = (a, b) => MAZE_EDGES.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
export const finaleComplete = (finale) => Boolean(
  finale?.teams
  && Object.keys(finale.teams).length > 0
  && Object.values(finale.teams).every((team) => team.finished)
);

export function updateFinale(current, action, teamId, timestamp, teamMembers = null) {
  if (!current || current.phase !== 'done' || !action?.type) return current;
  const finale = current.minotaurFinale;
  if (action.type === 'start') {
    const progressEntries = Object.values(current.teamProgress || {});
    if (finale || !progressEntries.length || !progressEntries.every((team) => team?.isDone)) return current;
    return {
      ...current,
      minotaurFinale: {
        startsAt: timestamp + FINALE_COUNTDOWN_MS,
        teams: Object.fromEntries(
          Object.keys(current.teamProgress).map((id) => [id, { step: 0, mistakes: 0, revision: 0, finished: false }])
        ),
      },
    };
  }
  if (action.type === 'reveal') {
    if (!finaleComplete(finale) || finale.revealed) return current;
    return { ...current, minotaurFinale: { ...finale, revealed: true } };
  }
  if (!finale || finaleComplete(finale)) return current;
  const deadline = finale.startsAt + FINALE_DURATION_MS;
  const teams = { ...finale.teams };
  if (action.type === 'expire') {
    if (timestamp < deadline) return current;
    for (const id of Object.keys(teams)) teams[id] = { ...teams[id], finished: true };
  } else if (action.type === 'move') {
    const team = teams[teamId];
    if (
      !team
      || team.finished
      || timestamp < finale.startsAt + FINALE_PREVIEW_MS
      || timestamp >= deadline
      || action.revision !== team.revision
    ) {
      return current;
    }
    const position = MAZE_ROUTE[team.step];
    if (!mazeConnected(position, action.cell)) return current;
    const correct = action.cell === MAZE_ROUTE[team.step + 1];
    const step = correct ? team.step + 1 : team.step;
    teams[teamId] = {
      ...team,
      step,
      mistakes: team.mistakes + (correct ? 0 : 1),
      revision: team.revision + 1,
      finished: step === MAZE_ROUTE.length - 1,
    };
  } else {
    return current;
  }
  let teamProgress = current.teamProgress;
  for (const [id, team] of Object.entries(teams)) {
    if (!team.finished || team.settled) continue;
    const points = Object.keys(MAZE_SYMBOLS)
      .filter((cell) => MAZE_ROUTE.indexOf(Number(cell)) <= team.step).length * 5
      + (team.step === MAZE_ROUTE.length - 1 ? 5 : 0);
    teamProgress = awardChallengePoints(teamProgress, id, points);
    const progress = teamProgress[id];
    if (!progress) {
      teams[id] = { ...team, points, sips: 0, settled: true };
      continue;
    }
    let ledger = teamMembers
      ? createPlayerDrinkLedger(teamMembers, id, progress.playerDrinks, progress.drinks)
      : (progress.playerDrinks || {});
    const players = Object.keys(ledger).sort();
    const sips = Math.min(2, team.mistakes);
    const sipRecipients = [];
    for (let sip = 0; sip < sips && players.length; sip += 1) {
      const recipientId = players[sip % players.length];
      ledger = addDrinksToPlayer(ledger, recipientId, 1);
      const name = ledger[recipientId]?.name || recipientId;
      if (name && !sipRecipients.includes(name)) sipRecipients.push(name);
    }
    teamProgress = { ...teamProgress, [id]: { ...progress, playerDrinks: ledger } };
    teams[id] = {
      ...team,
      points,
      sips,
      ...(sipRecipients.length ? { sipRecipients } : {}),
      settled: true,
    };
  }
  return { ...current, teamProgress, minotaurFinale: { ...finale, teams } };
}
