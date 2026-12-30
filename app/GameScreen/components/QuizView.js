import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function QuizView({ challenge, canComplete, gamePieces, onChallengeAction, teamLabel }) {
  const [pending, setPending] = useState(false);
  const { quizRoundId, quizOptions = [], stage, quizCorrectIndex, quizDrinkTeamId, resolvedPenaltySips } = challenge;
  const assigning = stage === 'assigning';
  const finished = stage === 'result';
  const succeeded = challenge.result === 'completed';
  const labelFor = (id) => gamePieces.find((piece) => piece.id === id)?.label || id;
  const correctAnswer = quizOptions[quizCorrectIndex];

  const submit = async (action) => {
    setPending(true);
    try {
      await onChallengeAction({ ...action, roundId: quizRoundId });
    } finally {
      setPending(false);
    }
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.heading}>{challenge.prompt}</Text>
      {assigning || finished ? (
        <View style={styles.content}>
          <Text style={styles.verdict} accessibilityLiveRegion="polite">
            {assigning || succeeded ? 'Juist!' : 'Fout!'} Het juiste antwoord is {correctAnswer}.
          </Text>
          {assigning ? (
            <Text style={styles.copy}>
              {canComplete
                ? `Kies één ander team. Elke speler van dat team krijgt ${resolvedPenaltySips} slokken.`
                : `${teamLabel} kiest welk team slokken krijgt.`}
            </Text>
          ) : (
            <Text style={styles.copy}>
              {succeeded ? `+${challenge.pointsAwarded} punten.` : '0 quizpunten.'}
              {quizDrinkTeamId ? ` Elke speler van ${labelFor(quizDrinkTeamId)} krijgt ${resolvedPenaltySips} slokken.` : ''}
            </Text>
          )}
          {assigning && canComplete && (
            <View style={styles.options}>
              {challenge.quizRecipientTeamIds.map((id) => (
                <Pressable key={id} accessibilityRole="button" disabled={pending}
                  onPress={() => submit({ type: 'assignQuizDrinks', teamId: id })} style={styles.option}>
                  <Text style={styles.optionText}>{labelFor(id)}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ) : (
        <View style={styles.options}>
          {quizOptions.map((option, answerIndex) => (
            <Pressable key={option} accessibilityRole="button" disabled={!canComplete || pending}
              onPress={() => submit({ type: 'answerQuiz', answerIndex })} style={styles.option}>
              <Text style={styles.optionText}>{option}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { gap: 8, paddingVertical: 2 },
  heading: { color: '#20272b', fontSize: 17, fontWeight: '700' },
  verdict: { color: '#20272b', fontSize: 16, fontWeight: '700' },
  copy: { color: '#20272b', fontSize: 14 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  option: {
    flexBasis: '47%', flexGrow: 1, minHeight: 40, padding: 8, justifyContent: 'center',
    borderRadius: 6, backgroundColor: '#fff8e6', borderWidth: 1, borderColor: '#8b7662',
  },
  optionText: { color: '#20272b', fontSize: 14, fontWeight: '600' },
});
