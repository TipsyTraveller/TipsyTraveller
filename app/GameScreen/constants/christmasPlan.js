import { getBetaContentOptions } from './betaScenario';
import { buildChristmasRoute, buildChristmasScenario, CHRISTMAS_CARDS, withChristmasWordPool } from './christmasEvent';
import { CHRISTMAS_PRESET } from './christmasPreset';
import { COUNTRY_CITY_COORDINATES, DEFAULT_COUNTRY_STOPS } from './countryStops';
import { CHARADES, PARTY_ACTIVITIES, PARTY_ACTIVITY_TYPE, WEATHER_SIPS } from './partyActivities';
import { QUIZ_CHALLENGE_TYPE, QUIZ_OPTION_COUNT, QUIZ_SIPS_PER_PLAYER, QUIZ_SUCCESS_POINTS } from './quiz';

export const CHRISTMAS_TEAM_IDS = ['team1', 'team2', 'team3'];
export const CHRISTMAS_DIFFICULTY = 'medium';

const routeStops = buildChristmasRoute();
// Every stop after the start has assignments: the finish in Greece too.
export const CHRISTMAS_PLAYABLE_STOPS = routeStops.slice(1);

export const getChristmasChallenges = (stop) => [
  ...new Map([...stop.challenges, ...CHRISTMAS_CARDS].map((challenge) => [challenge.id, challenge])).values(),
].filter((challenge) => challenge.minPlayers <= 3).map(withChristmasWordPool);

export const getChristmasContentOptions = (stop, challengeId) => (
  getBetaContentOptions({ ...stop, challenges: getChristmasChallenges(stop) }, challengeId, {
    difficulty: CHRISTMAS_DIFFICULTY,
  })
);

const copyAssignment = (assignment) => assignment.type === QUIZ_CHALLENGE_TYPE
  ? { ...assignment, options: [...assignment.options] }
  : { ...assignment };

const createPresetRow = (stopId) => Object.fromEntries(CHRISTMAS_TEAM_IDS.map((teamId, index) => (
  [teamId, copyAssignment(CHRISTMAS_PRESET[stopId][index])]
)));

export const createChristmasPlan = () => ({
  schemaVersion: 1,
  stops: Object.fromEntries(CHRISTMAS_PLAYABLE_STOPS.map(({ id }) => [id, createPresetRow(id)])),
});

const normalizeCopy = (value) => value.trim().replace(/\s+/g, ' ').toLowerCase();

export const getChristmasAssignmentKey = (assignment) => assignment.challengeId
  ? JSON.stringify([assignment.challengeId, assignment.contentId || ''])
  : JSON.stringify([assignment.type || 'text', normalizeCopy(assignment.prompt), assignment.word || '']);

