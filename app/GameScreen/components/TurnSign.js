import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import SantaHat from '../../shared/christmas/SantaHat';

const SIGN_MS = 3600;
const STAGE = { width: 1280, height: 720 };
const VEHICLE_WIDTH = 353;
const NAME_SIZE = 58;
const NAME_WIDTH = 440;
const NAME_CHARACTER_WIDTH = 0.92;
const EASE_IN = Easing.bezier(0.42, 0, 1, 1);
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);
const EASE_IN_OUT = Easing.bezier(0.42, 0, 0.58, 1);

/** Host screen, start of a turn: a road sign drops in, the team's car drives up, then a small label waits for the roll. */
export default function TurnSign({ onShowingChange, teamColor, teamLabel, vehicleImage }) {
  const { width, height } = useWindowDimensions();
  // One clock in milliseconds; every movement below reads its own part of it.
  const clock = useRef(new Animated.Value(0)).current;
  const engine = useRef(new Animated.Value(0)).current;
  const [lampOn, setLampOn] = useState(true);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    const entrance = Animated.timing(clock, {
      toValue: SIGN_MS, duration: SIGN_MS, easing: Easing.linear, useNativeDriver: false,
    });
    const rumble = Animated.loop(Animated.timing(engine, {
      toValue: 1, duration: 450, easing: Easing.linear, useNativeDriver: false,
    }));
    onShowingChange(true);
    entrance.start();
    rumble.start();
    const lamps = setInterval(() => setLampOn((on) => !on), 400);
    const label = setTimeout(() => {
      clearInterval(lamps);
      rumble.stop();
      setWaiting(true);
      onShowingChange(false);
    }, SIGN_MS);
    return () => {
      entrance.stop();
      rumble.stop();
      clearInterval(lamps);
      clearTimeout(label);
      onShowingChange(false);
    };
  }, [clock, engine, onShowingChange]);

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
  const rumbling = (outputRange) => (
    engine.interpolate({ inputRange: [0, 0.5, 1], outputRange, easing: EASE_IN_OUT })
  );
  const scale = Math.min(width / STAGE.width, height / STAGE.height);
  const vehicle = vehicleImage ? Image.resolveAssetSource?.(vehicleImage) || vehicleImage : null;
  const vehicleHeight = vehicle?.width ? VEHICLE_WIDTH * (vehicle.height / vehicle.width) : 255;
  const nameSize = Math.min(NAME_SIZE, NAME_WIDTH / (teamLabel.length * NAME_CHARACTER_WIDTH));

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <View style={[styles.stage, { transform: [{ scale }] }]}>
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
          <View style={[styles.lamp, { left: 70 }, !lampOn && styles.lampOff]} />
          <View style={[styles.lamp, { right: 70 }, lampOn && styles.lampOff]} />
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
        <View style={styles.road} />
        <Svg width={STAGE.width * 3} height={12} viewBox={`0 0 ${STAGE.width * 3} 12`} style={styles.roadLine}>
          <Path d={`M-20 6 H${STAGE.width * 3}`} stroke="#FFF1CD" strokeWidth="10" strokeDasharray="70 50" />
        </Svg>
        {vehicle ? (
          <Animated.View
            style={[styles.vehicle, {
              transform: [{ translateX: during([1080, 2160, 2400], [-1100, 14, 0], EASE_OUT) }],
            }]}
          >
            <View style={styles.vehicleShadow} />
            <Animated.Image
              source={vehicleImage}
              style={{
                position: 'absolute',
                bottom: 0,
                width: VEHICLE_WIDTH,
                height: vehicleHeight,
                transform: [
                  { translateY: rumbling([0, -3, 0]) },
                  { rotate: rumbling(['0deg', '-0.6deg', '0deg']) },
                ],
              }}
            />
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 850, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: 'rgba(10,16,26,0.72)' },
  // Drawn at the size of the design and scaled to the screen; the road runs on past its edges.
  stage: { ...STAGE, flexShrink: 0 },
  sign: { position: 'absolute', left: 690, top: 140, width: 520, height: 270 },
  pole: { position: 'absolute', top: 250, width: 26, height: 172, backgroundColor: '#8A8F96', borderColor: '#111111', borderWidth: 4 },
  lamp: { position: 'absolute', top: -34, width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFC845', borderColor: '#111111', borderWidth: 5 },
  lampOff: { backgroundColor: '#7A5A12' },
  board: { ...StyleSheet.absoluteFillObject, padding: 14, borderColor: '#111111', borderWidth: 5, borderRadius: 30 },
  inner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, borderColor: '#FFFFFF', borderWidth: 5, borderRadius: 18, overflow: 'hidden' },
  eyebrow: { fontFamily: 'dogicapixelbold', fontSize: 18, color: '#FFFFFF' },
  name: { maxWidth: '100%', fontFamily: 'dogicapixelbold', color: '#FFFFFF', textAlign: 'center' },
  hat: { left: -46, top: -62 },
  road: { position: 'absolute', left: -STAGE.width, right: -STAGE.width, top: 560, height: 160 + STAGE.height, backgroundColor: '#3A4047', borderColor: '#111111', borderTopWidth: 6 },
  roadLine: { position: 'absolute', left: -STAGE.width, top: 640 },
  vehicle: { position: 'absolute', left: 70, top: 412, width: VEHICLE_WIDTH, height: 255 },
  vehicleShadow: { position: 'absolute', left: 0, top: 215, width: 331, height: 40, borderRadius: '50%', backgroundColor: 'rgba(5,8,13,0.55)' },
  labelRow: { position: 'absolute', top: 20, left: 0, right: 0, zIndex: 850, alignItems: 'center' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 18, backgroundColor: '#FFF1CD', borderColor: '#2C3E50', borderWidth: 2, borderRadius: 12 },
  labelDot: { width: 12, height: 12, borderRadius: 6 },
  labelTeam: { fontFamily: 'dogicapixelbold', fontSize: 16, color: '#2C3E50' },
  labelCopy: { fontFamily: 'dogicapixel', fontSize: 14, color: '#2C3E50' },
});
