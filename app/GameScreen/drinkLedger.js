const toDrinkCount = (value) => Math.max(0, Math.round(Number(value) || 0));
const DRINK_RULES = new Set(['target', 'teamExceptTarget', 'wholeTeam', 'opponents', 'none']);

export const getTeamPlayers = (teamMembers, teamId) => {
  const members = teamMembers?.[teamId];
  if (!members || typeof members !== 'object') return [];

  return Object.entries(members)
    .filter(([, member]) => member?.name)
    .map(([playerId, member]) => ({
      ...member,
      playerId,
    }))
    .sort((left, right) => left.playerId.localeCompare(right.playerId));
};

export const getTeamDrinkTotal = (playerDrinks) => (
  Object.values(playerDrinks || {}).reduce(
    (total, entry) => total + toDrinkCount(
      entry && typeof entry === 'object' ? entry.drinks : entry
    ),
    0
  )
);

export const createPlayerDrinkLedger = (
  teamMembers,
  teamId,
  currentLedger = {},
  legacyTeamDrinks = 0
) => {
  const players = getTeamPlayers(teamMembers, teamId);
  if (!players.length) return currentLedger && typeof currentLedger === 'object' ? currentLedger : {};

  const source = currentLedger && typeof currentLedger === 'object' ? currentLedger : {};
  const consumedLegacyNames = new Set();
  const ledger = players.reduce((next, player) => {
    const stableEntry = source[player.playerId];
    let drinks = stableEntry && typeof stableEntry === 'object'
      ? toDrinkCount(stableEntry.drinks)
      : null;

    if (drinks === null && !consumedLegacyNames.has(player.name)) {
      const legacyEntry = source[player.name];
      if (legacyEntry !== undefined) {
        drinks = toDrinkCount(
          legacyEntry && typeof legacyEntry === 'object' ? legacyEntry.drinks : legacyEntry
        );
        consumedLegacyNames.add(player.name);
      }
    }

    next[player.playerId] = {
      name: player.name,
      drinks: drinks ?? 0,
    };
    return next;
  }, {});

  // Rooms predating personal ledgers only have a team total. Preserve it on
  // migration without inventing duplicate totals for players with the same name.
  if (getTeamDrinkTotal(ledger) === 0 && toDrinkCount(legacyTeamDrinks) > 0) {
    ledger[players[0].playerId].drinks = toDrinkCount(legacyTeamDrinks);
  }

  return ledger;
};

export const normalizeTeamProgressDrinks = (teamProgress, teamMembers) => (
  Object.entries(teamProgress || {}).reduce((next, [teamId, progress]) => {
    if (!teamId.startsWith('team') || !progress || typeof progress !== 'object') {
      next[teamId] = progress;
      return next;
    }

    const { drinks: legacyTeamDrinks, ...progressWithoutLegacyTotal } = progress;
    const playerDrinks = createPlayerDrinkLedger(
      teamMembers,
      teamId,
      progress.playerDrinks,
      legacyTeamDrinks
    );
    next[teamId] = Object.keys(playerDrinks).length
      ? { ...progressWithoutLegacyTotal, playerDrinks }
      : progress;
    return next;
  }, {})
);

export const addDrinksToPlayer = (ledger, playerId, amount) => {
  const entry = ledger?.[playerId];
  if (!entry) return ledger || {};

  return {
    ...ledger,
    [playerId]: {
      ...entry,
      drinks: Math.max(0, toDrinkCount(entry.drinks) + Math.round(Number(amount) || 0)),
    },
  };
};

export const addDrinksToTeam = (ledger, amount) => (
  Object.entries(ledger || {}).reduce((next, [playerId, entry]) => ({
    ...next,
    [playerId]: {
      ...entry,
      drinks: Math.max(0, toDrinkCount(entry?.drinks) + Math.round(Number(amount) || 0)),
    },
  }), {})
);

