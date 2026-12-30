import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import SantaHat from '../../shared/christmas/SantaHat';
import RoadScene, { Lamp } from './RoadScene';

const ARROW_WIDTH = 540;
const ARROW_DELAY = 960;
const FIRST_ARROW = 1440;
// Two arrows fit at full size; a third one needs smaller boards above the road.
const FULL = { top: 272, step: 138, height: 120, name: 32, reason: 15, gap: 12, pint: 50 };
const SMALL = { top: 264, step: 98, height: 88, name: 24, reason: 13, gap: 9, pint: 36 };
const TEAM_COLORS = { team1: '#B3261E', team2: '#117A74', team3: '#1F63C2' };
const EASE_IN = Easing.bezier(0.42, 0, 1, 1);
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);

// Largest font size, up to `max`, at which the pixel font still fits on one line.
const fitText = (text, max, width) => Math.min(max, width / (String(text).length * 0.92));

const Pint = ({ width }) => (
  <Svg width={width} height={width * 1.25} viewBox="0 0 80 100">
    <Path d="M58 38 H70 Q76 38 76 45 V66 Q76 73 70 73 H57" fill="none" stroke="#111111" strokeWidth="13" />
    <Path d="M58 38 H70 Q76 38 76 45 V66 Q76 73 70 73 H57" fill="none" stroke="#DCEBF5" strokeWidth="5" />
    <Path d="M8 20 H60 L56 95 H12 Z" fill="#F5A623" stroke="#111111" strokeWidth="5" strokeLinejoin="round" />
    <Path d="M20 42 L22 84 M34 42 V84 M48 42 L46 84" fill="none" stroke="#FFD36B" strokeWidth="5" />
    <Path d="M6 32 Q2 18 14 18 Q16 6 28 10 Q36 2 44 10 Q56 6 57 18 Q68 20 62 32 Q56 38 50 33 Q46 44 38 34 Q26 40 22 33 Q12 40 6 32 Z" fill="#FFFFFF" stroke="#111111" strokeWidth="5" strokeLinejoin="round" />
  </Svg>
);

const Arrow = ({ drink, pointsRight, size }) => {
  const { height } = size;
  const right = ARROW_WIDTH - 5;
  const bottom = height - 5;
  const pints = drink.sips > 3 ? 1 : drink.sips;
  const countWidth = drink.sips > 3 ? size.name * 2.4 : 0;
  const textWidth = ARROW_WIDTH - 96 - 16 - countWidth - pints * (size.pint + 4);

  return (
    <>
      <Svg width={ARROW_WIDTH} height={height} viewBox={`0 0 ${ARROW_WIDTH} ${height}`} style={styles.arrowShape}>
        <G transform={pointsRight ? `translate(${ARROW_WIDTH} 0) scale(-1 1)` : undefined}>
          <Path
            d={`M46 5 H${right - 9} Q${right} 5 ${right} 14 V${bottom - 9} Q${right} ${bottom} ${right - 9} ${bottom} H46 L6 ${height / 2} Z`}
            fill="#FFF1CD" stroke="#111111" strokeWidth="6" strokeLinejoin="round"
          />
          <Path
            d={`M51 15 H${right - 10} V${bottom - 10} H51 L20 ${height / 2} Z`}
            fill="none" stroke={TEAM_COLORS[drink.teamId] || '#2C3E50'} strokeWidth="5" strokeLinejoin="round"
          />
        </G>
      </Svg>
      <View style={[styles.arrowContent, pointsRight ? styles.contentRight : styles.contentLeft]}>
        <View style={{ width: textWidth, gap: size.gap }}>
          <Text numberOfLines={1} style={[styles.name, { fontSize: fitText(drink.name, size.name, textWidth), lineHeight: size.name }]}>
            {drink.name.toUpperCase()}
          </Text>
          <Text numberOfLines={1} style={[styles.reason, { fontSize: fitText(drink.reason, size.reason, textWidth), lineHeight: size.reason }]}>
            {drink.reason}
          </Text>
        </View>
        <View style={styles.pints}>
          {countWidth ? <Text style={[styles.name, { fontSize: size.name }]}>{`${drink.sips}×`}</Text> : null}
          {Array.from({ length: pints }, (_, index) => <Pint key={index} width={size.pint} />)}
        </View>
      </View>
    </>
  );
};

