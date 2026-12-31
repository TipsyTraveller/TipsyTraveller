import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Path } from 'react-native-svg';
import SantaHat from '../../shared/christmas/SantaHat';
import { useTranslation } from '../../shared/i18n/useTranslation';
import { fitText, LINE_HEIGHT } from '../fitText';
import useAutoAdvance from '../hooks/useAutoAdvance';
import RoadScene, { Lamp } from './RoadScene';

const ARROW_WIDTH = 540;
const ARROW_DELAY = 960;
const FIRST_ARROW = 1440;
// Two arrows fit at full size; a third one needs smaller boards above the road.
const FULL = { top: 272, step: 138, height: 120, name: 30, nameBox: 36, reason: 16, reasonBox: 39, gap: 3, pint: 50 };
const SMALL = { top: 264, step: 97, height: 92, name: 20, nameBox: 24, reason: 12, reasonBox: 29, gap: 1, pint: 36 };
// Dividing sips by temperature can give every player an arrow.
const getArrowSize = (count) => {
  if (count <= 2) return FULL;
  if (count === 3) return SMALL;
  const scaled = Object.entries(SMALL).map(([key, value]) => [key, (value * 3) / count]);
  return { ...Object.fromEntries(scaled), top: SMALL.top };
};
const TEAM_COLORS = { team1: '#B3261E', team2: '#117A74', team3: '#1F63C2' };
const EASE_IN = Easing.bezier(0.42, 0, 1, 1);
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);

const FittedText = ({ children, style, ...box }) => {
  const { text, lines, fontSize } = fitText(children, box);
  return (
    <Text allowFontScaling={false} numberOfLines={lines} style={[style, { fontSize, lineHeight: fontSize * LINE_HEIGHT }]}>
      {text}
    </Text>
  );
};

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
          <FittedText max={size.name} width={textWidth} height={size.nameBox} style={styles.name}>
            {drink.name.toUpperCase()}
          </FittedText>
          <FittedText max={size.reason} width={textWidth} height={size.reasonBox} style={styles.reason}>
            {drink.reason}
          </FittedText>
        </View>
        <View style={styles.pints}>
          {countWidth ? <Text style={[styles.name, { fontSize: size.name }]}>{`${drink.sips}×`}</Text> : null}
          {Array.from({ length: pints }, (_, index) => <Pint key={index} width={size.pint} />)}
        </View>
      </View>
    </>
  );
};

/**
 * End of a challenge: the verdict on a road sign, with one arrow per penalty or bet.
 * The device that controls the turn passes `onNext` and gets the Next Turn button.
 */
