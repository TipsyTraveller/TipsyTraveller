/** Fixed stop plans of a room: the nine-player beta preset or a party event. */
export const getPlannedScenario = (gameData) => (
  gameData?.betaScenario || gameData?.eventScenario || null
);

export const isPartyEvent = (scenario) => Boolean(scenario?.eventId);

// Round builders also read this shape from legacy beta rooms.
export const toPlannedRoundContent = (content) => {
  if (content?.type === 'countryWordGuess') return { ...content, secretWord: content.word };
  if (content?.type === 'personalMatch') {
    const { id, prompt, options } = content.question;
    return { ...content, questionId: id, prompt, options };
  }
  if (content?.type === 'sizeItUp') {
    return { ...content, sizeRoundId: content.round.id, sizeRound: content.round };
  }
  return content;
};
