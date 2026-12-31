import { DEFAULT_COUNTRY_STOPS } from './countryStops';
import { svgPoint } from './mapCoordinates';

export const CHRISTMAS_EVENT_ID = 'christmas';

export const CHRISTMAS_WORDS = [
  'dubbeldekker',
  'chocolademousse',
  'sneeuwketting',
  'maskerbal',
  'bergpas',
  'grenscontrole',
  'kerstkrans',
  'ijshotel',
  'poolcirkel',
  'hondenslee',
  'schoorsteenveger',
  'spookkasteel',
  'winterbanden',
  'sneeuwkanon',
  'vuurwerkverbod',
  'kerstpakket',
  'nieuwjaarsduik',
  'oliebol',
  'gourmetstel',
  'schaatsbaan',
  'rendier',
  'kerststal',
  'warme chocomelk',
  'ijspegel',
  'sterretjes',
  'skilift',
  'winterjas',
];

export const withChristmasWordPool = (challenge) => (
  challenge.type === 'countryWordGuess'
    ? { ...challenge, words: CHRISTMAS_WORDS, wordListVersion: 6 }
    : challenge
);

export const isChristmasGame = (gameData) => (
  gameData?.event === CHRISTMAS_EVENT_ID
  || gameData?.eventScenario?.eventId === CHRISTMAS_EVENT_ID
  || gameData?.betaScenario?.eventId === CHRISTMAS_EVENT_ID
);

// Positions in assets/map.svg. The route runs through western Europe, around
// Scandinavia and down the east. 25 stops leave about twelve rounds for gifts.
const CHRISTMAS_STOPS = [
  ['iceland', 460, 238],
  ['ireland', 492, 291],
  ['united-kingdom', 510, 292.5],
  ['france', 516, 310],
  ['andorra', 522.6, 330.6],
  ['monaco', 538.9, 324.6],
  ['italy', 552, 329],
  ['slovenia', 557.8, 318.5],
  ['liechtenstein', 545.4, 315.6],
  ['luxembourg', 533.7, 303.9],
  ['netherlands', 530.2, 293],
  ['germany', 541.7, 289.8],
  ['denmark', 545, 277.6],
  ['norway', 547.5, 259.5],
  ['sweden', 561.5, 256],
  ['finland', 586, 252],
  ['estonia', 592.5, 266.5],
  ['latvia', 584.5, 275],
  ['belarus', 594, 288],
  ['ukraine', 608, 303],
  ['moldova', 597.8, 314.6],
  ['romania', 588.5, 321.1],
  ['bulgaria', 586, 332.2],
  ['albania', 573.5, 339],
  ['greece', 579, 350],
];

export const CHRISTMAS_CITY_COORDINATES = {
  sweden: { city: 'Falun', longitude: 15.63, latitude: 60.60 },
  finland: { city: 'Tampere', landmark: 'tampere', longitude: 23.76, latitude: 61.50 },
  estonia: { city: 'Rakvere', landmark: 'rakvere', longitude: 26.36, latitude: 59.35 },
};

const card = (id, title, prompt, role) => ({
  id: `christmas-${id}`,
  title,
  prompt,
  penaltySips: 1,
  minPlayers: 1,
  targeting: { role, selection: 'rotate' },
  drinkRules: { success: 'none', failure: 'target' },
});

// Added to the normal challenge pool of a few stops.
export const CHRISTMAS_CARDS = [
  card('hum', 'Neurie de kersthit', '{targetPlayerName} neuriet een kersthit. Het team heeft 30 seconden om de titel te raden.', 'zanger'),
  card('word', 'Kerstwoord', '{targetPlayerName} beschrijft een kerstwoord zonder het te zeggen. Het team raadt binnen 30 seconden.', 'verteller'),
  card('list', 'Onder de boom', '{targetPlayerName} noemt binnen 20 seconden vijf dingen die onder of in een kerstboom horen.', 'speler'),
  card('toast', 'Oudjaarstoost', '{targetPlayerName} geeft een toost op het voorbije jaar waarin elk team voorkomt.', 'spreker'),
];

const detourCardFromPool = (countryId, challengeId, overrides = {}) => {
  const stop = DEFAULT_COUNTRY_STOPS.find((candidate) => candidate.id === countryId);
  const source = stop?.challenges?.find((candidate) => candidate.id === challengeId);
  return {
    ...(source || {}),
    id: `christmas-detour-${challengeId}`,
    penalty: 'If the team cannot do it, apply the sip penalty or choose water.',
    penaltySips: 1,
    minPlayers: 1,
    drinkRules: { success: 'none', failure: 'wholeTeam' },
    ...overrides,
  };
};

// Drinking and bar-themed cards from the European pool for the Ukraine -> Moldova detour checkpoints.
export const CHRISTMAS_DETOUR_CARDS = [
  detourCardFromPool('netherlands', 'canal-balance', { durationSeconds: 15 }),
  detourCardFromPool('france', 'cafe-charades', {
    durationSeconds: 20,
    targeting: { role: 'performer', selection: 'rotate' },
  }),
  detourCardFromPool('belgium', 'trappist-toast', { durationSeconds: 20 }),
  detourCardFromPool('malta', 'harbour-master', { durationSeconds: 30 }),
];

// A guessed word is for the other teams, a missed one for the whole team. At the party sips are
// never for one player: a rule about some teammates counts for the whole team. A guessed team
// match costs nobody a sip. Applied on landing, because loading a route restores the bundled cards.
const PARTY_DRINK_RULES = {
  countryWordGuess: { success: 'opponents', failure: 'wholeTeam' },
  personalMatch: { success: 'none', failure: 'wholeTeam' },
};
export const withPartyRules = (challenge) => {
  if (PARTY_DRINK_RULES[challenge.type]) return { ...challenge, drinkRules: PARTY_DRINK_RULES[challenge.type] };
  if (!challenge.drinkRules) return challenge;
  const drinkRules = Object.fromEntries(Object.entries(challenge.drinkRules).map(([outcome, rule]) => (
    [outcome, ['target', 'teamExceptTarget'].includes(rule) ? 'wholeTeam' : rule]
  )));
  return { ...challenge, drinkRules };
};

// The marker also remains readable for Christmas rooms created before the planner.
export const buildChristmasScenario = () => ({ schemaVersion: 1, eventId: CHRISTMAS_EVENT_ID });

export const buildChristmasRoute = () => CHRISTMAS_STOPS.map(([id, svgX, svgY], order) => {
  const stop = DEFAULT_COUNTRY_STOPS.find((candidate) => candidate.id === id);
  const { x, y } = svgPoint(svgX, svgY);
  const extra = order % 3 === 1 ? CHRISTMAS_CARDS[Math.floor(order / 3) % CHRISTMAS_CARDS.length] : null;
  const city = CHRISTMAS_CITY_COORDINATES[id];
  return {
    ...stop,
    city: city?.city ?? stop.city,
    // Firebase rejects undefined: only cities with their own drawing get the key.
    ...(city?.landmark ? { landmark: city.landmark } : {}),
    order,
    position: { x, y },
    challenges: extra ? [extra, ...stop.challenges] : stop.challenges,
  };
});