export default function ResultSign({
  autoAdvanceAt, detail, drinks, eyebrow, getNow, onCancelAutoAdvance, onNext, success, vehicleImage, verdict,
}) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  // One clock in milliseconds; every movement below reads its own part of it.
  const clock = useRef(new Animated.Value(0)).current;
  const arrowCount = Math.max(3, drinks.length);
  const autoAdvanceSeconds = useAutoAdvance({ resultAt: autoAdvanceAt, getNow, onComplete: onNext });

  useEffect(() => {
    const end = FIRST_ARROW + ARROW_DELAY * arrowCount;
    const entrance = Animated.timing(clock, {
      toValue: end, duration: end, easing: Easing.linear, useNativeDriver: false,
    });
    entrance.start();
    return () => entrance.stop();
  }, [arrowCount, clock]);

  const during = (inputRange, outputRange, easing) => (
    clock.interpolate({ inputRange, outputRange, easing, extrapolate: 'clamp' })
  );
  const arrows = drinks.length ? drinks : [{ key: 'none', name: t('hud.result.nobody'), reason: t('hud.result.nobodyReason'), sips: 0 }];
  const size = getArrowSize(arrows.length);

  return (
    <>
    <RoadScene
      vehicleImage={vehicleImage}
      vehicleStyle={{ transform: [{ translateX: during([0, 1040, 1320], [-1100, 14, 0], EASE_OUT) }] }}
    >
      <Animated.View
        style={[styles.sign, { transform: [{ translateY: during([0, 560, 800, 1040], [-700, 0, -24, 0], EASE_IN) }] }]}
      >
        <View style={[styles.pole, { left: 886 }]} />
        <View style={[styles.pole, { left: 944 }]} />
        <Lamp style={{ left: 690, top: 18 }} />
        <Lamp startsOff style={{ left: 1120, top: 18 }} />
        <View style={[styles.board, !success && styles.boardFailed]}>
          <View style={styles.inner}>
            <FittedText max={18} width={560} style={styles.eyebrow}>{eyebrow.toUpperCase()}</FittedText>
            <FittedText max={detail ? 62 : 70} width={560} style={styles.verdict}>{verdict.toUpperCase()}</FittedText>
            {detail ? <FittedText max={17} width={560} height={24} style={styles.eyebrow}>{detail}</FittedText> : null}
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
    {onNext ? (
      <View style={[styles.actions, { right: insets.right + 20, bottom: insets.bottom + 16 }]}>
        {autoAdvanceSeconds !== null ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('challenge.card.cancelAutoAdvanceLabel')}
            onPress={onCancelAutoAdvance}
            style={({ pressed }) => [styles.cancel, pressed && styles.nextPressed]}
          >
            <Text allowFontScaling={false} style={styles.cancelText}>
              {t('challenge.card.nextTurnIn', { seconds: autoAdvanceSeconds })} · {t('challenge.card.cancel')}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={onNext}
          style={({ pressed }) => [styles.next, pressed && styles.nextPressed]}
        >
          <Text allowFontScaling={false} style={styles.nextText}>{t('hud.result.nextTurn')}</Text>
        </Pressable>
      </View>
    ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  sign: { ...StyleSheet.absoluteFill },
  pole: { position: 'absolute', top: 200, width: 26, height: 362, backgroundColor: '#8A8F96', borderColor: '#111111', borderWidth: 4 },
  board: { position: 'absolute', left: 620, top: 50, width: 620, height: 200, padding: 12, backgroundColor: '#117A74', borderColor: '#111111', borderWidth: 5, borderRadius: 28 },
  boardFailed: { backgroundColor: '#B3261E' },
  inner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, borderColor: '#FFFFFF', borderWidth: 5, borderRadius: 16 },
  eyebrow: { fontFamily: 'dogicapixelbold', textAlign: 'center', color: '#FFFFFF' },
  verdict: { fontFamily: 'dogicapixelbold', textAlign: 'center', color: '#FFFFFF' },
  hat: { left: 566, top: 2 },
  arrow: { position: 'absolute', width: ARROW_WIDTH },
  arrowShape: { position: 'absolute', left: 0, top: 0 },
  arrowContent: { ...StyleSheet.absoluteFill, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  contentLeft: { paddingLeft: 62, paddingRight: 34 },
  contentRight: { paddingLeft: 34, paddingRight: 62 },
  name: { fontFamily: 'dogicapixelbold', color: '#111111' },
  reason: { fontFamily: 'dogicapixel', color: '#2C3E50' },
  pints: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  // Above the road scene, which ignores touches.
  actions: { position: 'absolute', zIndex: 860, elevation: 86, alignItems: 'flex-end', gap: 6 },
  cancel: { padding: 10, backgroundColor: '#FFF1CD', borderColor: '#111111', borderWidth: 3, borderBottomWidth: 7, borderRadius: 12 },
  cancelText: { fontFamily: 'dogicapixelbold', fontSize: 10, color: '#111111' },
  next: { paddingVertical: 14, paddingHorizontal: 22, backgroundColor: '#1BA39C', borderColor: '#111111', borderWidth: 3, borderBottomWidth: 7, borderRadius: 12 },
  nextPressed: { borderBottomWidth: 3, transform: [{ translateY: 3 }] },
  nextText: { fontFamily: 'dogicapixelbold', fontSize: 14, color: '#FFFFFF' },
});
