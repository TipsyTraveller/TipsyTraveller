import { DEFAULT_COUNTRY_STOPS } from './countryStops';

export const CHRISTMAS_EVENT_ID = 'christmas';

// Fixed party route of 25 stops: with a die of 1-3 that is about twelve rounds,
// one for every gift. Gifts left over are opened at the finish.
export const CHRISTMAS_ROUTE_IDS = [
  'iceland', 'ireland', 'luxembourg', 'andorra', 'monaco', 'italy', 'montenegro', 'hungary',
  'slovenia', 'liechtenstein', 'netherlands', 'denmark', 'norway', 'sweden', 'estonia',
  'belarus', 'germany', 'czechia', 'slovakia', 'poland', 'ukraine', 'moldova', 'romania',
  'albania', 'greece',
];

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
const CHRISTMAS_CARDS = [
  card('hum', 'Neurie de kersthit', '{targetPlayerName} neuriet een kersthit. Het team heeft 30 seconden om de titel te raden.', 'zanger'),
  card('word', 'Kerstwoord', '{targetPlayerName} beschrijft een kerstwoord zonder het te zeggen. Het team raadt binnen 30 seconden.', 'verteller'),
  card('list', 'Onder de boom', '{targetPlayerName} noemt binnen 20 seconden vijf dingen die onder of in een kerstboom horen.', 'speler'),
  card('toast', 'Oudjaarstoost', '{targetPlayerName} geeft een toost op het voorbije jaar waarin elk team voorkomt.', 'spreker'),
];

// A party event only needs a marker: the cards are part of the route snapshot.
export const buildChristmasScenario = () => ({ schemaVersion: 1, eventId: CHRISTMAS_EVENT_ID });

export const buildChristmasRoute = () => CHRISTMAS_ROUTE_IDS.map((id, order) => {
  const stop = DEFAULT_COUNTRY_STOPS.find((candidate) => candidate.id === id);
  const extra = order % 3 === 1 ? CHRISTMAS_CARDS[Math.floor(order / 3) % CHRISTMAS_CARDS.length] : null;
  return { ...stop, order, challenges: extra ? [extra, ...stop.challenges] : stop.challenges };
});
