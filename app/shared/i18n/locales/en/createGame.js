export default {
  select: {
    difficulty: 'SELECT DIFFICULTY',
    duration: 'SELECT DURATION',
    nrOfPlayers: 'SELECT PLAYERS',
  },
  difficulty: {
    easy: 'EASY',
    medium: 'MEDIUM',
    hard: 'LETHAL',
  },
  duration: {
    short: 'SHORT',
    medium: 'MEDIUM',
    long: 'LONG',
  },
  saving: 'SAVING',
  fixedBetaTitle: 'Fixed beta scenario',
  fixedBetaMessage: 'Create a new beta lobby to use another route or player setup.',
  cannotEditTitle: 'Game can no longer be edited',
  updateFailedTitle: 'Could not update settings',
  rejection: {
    roomClosed: 'The room may have closed or moved on from the lobby.',
    betaLocked: 'Beta rooms keep their saved route and nine-player setup. Create a new beta lobby to use another scenario.',
    tooManyPlayers: '{playerCount} players are already in this game. Choose a range that fits everyone.',
    team3HasMembers: 'Choose 9-12 players while Team 3 still has members.',
  },
};
