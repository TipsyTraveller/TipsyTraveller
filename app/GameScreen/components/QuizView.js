import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../../shared/i18n/useTranslation';

const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * A quiz card until its result. `hidden` keeps the question and the options off a shared screen,
 * so the other teams cannot give the answer away.
 */
export default function QuizView({ challenge, canComplete, gamePieces, hidden = false, onChallengeAction, teamLabel }) {
  const { t, tc } = useTranslation();
  const [pending, setPending] = useState(false);
  const { quizRoundId, quizOptions = [], stage, quizCorrectIndex, resolvedPenaltySips } = challenge;
  const assigning = stage === 'assigning';
  const labelFor = (id) => gamePieces.find((piece) => piece.id === id)?.label || id;

  const submit = async (action) => {
    setPending(true);
    try {
      await onChallengeAction({ ...action, roundId: quizRoundId });
    } finally {
      setPending(false);
    }
  };

  if (hidden && !assigning) {
    return (
      <View style={styles.center}>
        <Text style={styles.verdict}>{t('challenge.quiz.title')}</Text>
        <Text style={styles.copy}>{t('challenge.quiz.answersOnOwnScreen', { team: teamLabel })}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {assigning ? (
        <>
          <Text style={styles.verdict} accessibilityLiveRegion="polite">{t('challenge.quiz.correct')}</Text>
          <Text style={styles.copy}>{t('challenge.quiz.answer', { answer: tc(quizOptions[quizCorrectIndex]) })}</Text>
          <Text style={[styles.question, styles.choose]}>
            {canComplete
              ? t('challenge.quiz.chooseDrinker', { count: resolvedPenaltySips })
              : t('challenge.quiz.teamChooses', { team: teamLabel })}
          </Text>
          {canComplete ? (
            <View style={styles.options}>
              {challenge.quizRecipientTeamIds.map((id) => (
                <Pressable key={id} accessibilityRole="button" disabled={pending}
                  onPress={() => submit({ type: 'assignQuizDrinks', teamId: id })}
                  style={({ pressed }) => [styles.option, styles.team, pressed && styles.optionPressed]}>
                  <Text style={styles.optionText}>{labelFor(id).toUpperCase()}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </>
      ) : (
        <>
          <Text style={[styles.question, styles.prompt]}>{tc(challenge.prompt)}</Text>
          <View style={styles.options}>
            {quizOptions.map((option, answerIndex) => (
              <Pressable key={option} accessibilityRole="button" disabled={!canComplete || pending}
                onPress={() => submit({ type: 'answerQuiz', answerIndex })}
                style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}>
                <View style={styles.letter}>
                  <Text style={styles.letterText}>{LETTERS[answerIndex]}</Text>
                </View>
                <Text style={styles.optionText}>{tc(option)}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', gap: 10, paddingVertical: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  question: { color: '#111111', fontFamily: 'dogicapixelbold', fontSize: 13, lineHeight: 20, textAlign: 'center' },
  verdict: { color: '#1BA39C', fontFamily: 'dogicapixelbold', fontSize: 38, lineHeight: 46, marginBottom: 8, textAlign: 'center' },
  copy: { color: '#2C3E50', fontFamily: 'dogicapixel', fontSize: 11, lineHeight: 16, textAlign: 'center' },
  prompt: { marginBottom: 14 },
  choose: { marginTop: 22, textAlign: 'left' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    flexBasis: '47%', flexGrow: 1, minHeight: 46, paddingVertical: 6, paddingHorizontal: 8,
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#FFF1CD', borderColor: '#111111', borderWidth: 3, borderBottomWidth: 6, borderRadius: 10,
  },
  optionPressed: { borderBottomWidth: 3, transform: [{ translateY: 3 }] },
  team: { justifyContent: 'center', backgroundColor: '#FFD166' },
  letter: {
    width: 24, height: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#2C3E50', borderRadius: 6,
  },
  letterText: { color: '#FFFFFF', fontFamily: 'dogicapixelbold', fontSize: 11 },
  optionText: { flexShrink: 1, color: '#111111', fontFamily: 'dogicapixelbold', fontSize: 10, lineHeight: 15 },
});
