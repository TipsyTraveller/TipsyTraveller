import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../../shared/i18n/useTranslation';

const PersonalOption = ({ compact, disabled, index, label, onPress, selected }) => {
  const { t } = useTranslation();
  return (
  <Pressable
    accessibilityRole="radio"
    accessibilityState={{ checked: selected, disabled }}
    accessibilityLabel={t('challenge.match.optionLabel', { number: index + 1, label })}
    disabled={disabled}
    onPress={onPress}
    style={({ pressed }) => [
      styles.option,
      compact && styles.optionCompact,
      selected && styles.optionSelected,
      pressed && !disabled && styles.pressed,
      disabled && styles.disabled,
    ]}
  >
    <View style={[styles.optionBadge, selected && styles.optionBadgeSelected]}>
      <Text style={styles.optionBadgeText}>{String.fromCharCode(65 + index)}</Text>
    </View>
    <Text style={[styles.optionText, compact && styles.optionTextCompact]}>{label}</Text>
  </Pressable>
  );
};

const PersonalMatchView = ({
  canComplete,
  challenge,
  challengeTitle,
  compact = false,
  isHostScreen = false,
  onChallengeAction,
  penaltySips,
  stage,
}) => {
  const { t, tc } = useTranslation();
  const [pendingOptionIndex, setPendingOptionIndex] = useState(null);
  const options = Array.isArray(challenge?.personalQuestionOptions)
    ? challenge.personalQuestionOptions
    : [];

  useEffect(() => {
    setPendingOptionIndex(null);
  }, [challenge?.personalQuestionId, stage]);

  // The big screen follows along: who answers, the question and the options, never a pick.
  if (isHostScreen && stage !== 'result' && challenge?.selectedPlayerName) {
    const name = challenge.selectedPlayerName.toUpperCase();
    const questionShown = stage !== 'handoff' && options.length > 0;
    const order = stage === 'guessing' && Array.isArray(challenge.personalGuessOptionOrder)
      ? challenge.personalGuessOptionOrder
      : options.map((_, index) => index);
    return (
      <View style={styles.content}>
        <Text style={[styles.eyebrow, styles.hostEyebrow]}>
          {stage === 'guessing'
            ? t('challenge.match.guessAnswerOf', { name })
            : stage === 'returnPhone'
              ? t('challenge.match.hostAnswered', { name })
              : t('challenge.match.hostAnswers', { name })}
        </Text>
        {questionShown ? (
          <>
            <Text style={[styles.question, styles.hostQuestion]}>{tc(challenge.personalQuestionPrompt)}</Text>
            <View style={styles.hostOptions}>
              {order.map((optionIndex, index) => (
                <View key={`${challenge.personalQuestionId}:${optionIndex}`} style={[styles.option, styles.hostOption]}>
                  <View style={[styles.optionBadge, styles.hostBadge]}>
                    <Text style={[styles.optionBadgeText, styles.hostBadgeText]}>{String.fromCharCode(65 + index)}</Text>
                  </View>
                  <Text style={[styles.optionText, styles.hostOptionText]}>{tc(options[optionIndex])}</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <Text style={[styles.copy, styles.hostCopy]}>{t('challenge.match.hostWaiting', { name: challenge.selectedPlayerName })}</Text>
        )}
      </View>
    );
  }

  if (!canComplete && stage !== 'result') {
    return (
      <View style={styles.centered}>
        <Text style={[styles.title, compact && styles.titleCompact]}>{t('challenge.card.inProgressTitle')}</Text>
        {challengeTitle ? <Text style={styles.inProgressName}>{challengeTitle.toUpperCase()}</Text> : null}
        <Text style={[styles.copy, compact && styles.copyCompact]}>
          {t('challenge.card.inProgressCopy')}
        </Text>
      </View>
    );
  }

  if (stage === 'handoff') {
    return (
      <View style={styles.centered}>
        <Text style={[styles.title, compact && styles.titleCompact]}>{t('challenge.match.handoffTitle')}</Text>
        <Text style={[styles.copy, compact && styles.copyCompact]}>
          {t('challenge.match.handoffCopy', { name: challenge.selectedPlayerName, seconds: challenge.durationSeconds })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('challenge.match.revealQuestionLabel', { name: challenge.selectedPlayerName })}
          onPress={() => onChallengeAction?.({ type: 'startPersonalAnswering' })}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
        >
          <Text style={styles.primaryButtonText}>{t('challenge.match.revealQuestion')}</Text>
        </Pressable>
      </View>
    );
  }

  if (stage === 'returnPhone') {
    return (
      <View style={styles.centered}>
        <Text style={styles.eyebrow}>{t('challenge.match.answerLocked')}</Text>
        <Text style={[styles.title, compact && styles.titleCompact]}>{t('challenge.match.returnTitle')}</Text>
        <Text style={[styles.copy, compact && styles.copyCompact]}>
          {t('challenge.match.returnCopy')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('challenge.match.startGuessTimerLabel')}
          onPress={() => onChallengeAction?.({ type: 'startPersonalGuessing' })}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
        >
          <Text style={styles.primaryButtonText}>{t('challenge.match.startGuessTimer')}</Text>
        </Pressable>
      </View>
    );
  }

  if (stage === 'result') {
    if (!challenge.result) {
      return (
        <View style={styles.centered}>
          <Text style={[styles.title, compact && styles.titleCompact]}>{t('challenge.match.skippedTitle')}</Text>
          <Text style={[styles.copy, compact && styles.copyCompact]}>
            {t('challenge.match.skippedCopy')}
          </Text>
        </View>
      );
    }

    const matched = challenge.result === 'matched';
    const answer = tc(options[Number(challenge.selectedAnswerIndex)]) || t('challenge.match.unknownAnswer');
    const guess = challenge.teamGuessIndex !== null
      && challenge.teamGuessIndex !== undefined
      && Number.isInteger(Number(challenge.teamGuessIndex))
      ? tc(options[Number(challenge.teamGuessIndex)])
      : null;
    const amount = t('challenge.units.sips', { count: penaltySips });
    const drinkRule = matched
      ? (challenge.drinkRules?.success || 'target')
      : (challenge.drinkRules?.failure || 'teamExceptTarget');
    const drinkCopy = drinkRule === 'target'
      ? t('challenge.drink.target', { name: challenge.selectedPlayerName || t('challenge.match.theRespondentCap'), amount })
      : drinkRule === 'teamExceptTarget'
        ? t('challenge.drink.teamExceptTarget', { name: challenge.selectedPlayerName || t('challenge.match.theRespondent'), amount })
        : drinkRule === 'wholeTeam'
          ? t('challenge.drink.wholeTeam', { amount })
          : drinkRule === 'opponents'
            ? t('challenge.drink.opponents', { amount })
            : t('challenge.drink.none');
    return (
      <View style={styles.centered}>
        <Text style={styles.eyebrow}>{matched ? t('challenge.match.perfectMatch') : t('challenge.match.notAMatch')}</Text>
        <Text style={[styles.title, compact && styles.titleCompact]}>
          {t('challenge.match.pointsCaps', { points: matched ? `+${challenge.pointsAwarded || challenge.successPoints || 10}` : '0' })}
        </Text>
        <View style={styles.revealBox}>
          <Text style={styles.revealLabel}>{t('challenge.match.answered', { name: challenge.selectedPlayerName || t('challenge.match.theRespondentCaps') })}</Text>
          <Text style={styles.revealAnswer}>{answer}</Text>
          <Text style={styles.revealLabel}>{t('challenge.match.teamGuessed')}</Text>
          <Text style={styles.revealGuess}>{guess || t('challenge.match.timeRanOutCaps')}</Text>
        </View>
        <Text style={[styles.resultCopy, compact && styles.copyCompact]}>
          {drinkCopy}
        </Text>
      </View>
    );
  }

  const isAnswering = stage === 'answering';
  const optionOrder = !isAnswering && Array.isArray(challenge.personalGuessOptionOrder)
    ? challenge.personalGuessOptionOrder
    : options.map((_, index) => index);
  return (
    <View style={styles.content}>
      <Text style={styles.eyebrow}>
        {isAnswering ? t('challenge.match.chooseInSecret') : t('challenge.match.guessAnswerOf', { name: challenge.selectedPlayerName })}
      </Text>
      <Text style={[styles.question, compact && styles.questionCompact]}>
        {tc(challenge.personalQuestionPrompt)}
      </Text>
      <View style={styles.options} accessibilityRole="radiogroup">
        {optionOrder.map((optionIndex, index) => (
          <PersonalOption
            compact={compact}
            disabled={!canComplete}
            index={index}
            key={`${challenge.personalQuestionId}:${optionIndex}`}
            label={tc(options[optionIndex])}
            onPress={() => setPendingOptionIndex(optionIndex)}
            selected={pendingOptionIndex === optionIndex}
          />
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isAnswering ? t('challenge.match.lockAnswerLabel') : t('challenge.match.lockGuessLabel')}
        disabled={pendingOptionIndex === null || !canComplete}
        onPress={() => onChallengeAction?.(isAnswering
          ? { type: 'submitPersonalAnswer', answerIndex: pendingOptionIndex }
          : { type: 'submitPersonalGuess', guessIndex: pendingOptionIndex })}
        style={({ pressed }) => [
          styles.primaryButton,
          styles.confirmButton,
          (pendingOptionIndex === null || !canComplete) && styles.disabled,
          pressed && pendingOptionIndex !== null && styles.pressed,
        ]}
      >
        <Text style={styles.primaryButtonText}>{isAnswering ? t('challenge.match.lockAnswer') : t('challenge.match.lockGuess')}</Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center' },
  inProgressName: { marginTop: 8, color: '#147A74', fontFamily: 'dogicapixelbold', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  content: { flex: 1, justifyContent: 'center' },
  eyebrow: {
    color: '#E8412F',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    lineHeight: 12,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  title: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 20,
    lineHeight: 28,
    marginTop: 8,
    textAlign: 'center',
  },
  titleCompact: { fontSize: 15, lineHeight: 20, marginTop: 4 },
  copy: {
    color: '#111111',
    fontFamily: 'dogicapixel',
    fontSize: 11,
    lineHeight: 18,
    marginTop: 10,
    textAlign: 'center',
  },
  copyCompact: { fontSize: 8, lineHeight: 13, marginTop: 5 },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: '#1BA39C',
    borderColor: '#111111',
    borderRadius: 9,
    borderWidth: 3,
    borderBottomWidth: 6,
    justifyContent: 'center',
    marginTop: 14,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  primaryButtonText: {
    color: '#111111',
    fontFamily: 'dogicapixelbold',
    fontSize: 9,
    textAlign: 'center',
  },
  pressed: { opacity: 0.86, transform: [{ translateY: 2 }] },
  disabled: { opacity: 0.45 },
  question: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 7,
    textAlign: 'center',
  },
  questionCompact: { fontSize: 10, lineHeight: 14, marginTop: 3 },
  options: { gap: 5, marginTop: 8 },
  option: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#111111',
    borderRadius: 7,
    borderWidth: 2,
    flexDirection: 'row',
    minHeight: 34,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  optionCompact: { minHeight: 27, paddingVertical: 3 },
  optionSelected: { backgroundColor: '#FFD166', borderWidth: 3 },
  optionBadge: {
    alignItems: 'center',
    backgroundColor: '#FFF1CD',
    borderColor: '#111111',
    borderRadius: 4,
    borderWidth: 2,
    height: 23,
    justifyContent: 'center',
    marginRight: 8,
    width: 23,
  },
  optionBadgeSelected: { backgroundColor: '#1BA39C' },
  optionBadgeText: { color: '#111111', fontFamily: 'dogicapixelbold', fontSize: 8 },
  optionText: { color: '#111111', flex: 1, fontFamily: 'dogicapixel', fontSize: 8, lineHeight: 12 },
  optionTextCompact: { fontSize: 7, lineHeight: 10 },
  confirmButton: { marginTop: 8, minHeight: 35, paddingVertical: 6 },
  hostEyebrow: { fontSize: 14, lineHeight: 20 },
  hostQuestion: { fontSize: 22, lineHeight: 30, marginTop: 10 },
  hostCopy: { fontSize: 15, lineHeight: 23 },
  hostOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  hostOption: { flexBasis: '48%', flexGrow: 1, minHeight: 52, paddingHorizontal: 10, paddingVertical: 8 },
  hostBadge: { height: 32, width: 32, marginRight: 10 },
  hostBadgeText: { fontSize: 13 },
  hostOptionText: { fontSize: 14, lineHeight: 20 },
  revealBox: {
    backgroundColor: '#FFFFFF',
    borderColor: '#111111',
    borderRadius: 8,
    borderWidth: 3,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  revealLabel: {
    color: '#4A5A6B',
    fontFamily: 'dogicapixelbold',
    fontSize: 7,
    marginTop: 3,
    textAlign: 'center',
  },
  revealAnswer: {
    color: '#1BA39C',
    fontFamily: 'dogicapixelbold',
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 5,
    marginTop: 3,
    textAlign: 'center',
  },
  revealGuess: {
    color: '#D71920',
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 3,
    textAlign: 'center',
  },
  resultCopy: {
    color: '#111111',
    fontFamily: 'dogicapixel',
    fontSize: 9,
    lineHeight: 14,
    marginTop: 8,
    textAlign: 'center',
  },
});

export default PersonalMatchView;
