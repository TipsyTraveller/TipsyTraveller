export const CHRISTMAS_CHALLENGE_POINTS = 10;
export const PARTY_ACTIVITY_TYPE = 'partyActivity';
export const CHARADES = 'charades';
export const SYNCHRONIZED_SIP = 'synchronizedSip';
export const HIVE_MIND = 'hiveMind';
export const WEATHER_SIPS = 'weatherSips';
export const HIVE_MIND_MAX_SCORED_ATTEMPTS = 3;
export const HIVE_MIND_CHALLENGE_ID = 'christmas-activity-hive-mind';
export const HIVE_MIND_FALLBACK_CHALLENGE_ID = 'christmas-hive-mind-fallback';

export const HIVE_MIND_PROMPT = 'De aangeduide speler van een ander team noemt een categorie. Tel af van 3 en roep tegelijk één woord. Minstens 2 hetzelfde = match! Zonder match neemt heel je team eerst 1 slok en noemt een nieuwe speler een categorie. Binnen 3 pogingen krijg je 10 punten; daarna geen punten meer, maar je gaat door tot het lukt.';

export const PARTY_ACTIVITIES = {
  [CHARADES]: { durationSeconds: 30 },
  [SYNCHRONIZED_SIP]: { durationSeconds: 15, successPoints: CHRISTMAS_CHALLENGE_POINTS },
  [HIVE_MIND]: { successPoints: CHRISTMAS_CHALLENGE_POINTS },
  [WEATHER_SIPS]: {},
};

export const HIVE_MIND_CHALLENGE = {
  id: HIVE_MIND_CHALLENGE_ID,
  type: PARTY_ACTIVITY_TYPE,
  title: 'Hive Mind',
  prompt: HIVE_MIND_PROMPT,
  minPlayers: 1,
  penaltySips: 0,
  ...PARTY_ACTIVITIES[HIVE_MIND],
};

export const HIVE_MIND_FALLBACK_CHALLENGE = {
  id: HIVE_MIND_FALLBACK_CHALLENGE_ID,
  title: 'Feestelijke toost',
  prompt: 'Breng binnen 30 seconden samen een korte kersttoost uit waarin elk ander team en een wintergerecht voorkomen.',
  minPlayers: 1,
  durationSeconds: 30,
  penaltySips: 1,
  targeting: { role: 'captain', selection: 'rotate' },
  drinkRules: { success: 'none', failure: 'wholeTeam' },
};
