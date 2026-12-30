import { getBetaContentOptions } from './betaScenario';
import { buildChristmasRoute, buildChristmasScenario, CHRISTMAS_CARDS } from './christmasEvent';
import { CHRISTMAS_PRESET } from './christmasPreset';

export const CHRISTMAS_TEAM_IDS = ['team1', 'team2', 'team3'];
export const CHRISTMAS_DIFFICULTY = 'medium';

const routeStops = buildChristmasRoute();
export const CHRISTMAS_PLAYABLE_STOPS = routeStops.slice(1, -1);

export const getChristmasChallenges = (stop) => [
  ...new Map([...stop.challenges, ...CHRISTMAS_CARDS].map((challenge) => [challenge.id, challenge])).values(),
].filter((challenge) => challenge.minPlayers <= 3);

export const getChristmasContentOptions = (stop, challengeId) => (
  getBetaContentOptions({ ...stop, challenges: getChristmasChallenges(stop) }, challengeId, {
    difficulty: CHRISTMAS_DIFFICULTY,
  })
);

export const createChristmasPlan = () => ({
  schemaVersion: 1,
  stops: Object.fromEntries(CHRISTMAS_PLAYABLE_STOPS.map(({ id }) => [
    id, Object.fromEntries(CHRISTMAS_TEAM_IDS.map((teamId, index) => (
      [teamId, { ...CHRISTMAS_PRESET[id][index] }]
    ))),
  ])),
});

export const getChristmasAssignmentKey = (assignment) => assignment.challengeId
  ? JSON.stringify([assignment.challengeId, assignment.contentId || ''])
  : JSON.stringify(['text', assignment.prompt.trim().replace(/\s+/g, ' ').toLowerCase()]);

const compileAssignment = (stop, teamId, assignment) => {
  if (assignment?.challengeId) {
    const challenge = getChristmasChallenges(stop).find(({ id }) => id === assignment.challengeId);
    if (!challenge) throw new Error('Onbekende opdracht.');
    const options = getChristmasContentOptions(stop, challenge.id);
    const option = options.find(({ id }) => id === assignment.contentId);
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
    const entries = CHRISTMAS_TEAM_IDS.map((teamId, index) => {
      try {
        const entry = compileAssignment(stop, teamId, plan.stops?.[stop.id]?.[teamId]);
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
    routeStops: [routeStops[0], ...playable, routeStops.at(-1)],
    eventScenario: { ...buildChristmasScenario(), stops },
  };
};
