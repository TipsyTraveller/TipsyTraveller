import { CHRISTMAS_DIFFICULTY } from '../../GameScreen/constants/christmasPlan';

// Single switch for the Christmas edition decorations.
export const CHRISTMAS_ENABLED = true;

// Room settings used by the "Kersteditie" quick start on Home.
// Same shape as the Create Game -> HostName navigation params.
export const CHRISTMAS_GAME_SETTINGS = {
  difficulty: CHRISTMAS_DIFFICULTY,
  duration: 'long',
  nrOfPlayers: '9-12',
  persons: {},
  event: 'christmas',
};