/** Host screen, end of a challenge: the verdict on a road sign, with one arrow per person or team that drinks. */
export default function ResultSign({ drinks, eyebrow, success, vehicleImage }) {
  // One clock in milliseconds; every movement below reads its own part of it.
  const clock = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const end = FIRST_ARROW + ARROW_DELAY * 3;
    const entrance = Animated.timing(clock, {
      toValue: end, duration: end, easing: Easing.linear, useNativeDriver: false,
    });
    entrance.start();
    return () => entrance.stop();
  }, [clock]);

  const during = (inputRange, outputRange, easing) => (
    clock.interpolate({ inputRange, outputRange, easing, extrapolate: 'clamp' })
  );
  const arrows = drinks.length ? drinks : [{ key: 'none', name: 'Niemand', reason: 'hoeft te drinken', sips: 0 }];
  const size = arrows.length > 2 ? SMALL : FULL;

  return (
    <RoadScene vehicleImage={vehicleImage}>
      <Animated.View
        style={[styles.sign, { transform: [{ translateY: during([0, 560, 800, 1040], [-700, 0, -24, 0], EASE_IN) }] }]}
      >
        <View style={[styles.pole, { left: 886 }]} />
        <View style={[styles.pole, { left: 944 }]} />
        <Lamp style={{ left: 690, top: 18 }} />
        <Lamp startsOff style={{ left: 1120, top: 18 }} />
        <View style={[styles.board, !success && styles.boardFailed]}>
          <View style={styles.inner}>
            <Text numberOfLines={1} style={[styles.eyebrow, { fontSize: fitText(eyebrow, 18, 560) }]}>{eyebrow.toUpperCase()}</Text>
            <Text style={styles.verdict}>{success ? 'GELUKT!' : 'MISLUKT!'}</Text>
          </View>
        </View>
        <SantaHat width={116} rotate={-18} style={styles.hat} />
      </Animated.View>
      {arrows.map((drink, index) => {
        const start = FIRST_ARROW + index * ARROW_DELAY;
        const pointsRight = index % 2 === 1;
        return (
          <Animated.View
            key={drink.key}
            style={[styles.arrow, {
              left: pointsRight ? 690 : 640,
              top: size.top + index * size.step,
              height: size.height,
              transform: [{ translateX: during([start, start + 560, start + 800], [900, -14, 0], EASE_OUT) }],
            }]}
          >
            <Arrow drink={drink} pointsRight={pointsRight} size={size} />
          </Animated.View>
        );
      })}
    </RoadScene>
  );
}

const styles = StyleSheet.create({
  sign: { ...StyleSheet.absoluteFillObject },
  pole: { position: 'absolute', top: 200, width: 26, height: 362, backgroundColor: '#8A8F96', borderColor: '#111111', borderWidth: 4 },
  board: { position: 'absolute', left: 620, top: 50, width: 620, height: 200, padding: 12, backgroundColor: '#117A74', borderColor: '#111111', borderWidth: 5, borderRadius: 28 },
  boardFailed: { backgroundColor: '#B3261E' },
  inner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, borderColor: '#FFFFFF', borderWidth: 5, borderRadius: 16 },
  eyebrow: { fontFamily: 'dogicapixelbold', lineHeight: 18, color: '#FFFFFF' },
  verdict: { fontFamily: 'dogicapixelbold', fontSize: 70, lineHeight: 70, color: '#FFFFFF' },
  hat: { left: 566, top: 2 },
  arrow: { position: 'absolute', width: ARROW_WIDTH },
  arrowShape: { position: 'absolute', left: 0, top: 0 },
  arrowContent: { ...StyleSheet.absoluteFillObject, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  contentLeft: { paddingLeft: 62, paddingRight: 34 },
  contentRight: { paddingLeft: 34, paddingRight: 62 },
  name: { fontFamily: 'dogicapixelbold', color: '#111111' },
  reason: { fontFamily: 'dogicapixel', color: '#2C3E50' },
  pints: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
