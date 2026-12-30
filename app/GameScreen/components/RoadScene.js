import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const STAGE = { width: 1280, height: 720 };
const VEHICLE_WIDTH = 353;
const LAMP_MS = 400;
const EASE_IN_OUT = Easing.bezier(0.42, 0, 0.58, 1);

/** Blinking lamp on top of a road sign. */
export function Lamp({ startsOff = false, style }) {
  const [on, setOn] = useState(!startsOff);

  useEffect(() => {
    const blink = setInterval(() => setOn((value) => !value), LAMP_MS);
    return () => clearInterval(blink);
  }, []);

  return <View style={[styles.lamp, !on && styles.lampOff, style]} />;
}

/**
 * Backdrop of the road signs: the dimmed board with a road, the team's car on it and road signs (children) behind it.
 * `front` is drawn on the road, for a scene with cars of its own.
 */
export default function RoadScene({ children, front, vehicleImage, vehicleStyle }) {
  const { width, height } = useWindowDimensions();
  const engine = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const rumble = Animated.loop(Animated.timing(engine, {
      toValue: 1, duration: 450, easing: Easing.linear, useNativeDriver: false,
    }));
    rumble.start();
    return () => rumble.stop();
  }, [engine]);

  const rumbling = (outputRange) => (
    engine.interpolate({ inputRange: [0, 0.5, 1], outputRange, easing: EASE_IN_OUT })
  );
  const scale = Math.min(width / STAGE.width, height / STAGE.height);
  const vehicle = vehicleImage ? Image.resolveAssetSource?.(vehicleImage) || vehicleImage : null;
  const vehicleHeight = vehicle?.width ? VEHICLE_WIDTH * (vehicle.height / vehicle.width) : 255;

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <View style={[styles.stage, { transform: [{ scale }] }]}>
        {children}
        <View style={styles.road} />
        <Svg width={STAGE.width * 3} height={12} viewBox={`0 0 ${STAGE.width * 3} 12`} style={styles.roadLine}>
          <Path d={`M-20 6 H${STAGE.width * 3}`} stroke="#FFF1CD" strokeWidth="10" strokeDasharray="70 50" />
        </Svg>
        {vehicle ? (
          <Animated.View style={[styles.vehicle, vehicleStyle]}>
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
        {front}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 850, elevation: 85, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: 'rgba(10,16,26,0.72)' },
  // Drawn at the size of the design and scaled to the screen; the road runs on past its edges.
  stage: { ...STAGE, flexShrink: 0 },
  lamp: { position: 'absolute', width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFC845', borderColor: '#111111', borderWidth: 5 },
  lampOff: { backgroundColor: '#7A5A12' },
  road: { position: 'absolute', left: -STAGE.width, right: -STAGE.width, top: 560, height: 160 + STAGE.height, backgroundColor: '#3A4047', borderColor: '#111111', borderTopWidth: 6 },
  roadLine: { position: 'absolute', left: -STAGE.width, top: 640 },
  vehicle: { position: 'absolute', left: 70, top: 412, width: VEHICLE_WIDTH, height: 255 },
  vehicleShadow: { position: 'absolute', left: 0, top: 215, width: 331, height: 40, borderRadius: '50%', backgroundColor: 'rgba(5,8,13,0.55)' },
});
