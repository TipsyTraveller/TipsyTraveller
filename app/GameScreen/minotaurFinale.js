import { awardChallengePoints } from './gameplayState';
import { addDrinksToPlayer, createPlayerDrinkLedger } from './drinkLedger';

export const FINALE_COUNTDOWN_MS = 3000;
export const FINALE_PREVIEW_MS = 8000;
export const FINALE_PLAY_MS = 30000;
export const FINALE_DURATION_MS = FINALE_PREVIEW_MS + FINALE_PLAY_MS;
export const MAZE_SIZE = 7;

const SYMBOL_ICONS = ['🦉', '⚡', '🏺'];

const buildMaze = ({ id, name, route, symbolCells, branches }) => {
  const symbols = Object.fromEntries(symbolCells.map((cell, index) => [cell, SYMBOL_ICONS[index]]));
  const edges = [
    ...route.slice(1).map((cell, index) => [route[index], cell]),
    ...branches.flatMap((branch) => branch.slice(1).map((cell, index) => [branch[index], cell])),
  ];
  return { id, name, size: MAZE_SIZE, route, symbolCells, symbols, branches, edges };
};

// Four curated high-junction 7x7 labyrinths (22 steps, 18+ forks & deceptive loops each).
// Symbols mark checkpoints: a wrong turn pushes the team back to its latest checkpoint.
export const MAZES = [
  buildMaze({
    id: 'knossos',
    name: 'Knossos',
    route: [0, 1, 2, 9, 16, 15, 22, 29, 36, 37, 30, 31, 24, 17, 18, 19, 26, 33, 40, 39, 46, 47, 48],
    symbolCells: [22, 18, 40],
    branches: [
      [0, 7, 14, 21, 28, 35, 42, 43, 36],
      [1, 8, 9],
      [2, 3, 4, 5, 6, 13, 20, 19],
      [3, 10, 11, 18],
      [5, 12],
      [15, 14],
      [16, 17],
      [22, 23, 24],
      [29, 30],
      [31, 32, 33],
      [24, 25, 26],
      [37, 38, 39],
      [37, 44, 45, 46],
      [26, 27, 34, 41, 40],
      [40, 47],
      [41, 48],
    ],
  }),
  buildMaze({
    id: 'daedalus',
    name: 'Daedalus',
    route: [0, 7, 14, 15, 8, 9, 10, 17, 18, 11, 12, 19, 26, 25, 24, 31, 38, 37, 44, 45, 46, 47, 48],
    symbolCells: [10, 25, 45],
    branches: [
      [0, 1, 2, 3, 4, 5, 6, 13, 20, 19],
      [1, 8],
      [3, 10],
      [5, 12],
      [14, 21, 28, 35, 42, 43, 44],
      [15, 22, 29, 36, 37],
      [9, 16, 17],
      [16, 23, 24],
      [18, 25],
      [22, 23, 30, 31],
      [26, 27, 34, 41, 40, 33, 26],
      [25, 32, 39, 38],
      [39, 46],
      [40, 47],
      [35, 36],
    ],
  }),
  buildMaze({
    id: 'kreta',
    name: 'Kreta',
    route: [0, 1, 8, 15, 22, 29, 30, 23, 16, 9, 10, 11, 18, 25, 26, 33, 32, 31, 38, 39, 40, 47, 48],
    symbolCells: [30, 18, 39],
    branches: [
      [0, 7, 14, 21, 28, 35, 42, 43, 44, 45, 46, 47],
      [7, 8],
      [21, 22],
      [28, 29, 36, 37, 30],
      [1, 2, 3, 4, 5, 6, 13, 20, 19, 18],
      [2, 9],
      [4, 11, 12, 19],
      [15, 16],
      [10, 17, 18],
      [17, 24, 25],
      [23, 24, 31],
      [30, 31],
      [37, 38],
      [45, 38],
      [26, 27, 34, 41, 40],
      [41, 48],
    ],
  }),
  buildMaze({
    id: 'athene',
    name: 'Athene',
    route: [0, 1, 2, 3, 4, 11, 18, 17, 16, 15, 22, 29, 36, 37, 38, 31, 32, 33, 40, 39, 46, 47, 48],
    symbolCells: [18, 36, 33],
    branches: [
      [0, 7, 14, 21, 28, 35, 42, 43, 44, 45, 46],
      [1, 8, 9, 10, 11],
      [2, 9],
      [8, 15],
      [4, 5, 6, 13, 20, 19, 18],
      [5, 12, 19],
      [17, 24, 25, 26, 33],
      [16, 23, 22],
      [23, 30, 31],
      [25, 32],
      [26, 27, 34, 41, 40],
      [28, 29],
      [35, 36],
      [43, 36],
      [44, 37],
      [38, 39],
      [40, 47],
      [41, 48],
    ],
  }),
];

