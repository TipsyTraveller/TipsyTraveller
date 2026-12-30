import { QUIZ_CHALLENGE_TYPE, QUIZ_OPTION_COUNT } from './constants/quiz';
import { addDrinksByRule } from './drinkLedger';
import { getTeamScore } from './gameplayState';

export const createQuizRound = (challenge, content, roundId) => ({
  type: QUIZ_CHALLENGE_TYPE,
  stage: 'answering',
  quizRoundId: roundId,
  quizOptions: content.options,
  quizCorrectIndex: content.correctIndex,
  resolvedPenaltySips: challenge.penaltySips,
  quizSuccessPoints: challenge.successPoints,
});

export const applyQuizAction = ({ round, action, teamId, teamProgress, teamMembers, teamIds, now }) => {
  if (action?.roundId !== round.quizRoundId || !teamProgress?.[teamId]) return undefined;
  const opponents = teamIds.filter((id) => id !== teamId && teamProgress[id]);
  let succeeded;
  let recipientTeamId;
  let quizAnswerIndex = round.quizAnswerIndex;

  if (round.stage === 'answering' && action.type === 'answerQuiz') {
    quizAnswerIndex = action.answerIndex;
    if (!Number.isInteger(quizAnswerIndex) || quizAnswerIndex < 0 || quizAnswerIndex >= QUIZ_OPTION_COUNT) return undefined;
    succeeded = quizAnswerIndex === round.quizCorrectIndex;
    if (succeeded && opponents.length) {
      return {
        teamProgress,
        challengeRound: { ...round, stage: 'assigning', quizAnswerIndex, quizRecipientTeamIds: opponents },
      };
    }
    recipientTeamId = succeeded ? null : teamId;
  } else if (round.stage === 'assigning' && action.type === 'assignQuizDrinks') {
    if (!opponents.includes(action.teamId) || !round.quizRecipientTeamIds?.includes(action.teamId)) return undefined;
    succeeded = true;
    recipientTeamId = action.teamId;
  } else {
    return undefined;
  }

  const nextProgress = addDrinksByRule({
    amount: round.resolvedPenaltySips,
    rule: recipientTeamId ? 'wholeTeam' : 'none',
    teamId: recipientTeamId,
    teamMembers,
    teamProgress,
  });
  const pointsAwarded = succeeded ? round.quizSuccessPoints : 0;
  const progress = nextProgress[teamId];
  const challengePoints = (Number(progress.challengePoints) || 0) + pointsAwarded;
  const resultActionId = `${round.quizRoundId}:quiz-result`;
  return {
    teamProgress: {
      ...nextProgress,
      [teamId]: {
        ...progress,
        challengePoints,
        score: getTeamScore({ ...progress, challengePoints }),
      },
    },
    challengeRound: {
      ...round,
      stage: 'result',
      quizAnswerIndex,
      quizDrinkTeamId: recipientTeamId,
      result: succeeded ? 'completed' : 'failed',
      pointsAwarded,
      resultAt: now,
      resultActionId,
      drinkAwardId: recipientTeamId ? resultActionId : null,
    },
  };
};
