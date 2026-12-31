import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import GiftIcon from '../../shared/christmas/GiftIcon';
import SnowCap from '../../shared/christmas/SnowCap';
import { useTranslation } from '../../shared/i18n/useTranslation';
import HostZoom, { useHostViewport } from './HostZoom';

const SUSPENSE_MS = 3200;
// Unwrapping takes a while; only after this long may the host close a gift that got stuck.
const HOST_OVERRIDE_MS = 60000;
const NATIVE_DRIVER = Platform.OS !== 'web';
const tween = (value, toValue, duration) => (
  Animated.timing(value, { toValue, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE_DRIVER })
);

/**
 * End of a round. The big screen draws a name with some suspense; phones only
 * see a wiggling present until it is closed. The closing button is on the phones
 * of the team that unwraps; the host only gets it when that team takes too long.
 */
export default function GiftMoment({
  canConfirm, canOverride = false, gift, large = false, names, onDone, showName, teamColor, teamLabel,
}) {
  const { height, zoom } = useHostViewport(large);
  // A low host screen has no room for the full card once the closing button shows.
  const short = large && height < 420;
  const shake = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const [revealed, setRevealed] = useState(false);
  const [rolling, setRolling] = useState(0);
  const [overdue, setOverdue] = useState(false);
  const { t, tc } = useTranslation();

  useEffect(() => {
    const wiggle = Animated.loop(Animated.sequence([
      tween(shake, 1, 90), tween(shake, -1, 180), tween(shake, 0, 90), Animated.delay(showName ? 0 : 500),
    ]));
    wiggle.start();
    if (!showName) {
      const reveal = setTimeout(() => setRevealed(true), SUSPENSE_MS);
      return () => {
        wiggle.stop();
        clearTimeout(reveal);
      };
    }

    const roll = setInterval(() => setRolling((value) => value + 1), 110);
    const reveal = setTimeout(() => {
      clearInterval(roll);
      wiggle.stop();
      shake.setValue(0);
      setRevealed(true);
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 70, useNativeDriver: NATIVE_DRIVER }).start();
    }, SUSPENSE_MS);
    return () => {
      wiggle.stop();
      clearInterval(roll);
      clearTimeout(reveal);
    };
  }, [pop, shake, showName]);

  useEffect(() => {
    if (!canOverride || !revealed) return undefined;
    const timer = setTimeout(() => setOverdue(true), HOST_OVERRIDE_MS);
    return () => clearTimeout(timer);
  }, [canOverride, revealed]);

  const mayClose = canConfirm || overdue;
  const rotate = shake.interpolate({ inputRange: [-1, 1], outputRange: ['-14deg', '14deg'] });
  const shownName = revealed ? gift.playerName : names[rolling % Math.max(names.length, 1)] || '...';

  return (
    <HostZoom zIndex={900} zoom={zoom}>
    <View style={styles.overlay}>
      <View style={[styles.card, large && styles.cardLarge, short && styles.cardShort]}>
        <SnowCap />
        <Animated.View style={{ transform: [{ rotate }] }}>
          <GiftIcon size={short ? 52 : showName ? 80 : 110} />
        </Animated.View>
        <Text style={styles.eyebrow}>{t('hud.gift.eyebrow', { number: gift.number })}</Text>
        {!showName ? (
          <>
            <Text style={styles.heading}>{t('hud.gift.heading')}</Text>
            <Text style={styles.copy}>
              {mayClose
                ? t('hud.gift.watchConfirm')
                : t('hud.gift.watch')}
            </Text>
          </>
        ) : !revealed ? (
          <>
            <Text style={styles.heading}>{t('hud.gift.whoOpens')}</Text>
            <Text style={styles.rolling}>{shownName}</Text>
          </>
        ) : (
          <>
            <Animated.View style={[styles.winner, { transform: [{ scale: pop }] }]}>
              {short ? null : <Text style={styles.sparks}>✨ 🎉 ✨</Text>}
              <Text style={styles.name}>{shownName}</Text>
              <View style={[styles.team, { backgroundColor: teamColor || '#1BA39C' }]}>
                <Text style={styles.teamText}>{teamLabel.toUpperCase()}</Text>
              </View>
            </Animated.View>
            <Text style={styles.copy}>{t('hud.gift.reveal', { title: tc(gift.title), copy: tc(gift.copy).toLowerCase() })}</Text>
          </>
        )}
        {mayClose && revealed ? (
          <Pressable accessibilityRole="button" onPress={() => onDone(gift.number)} style={styles.button}>
            <Text style={styles.buttonText}>{t('hud.gift.unwrapped')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
    </HostZoom>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 900, elevation: 90, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,16,26,0.82)' },
  card: { width: '80%', maxWidth: 620, backgroundColor: '#FFF1CD', borderColor: '#111111', borderWidth: 4, borderRadius: 18, padding: 18, gap: 10, alignItems: 'center' },
  cardLarge: { width: '88%', maxWidth: 820 },
  cardShort: { gap: 8, paddingVertical: 14 },
  eyebrow: { fontFamily: 'dogicapixelbold', fontSize: 11, color: '#C8243B' },
  heading: { fontFamily: 'dogicapixelbold', fontSize: 18, color: '#2C3E50', textAlign: 'center' },
  rolling: { fontFamily: 'dogicapixelbold', fontSize: 30, color: '#9AA7B3', textAlign: 'center' },
  winner: { alignItems: 'center', gap: 8 },
  sparks: { fontSize: 24 },
  name: { fontFamily: 'dogicapixelbold', fontSize: 40, color: '#2C3E50', textAlign: 'center' },
  team: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 20, borderWidth: 2, borderColor: '#111111' },
  teamText: { fontFamily: 'dogicapixelbold', fontSize: 11, color: '#FFFFFF' },
  copy: { fontFamily: 'dogicapixel', fontSize: 11, lineHeight: 19, color: '#2C3E50', textAlign: 'center' },
  button: { alignSelf: 'stretch', minHeight: 48, borderRadius: 12, borderWidth: 3, borderColor: '#111111', backgroundColor: '#1BA39C', alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: 'dogicapixelbold', fontSize: 14, color: '#FFFFFF' },
});
