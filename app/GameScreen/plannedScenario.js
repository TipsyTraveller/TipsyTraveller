/** Fixed stop plans of a room: the nine-player beta preset or a party event. */
export const getPlannedScenario = (gameData) => (
  gameData?.betaScenario || gameData?.eventScenario || null
);

export const isPartyEvent = (scenario) => Boolean(scenario?.eventId);