export const getMaze = (mazeIndex = 0) => {
  const index = Number.isInteger(mazeIndex)
    ? ((mazeIndex % MAZES.length) + MAZES.length) % MAZES.length
    : 0;
  return MAZES[index];
};

// Default exports for Maze 0 (kept for callers & tests that inspect the base maze).
export const MAZE_ROUTE = MAZES[0].route;
export const MAZE_BRANCHES = MAZES[0].branches;
export const MAZE_SYMBOLS = MAZES[0].symbols;
export const MAZE_EDGES = MAZES[0].edges;

export const mazeConnected = (a, b, mazeIndex = 0) => {
  const maze = typeof mazeIndex === 'object' && mazeIndex?.edges ? mazeIndex : getMaze(mazeIndex);
  if (a < 0 || b < 0 || a >= maze.size * maze.size || b >= maze.size * maze.size) return false;
  return maze.edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
};

export const mazeCellDistance = (a, b, size = MAZE_SIZE) => {
  const ar = Math.floor(a / size);
  const ac = a % size;
  const br = Math.floor(b / size);
  const bc = b % size;
  return Math.abs(ar - br) + Math.abs(ac - bc);
};

export const getCheckpointStep = (maze, step) => {
  let checkpoint = 0;
  for (const cell of maze.symbolCells) {
    const idx = maze.route.indexOf(cell);
    if (idx > checkpoint && idx <= step) checkpoint = idx;
  }
  return checkpoint;
};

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
    const mazeIndex = Number.isInteger(action.mazeIndex)
      ? ((action.mazeIndex % MAZES.length) + MAZES.length) % MAZES.length
      : Math.floor(Math.abs(timestamp) / 1000) % MAZES.length;
    return {
      ...current,
      minotaurFinale: {
        mazeIndex,
        startsAt: timestamp + FINALE_COUNTDOWN_MS,
        teams: Object.fromEntries(
          Object.keys(current.teamProgress).map((id) => [
            id,
            { step: 0, checkpoint: 0, mistakes: 0, revision: 0, finished: false },
          ])
        ),
      },
    };
  }
  if (action.type === 'reveal') {
    if (!finaleComplete(finale) || finale.revealed) return current;
    return { ...current, minotaurFinale: { ...finale, revealed: true } };
  }
  if (!finale || finaleComplete(finale)) return current;
  const maze = getMaze(finale.mazeIndex);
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
    const position = maze.route[team.step];
    if (!mazeConnected(position, action.cell, maze)) return current;
    const correct = action.cell === maze.route[team.step + 1];
    const previousCheckpoint = Math.max(
      Number(team.checkpoint) || 0,
      getCheckpointStep(maze, team.step)
    );
    const step = correct ? team.step + 1 : previousCheckpoint;
    const checkpoint = Math.max(previousCheckpoint, getCheckpointStep(maze, step));
    teams[teamId] = {
      ...team,
      step,
      checkpoint,
      mistakes: team.mistakes + (correct ? 0 : 1),
      revision: team.revision + 1,
      finished: step === maze.route.length - 1,
    };
  } else {
    return current;
  }
  let teamProgress = current.teamProgress;
  for (const [id, team] of Object.entries(teams)) {
    if (!team.finished || team.settled) continue;
    const bestStep = Math.max(team.step, Number(team.checkpoint) || 0);
    const points = maze.symbolCells
      .filter((cell) => maze.route.indexOf(cell) <= bestStep).length * 5
      + (team.step === maze.route.length - 1 ? 5 : 0);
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