/** Names to show for a drink rule: players of the team itself, or the labels of the other teams. */
export const getDrinkRecipientNames = ({ playerId, playerName, rule, teamId, teamLabels, teamMembers }) => {
  if (rule === 'target') return playerName ? [playerName] : [];
  if (rule === 'opponents') {
    return Object.entries(teamLabels || {}).filter(([id]) => id !== teamId).map(([, label]) => label);
  }
  if (rule !== 'wholeTeam' && rule !== 'teamExceptTarget') return [];
  return getTeamPlayers(teamMembers, teamId)
    .filter((player) => rule === 'wholeTeam' || player.playerId !== playerId)
    .map((player) => player.name);
};

export const addDrinksByRule = ({
  amount,
  playerId,
  rule = 'none',
  teamId,
  teamMembers,
  teamProgress,
}) => {
  if (!DRINK_RULES.has(rule) || rule === 'none' || !Number(amount)) return teamProgress;

  const recipientTeamIds = rule === 'opponents'
    ? Object.keys(teamProgress || {}).filter((id) => id.startsWith('team') && id !== teamId)
    : [teamId];

  return recipientTeamIds.reduce((nextProgress, recipientTeamId) => {
    const previous = nextProgress?.[recipientTeamId];
    if (!previous) return nextProgress;
    const ledger = createPlayerDrinkLedger(
      teamMembers,
      recipientTeamId,
      previous.playerDrinks,
      previous.drinks
    );
    let playerDrinks = ledger;
    if (rule === 'target') {
      playerDrinks = addDrinksToPlayer(ledger, playerId, amount);
    } else if (rule === 'teamExceptTarget') {
      playerDrinks = Object.keys(ledger).reduce((next, currentPlayerId) => (
        currentPlayerId === playerId ? next : addDrinksToPlayer(next, currentPlayerId, amount)
      ), ledger);
    } else {
      playerDrinks = addDrinksToTeam(ledger, amount);
    }
    const { drinks: _legacyDrinks, ...withoutLegacyTotal } = previous;
    return {
      ...nextProgress,
      [recipientTeamId]: {
        ...withoutLegacyTotal,
        playerDrinks,
      },
    };
  }, teamProgress);
};

/**
 * Ranks individual players across all teams by personal drinks (descending),
 * assigning shared competition ranks on ties (1, 1, 3). Only players with at
 * least one drink appear.
 */
export const getTopDrinkers = ({ gamePieces = [], teamMembers = {}, teamProgress = {}, limit = 3 } = {}) => {
  const pieces = gamePieces.length
    ? gamePieces
    : Object.keys(teamProgress || {})
        .filter((id) => id.startsWith('team'))
        .sort()
        .map((id) => ({ id, label: id, color: '#1BA39C' }));

  const entries = pieces.flatMap((piece) => {
    const progress = teamProgress?.[piece.id] || {};
    const ledger = createPlayerDrinkLedger(
      teamMembers,
      piece.id,
      progress.playerDrinks,
      progress.drinks
    );
    return Object.entries(ledger)
      .map(([playerId, entry]) => ({
        playerId,
        name: entry?.name || playerId,
        drinks: toDrinkCount(entry && typeof entry === 'object' ? entry.drinks : entry),
        teamId: piece.id,
        teamLabel: piece.label || piece.id,
        teamColor: piece.color || '#1BA39C',
      }))
      .filter((entry) => entry.drinks > 0);
  });

  entries.sort((left, right) => (
    right.drinks - left.drinks
    || left.name.localeCompare(right.name)
    || left.playerId.localeCompare(right.playerId)
  ));

  const ranked = [];
  entries.slice(0, Math.max(0, limit)).forEach((entry, index) => {
    const previous = ranked[index - 1];
    const rank = previous && previous.drinks === entry.drinks ? previous.rank : index + 1;
    ranked.push({ ...entry, rank });
  });
  return ranked;
};
