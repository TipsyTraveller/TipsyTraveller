import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import SantaHat from '../../shared/christmas/SantaHat';
import RoadScene, { Lamp } from './RoadScene';

const SIGN_MS = 3600;
const NAME_SIZE = 58;
const NAME_WIDTH = 440;
const NAME_CHARACTER_WIDTH = 0.92;
const EASE_IN = Easing.bezier(0.42, 0, 1, 1);
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);

/** Host screen, start of a turn: a road sign drops in, the team's car drives up, then a small label waits for the roll. */
export default function TurnSign({ onShowingChange, teamColor, teamLabel, vehicleImage }) {
  // One clock in milliseconds; every movement below reads its own part of it.
  const clock = useRef(new Animated.Value(0)).current;
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    const entrance = Animated.timing(clock, {
      toValue: SIGN_MS, duration: SIGN_MS, easing: Easing.linear, useNativeDriver: false,
    });
    onShowingChange(true);
    entrance.start();
    const label = setTimeout(() => {
      setWaiting(true);
      onShowingChange(false);
    }, SIGN_MS);
    return () => {
      entrance.stop();
      clearTimeout(label);
      onShowingChange(false);
    };
  }, [clock, onShowingChange]);

  const color = teamColor || '#1BA39C';
  if (waiting) {
    return (
      <View pointerEvents="none" style={styles.labelRow}>
        <View style={styles.label}>
          <View style={[styles.labelDot, { backgroundColor: color }]} />
          <Text style={styles.labelTeam}>{teamLabel.toUpperCase()}</Text>
          <Text style={styles.labelCopy}>gooit op de gsm</Text>
        </View>
      </View>
    );
  }

  const during = (inputRange, outputRange, easing) => (
    clock.interpolate({ inputRange, outputRange, easing, extrapolate: 'clamp' })
  );
  const nameSize = Math.min(NAME_SIZE, NAME_WIDTH / (teamLabel.length * NAME_CHARACTER_WIDTH));

  return (
    <RoadScene
      vehicleImage={vehicleImage}
      vehicleStyle={{ transform: [{ translateX: during([1080, 2160, 2400], [-1100, 14, 0], EASE_OUT) }] }}
    >
      <Animated.View
        style={[styles.sign, {
          transform: [
            { translateY: during([0, 540, 720, 900], [-900, 0, -30, 0], EASE_IN) },
            { rotate: during([540, 720, 900, 1080], ['0deg', '1.2deg', '-0.8deg', '0deg'], EASE_IN) },
          ],
        }]}
      >
        <View style={[styles.pole, { left: 218 }]} />
        <View style={[styles.pole, { left: 276 }]} />
        <Lamp style={{ left: 70, top: -34 }} />
        <Lamp startsOff style={{ right: 70, top: -34 }} />
        <View style={[styles.board, { backgroundColor: color }]}>
          <View style={styles.inner}>
            <Text style={styles.eyebrow}>VOLGENDE CHAUFFEUR</Text>
            <Animated.Text
              numberOfLines={1}
              style={[styles.name, {
                fontSize: nameSize,
                transform: [{ scale: during([900, 1260, 1500], [0, 1.12, 1], EASE_OUT) }],
              }]}
            >
              {teamLabel.toUpperCase()}
            </Animated.Text>
          </View>
        </View>
        <SantaHat width={116} rotate={-18} style={styles.hat} />
      </Animated.View>
    </RoadScene>
  );
}

const styles = StyleSheet.create({
  sign: { position: 'absolute', left: 690, top: 140, width: 520, height: 270 },
  pole: { position: 'absolute', top: 250, width: 26, height: 172, backgroundColor: '#8A8F96', borderColor: '#111111', borderWidth: 4 },
  board: { ...StyleSheet.absoluteFillObject, padding: 14, borderColor: '#111111', borderWidth: 5, borderRadius: 30 },
  inner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, borderColor: '#FFFFFF', borderWidth: 5, borderRadius: 18, overflow: 'hidden' },
  eyebrow: { fontFamily: 'dogicapixelbold', fontSize: 18, color: '#FFFFFF' },
  name: { maxWidth: '100%', fontFamily: 'dogicapixelbold', color: '#FFFFFF', textAlign: 'center' },
  hat: { left: -46, top: -62 },
  labelRow: { position: 'absolute', top: 20, left: 0, right: 0, zIndex: 850, alignItems: 'center' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 18, backgroundColor: '#FFF1CD', borderColor: '#2C3E50', borderWidth: 2, borderRadius: 12 },
  labelDot: { width: 12, height: 12, borderRadius: 6 },
  labelTeam: { fontFamily: 'dogicapixelbold', fontSize: 16, color: '#2C3E50' },
  labelCopy: { fontFamily: 'dogicapixel', fontSize: 14, color: '#2C3E50' },
});