const compileAssignment = (stop, teamId, assignment) => {
  if (assignment?.type === QUIZ_CHALLENGE_TYPE) {
    const prompt = typeof assignment.prompt === 'string' ? assignment.prompt.trim() : '';
    const options = Array.isArray(assignment.options)
      ? assignment.options.map((option) => typeof option === 'string' ? option.trim() : '')
      : [];
    const { correctIndex } = assignment;
    if (!prompt || prompt.length > 240) throw new Error('Vul een quizvraag in van maximaal 240 tekens.');
    if (options.length !== QUIZ_OPTION_COUNT || options.some((option) => !option || option.length > 100)
      || new Set(options.map(normalizeCopy)).size !== QUIZ_OPTION_COUNT) {
      throw new Error('Vul vier verschillende antwoorden in van maximaal 100 tekens per antwoord.');
    }
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= QUIZ_OPTION_COUNT) {
      throw new Error('Duid het juiste antwoord aan.');
    }
    return {
      assignment: { type: QUIZ_CHALLENGE_TYPE, prompt, options, correctIndex },
      challenge: {
        id: `christmas-quiz-${stop.id}-${teamId}`,
        type: QUIZ_CHALLENGE_TYPE,
        title: 'Quizvraag',
        prompt,
        minPlayers: 1,
        penaltySips: QUIZ_SIPS_PER_PLAYER,
        successPoints: QUIZ_SUCCESS_POINTS,
      },
      fixedContent: { type: QUIZ_CHALLENGE_TYPE, options, correctIndex },
    };
  }

  if (assignment?.challengeId) {
    const challenge = getChristmasChallenges(stop).find(({ id }) => id === assignment.challengeId);
    if (!challenge) throw new Error('Onbekende opdracht.');
    const options = getChristmasContentOptions(stop, challenge.id);
    let option = options.find(({ id }) => id === assignment.contentId);
    if (!option && challenge.type === 'countryWordGuess') {
      // Older local plans used the bundled country words as content IDs.
      const country = DEFAULT_COUNTRY_STOPS.find(({ id }) => id === stop.id);
      const legacyChallenge = country?.challenges.find(({ id }) => id === challenge.id);
      option = options[legacyChallenge?.words.indexOf(assignment.contentId)];
    }
    if (options.length && !option) throw new Error('Kies de inhoud van de opdracht.');
    return {
      assignment: { challengeId: challenge.id, ...(option ? { contentId: option.id } : {}) },
      challenge: challenge.type || challenge.targeting ? challenge : {
        ...challenge,
        targeting: { role: 'captain', selection: 'rotate' },
      },
      fixedContent: option?.fixedContent,
    };
  }

  const title = typeof assignment?.title === 'string' ? assignment.title.trim() : '';
  const prompt = typeof assignment?.prompt === 'string' ? assignment.prompt.trim() : '';
  if (!title || !prompt || title.length > 100 || prompt.length > 1000) {
    throw new Error('Vul een titel (max. 100 tekens) en opdrachttekst (max. 1000 tekens) in.');
  }
  if (assignment.type === PARTY_ACTIVITY_TYPE) {
    const { kind } = assignment;
    const settings = PARTY_ACTIVITIES[kind];
    const word = typeof assignment.word === 'string' ? assignment.word.trim() : '';
    const location = COUNTRY_CITY_COORDINATES.get(stop.id);
    if (!Object.hasOwn(PARTY_ACTIVITIES, kind) || (kind === CHARADES && (!word || word.length > 100))
      || (kind === WEATHER_SIPS && !location)) throw new Error('Ongeldige feestopdracht.');
    return {
      assignment: { type: PARTY_ACTIVITY_TYPE, kind, title, prompt, ...(word ? { word } : {}) },
      challenge: { id: `christmas-activity-${stop.id}-${teamId}`, type: PARTY_ACTIVITY_TYPE,
        title, prompt, minPlayers: 1, penaltySips: 0, ...settings },
      fixedContent: { type: PARTY_ACTIVITY_TYPE, kind, ...(word ? { word } : {}),
        ...(kind === WEATHER_SIPS ? { location: { city: stop.city, latitude: location.latitude, longitude: location.longitude } } : {}) },
    };
  }
  return {
    assignment: { title, prompt },
    challenge: {
      id: `christmas-text-${stop.id}-${teamId}`,
      title, prompt, minPlayers: 1, durationSeconds: 30, penaltySips: 1,
      targeting: { role: 'captain', selection: 'rotate' },
      drinkRules: { success: 'none', failure: 'wholeTeam' },
    },
  };
};

const compileChristmasPlan = (plan) => {
  if (plan?.schemaVersion !== 1) throw new Error('Onbekend formaat voor het kerstplan.');
  return CHRISTMAS_PLAYABLE_STOPS.map((stop) => {
    const used = new Set();
    // A plan saved before a stop became playable has no row for it yet.
    const row = plan.stops?.[stop.id] ?? createPresetRow(stop.id);
    const entries = CHRISTMAS_TEAM_IDS.map((teamId, index) => {
      try {
        const entry = compileAssignment(stop, teamId, row[teamId]);
        const key = getChristmasAssignmentKey(entry.assignment);
        if (used.has(key)) throw new Error('Deze opdracht is al gekozen voor een ander team op deze stop.');
        used.add(key);
        return [teamId, entry];
      } catch (error) {
        throw new Error(`${stop.name}, team ${index + 1}. ${error.message}`);
      }
    });
    return { stop, entries };
  });
};

export const validateChristmasPlan = (plan) => ({
  schemaVersion: 1,
  stops: Object.fromEntries(compileChristmasPlan(plan).map(({ stop, entries }) => [
    stop.id, Object.fromEntries(entries.map(([teamId, { assignment }]) => [teamId, assignment])),
  ])),
});

export const createChristmasRoomSnapshot = (plan = createChristmasPlan()) => {
  const stops = {};
  const playable = compileChristmasPlan(plan).map(({ stop, entries }) => {
    stops[stop.id] = Object.fromEntries(entries.map(([teamId, { challenge, fixedContent }]) => [
      teamId, { challengeId: challenge.id, ...(fixedContent ? { fixedContent } : {}) },
    ]));
    return {
      ...stop,
      challenges: [...new Map([...stop.challenges, ...entries.map(([, { challenge }]) => challenge)]
        .map((challenge) => [challenge.id, challenge])).values()],
    };
  });
  return {
    routeStops: [routeStops[0], ...playable],
    eventScenario: { ...buildChristmasScenario(), stops },
  };
};
