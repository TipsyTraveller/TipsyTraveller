import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../../shared/i18n/useTranslation';

/**
 * Countdown for timed cards. The start is shared through the room; every screen
 * counts from the moment it receives it, so no clock sync is needed.
 * `onTimeout` fires once when the time runs out.
 */
export default function CardTimer({ canStart, large, onStart, onTimeout, seconds, started }) {
  const { t } = useTranslation();
  const [remaining, setRemaining] = useState(seconds);
  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  useEffect(() => {
    setRemaining(seconds);
    if (!started) return undefined;
    const endsAt = Date.now() + seconds * 1000;
    const interval = setInterval(() => {
      const next = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemaining(next);
      if (next > 0) return;
      clearInterval(interval);
      onTimeoutRef.current?.();
    }, 250);
    return () => clearInterval(interval);
  }, [seconds, started]);

  if (!started) {
    if (canStart) {
      return (
        <Pressable accessibilityRole="button" onPress={onStart} style={[styles.box, styles.start]}>
          <Text style={styles.startText}>{t('challenge.timer.start', { seconds })}</Text>
        </Pressable>
      );
    }
    // The host screen already shows the full time while the team gets ready.
    return large ? (
      <View style={[styles.box, styles.boxLarge]}>
        <Text style={[styles.time, styles.timeLarge]}>{`00:${String(seconds).padStart(2, '0')}`}</Text>
      </View>
    ) : null;
  }

  return (
    <View style={[styles.box, large && styles.boxLarge, remaining === 0 && styles.over]}>
      <Text style={[styles.time, large && styles.timeLarge, remaining === 0 && styles.overText]}>
        {remaining === 0 ? t('challenge.timer.timesUp') : `00:${String(remaining).padStart(2, '0')}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', minHeight: 36, marginBottom: 6,
    borderWidth: 2, borderColor: '#111111', borderRadius: 8, backgroundColor: '#FFFFFF',
  },
  start: { minHeight: 48, borderWidth: 3, borderBottomWidth: 6, backgroundColor: '#4CC26A' },
  startText: { fontFamily: 'dogicapixelbold', fontSize: 12, color: '#111111' },
  time: { fontFamily: 'dogicapixelbold', fontSize: 18, color: '#111111' },
  boxLarge: { minHeight: 110, borderWidth: 4, borderRadius: 14 },
  timeLarge: { fontSize: 64 },
  over: { backgroundColor: '#E8412F' },
  overText: { color: '#FFFFFF' },
});
