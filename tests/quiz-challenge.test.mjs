import test from 'node:test';
import assert from 'node:assert/strict';
import { createChristmasPlan, validateChristmasPlan } from '../app/GameScreen/constants/christmasPlan.js';
import { getTeamDrinkTotal } from '../app/GameScreen/drinkLedger.js';
import { canBet, getResultDrinks, getResultVerdict, placeBet, revealsOnCard } from '../app/GameScreen/party.js';
import { setLanguage } from '../app/shared/i18n/core.js';
import { createMultiplayerHarness } from '../scripts/test-support/multiplayerHarness.mjs';

const quiz = {
  type: 'quiz',
  prompt: 'Hoeveel kaarsen zitten er op een traditionele adventskrans?',
  options: ['Twee', 'Drie', 'Vier', 'Vijf'],
  correctIndex: 2,
};

test('a saved quiz has four unique choices and an explicitly marked answer', () => {
  const plan = createChristmasPlan();
  plan.stops.ireland.team1 = quiz;
  assert.deepEqual(validateChristmasPlan(JSON.parse(JSON.stringify(plan))).stops.ireland.team1, quiz);
  plan.stops.ireland.team1 = { ...quiz, options: ['Twee', ' Twee ', 'Vier', 'Vijf'] };
  assert.throws(() => validateChristmasPlan(plan), /vier verschillende/);
  plan.stops.ireland.team1 = { ...quiz, correctIndex: null };
  assert.throws(() => validateChristmasPlan(plan), /juiste antwoord/);
  plan.stops.ireland.team1 = quiz;
  plan.stops.ireland.team2 = { ...quiz, options: [...quiz.options].reverse(), correctIndex: 1 };
  assert.throws(() => validateChristmasPlan(plan), /al gekozen/);
});

for (const isCorrect of [true, false]) {
  test(`quiz ${isCorrect ? 'success assigns one opponent' : 'failure assigns the active team'} exactly once`, async (context) => {
    setLanguage('nl');
    context.after(() => setLanguage('en'));
    const plan = createChristmasPlan();
    plan.stops.ireland.team1 = quiz;
    const h = createMultiplayerHarness({ christmasPlan: plan });
    await h.land('quiz');
    const before = structuredClone(h.room.gameplay.teamProgress);
    const round = h.room.gameplay.challengeRound;
    const act = (action, client = h.client()) => client.updateChallenge({ roundId: round.quizRoundId, ...action });
    const answer = { type: 'answerQuiz', answerIndex: isCorrect ? 2 : 1 };
    const assignTo = (teamId) => ({ type: 'assignQuizDrinks', teamId });

    assert.equal(round.stage, 'answering');
    assert.equal(canBet(h.room.gameplay, 'team2'), true);
    assert.deepEqual(round.quizOptions, quiz.options);
    assert.equal(await act(answer, h.client('team2')), false);
    assert.equal(await act({ ...answer, answerIndex: 4 }), false);
    assert.equal(await act({ ...answer, roundId: 'stale-round' }), false);
    assert.equal(await act(assignTo('team2')), false);
    h.room.gameplay = placeBet(h.room.gameplay, { teamId: 'team2', success: isCorrect, sips: 1 });
    h.room.gameplay = placeBet(h.room.gameplay, { teamId: 'team3', success: !isCorrect, sips: 2 });
    assert.equal(await act(answer), true);
    assert.equal(await act(answer), false);

    if (isCorrect) {
      assert.equal(h.room.gameplay.challengeRound.stage, 'assigning');
      assert.equal(getResultVerdict(h.room.gameplay.challengeRound, (id) => id), null);
      assert.equal(canBet(h.room.gameplay, 'team2'), false);
      assert.deepEqual(h.room.gameplay.teamProgress, before);
      assert.equal(await h.client().completeChallenge(), false);
      assert.equal(await act(assignTo('team1')), false);
      assert.equal(await act(assignTo('team2'), h.client('team2')), false);
      assert.equal(await act(assignTo('team2')), true);
    }
    const result = h.room.gameplay.challengeRound;
    const recipient = isCorrect ? 'team2' : 'team1';
    assert.equal(result.stage, 'result');
    assert.equal(result.result, isCorrect ? 'completed' : 'failed');
    assert.equal(result.quizDrinkTeamId, recipient);
    assert.equal(h.room.gameplay.teamProgress.team1.score, before.team1.score + (isCorrect ? 10 : 0));
    for (const [teamId, progress] of Object.entries(h.room.gameplay.teamProgress)) {
      const betSips = { team1: 1, team2: 0, team3: 2 };
      const expected = ((teamId === recipient ? 3 : 0) + betSips[teamId]) * 3;
      assert.equal(getTeamDrinkTotal(progress.playerDrinks) - getTeamDrinkTotal(before[teamId].playerDrinks), expected);
    }
    const getLabel = (id) => id;
    assert.equal(revealsOnCard(result), false);
    assert.deepEqual(getResultVerdict(result, getLabel), {
      success: isCorrect, verdict: isCorrect ? 'JUIST!' : 'FOUT!', detail: 'Antwoord: Vier',
    });
    const drinks = getResultDrinks({
      bets: h.room.gameplay.party.betResult.bets, challenge: result, getLabel, teamId: 'team1',
    });
    assert.deepEqual(drinks, [
      { key: 'penalty', teamId: recipient, name: recipient, sips: 3, reason: `${isCorrect ? 'Gelukt' : 'Mislukt'}: ${recipient} drinkt` },
      { key: 'team2', teamId: 'team2', name: 'team2', sips: 1, reason: 'Gokte juist: team1 drinkt' },
      { key: 'team3', teamId: 'team3', name: 'team3', sips: 2, reason: 'Gokte fout: team3 drinkt' },
    ]);
    assert.equal(await act(assignTo('team3')), false);
    assert.equal(await act(answer), false);
    assert.equal(await h.client().completeChallenge(), true);
  });
}
