import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from '../../shared/i18n/useTranslation';

const SPARKS = Array.from({ length: 24 }, (_, index) => ({
  x: 12 + (index * 37) % 76,
  y: 12 + (index * 19) % 36,
  color: ['#E7B44C', '#1BA39C', '#FAF3E0', '#D97B66'][index % 4],
  angle: index * 2.4,
}));
const BASE_HEIGHT = 196;

/** Calm Touring-Club styled gate animation matching the app's muted palette. */
export default function MinotaurEscapeScene({ pieces = [], escaped = false, compact = false, onComplete }) {
  const { t } = useTranslation();
  const clock = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  const [width, setWidth] = useState(480);
  const completion = useRef(onComplete);
  completion.current = onComplete;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => { if (mounted) setReduceMotion(Boolean(value)); })
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    clock.setValue(0);
    if (!escaped) return undefined;
    if (reduceMotion) {
      clock.setValue(1);
      completion.current?.();
      return undefined;
    }
    const animation = Animated.timing(clock, {
      toValue: 1,
      duration: 3200,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start(({ finished }) => { if (finished) completion.current?.(); });
    return () => animation.stop();
  }, [clock, escaped, reduceMotion]);

  const during = (inputRange, outputRange) => clock.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  const height = compact ? 104 : BASE_HEIGHT;
  const stageScale = compact ? height / BASE_HEIGHT : 1;
  const accessibilityLabel = !escaped
    ? t('hud.finale.sceneClosedA11y')
    : pieces.length > 0
      ? t('hud.finale.sceneEscapedA11y')
      : t('hud.finale.sceneFinishedEmptyA11y');

  return (
    <View
      style={[styles.scene, { height }]}
      onLayout={(event) => {
        const nextWidth = event.nativeEvent.layout.width;
        if (nextWidth > 0) setWidth(nextWidth);
      }}
      accessibilityLabel={accessibilityLabel}
    >
      <View
        style={[
          styles.stage,
          compact && {
            width: width / stageScale,
            transform: [{ scale: stageScale }],
          },
        ]}
      >
        {SPARKS.slice(0, 12).map((spark, index) => (
          <View
            key={`star${index}`}
            style={[styles.star, { left: `${spark.x}%`, top: `${spark.y}%`, opacity: 0.25 + (index % 3) * 0.18 }]}
          />
        ))}
        <View style={styles.moon} />
        <View style={styles.acropolis}>
          <View style={styles.templeRoof} />
          <View style={styles.templeColumns}>
            {[0, 1, 2, 3, 4].map((id) => <View key={id} style={styles.templeColumn} />)}
          </View>
        </View>
        <View style={styles.horizon} />
        <View style={styles.road} />
        <View style={styles.roadDash} />
        <View style={styles.gateGlow} />
        <View style={styles.gate}>
          <View style={styles.lintel}><View style={styles.greekKey} /></View>
          <View style={[styles.column, { left: -10 }]} />
          <View style={[styles.column, { right: -10 }]} />
          <View style={styles.doorway}>
            <Animated.View style={[styles.door, { left: 0, transform: [{ translateX: during([0, 0.35, 1], [0, -78, -78]) }] }]}>
              <View style={styles.doorMedallion} />
            </Animated.View>
            <Animated.View style={[styles.door, { right: 0, transform: [{ translateX: during([0, 0.35, 1], [0, 78, 78]) }] }]}>
              <View style={styles.doorMedallion} />
            </Animated.View>
          </View>
        </View>
        {[0, 1].map((side) => (
          <View key={side} style={[styles.torch, { left: side ? '76%' : '22%' }]}>
            <View style={styles.flame} />
          </View>
        ))}
        {escaped && pieces.map((piece, index) => {
          const stageWidth = compact ? width / stageScale : width;
          const lane = (index - (pieces.length - 1) / 2) * Math.min(104, stageWidth / 3.2);
          const offset = Math.min(index * 0.06, 0.12);
          return (
            <Animated.View
              key={piece.id}
              style={[
                styles.car,
                {
                  left: stageWidth / 2 - 74,
                  opacity: during([0, 0.22 + offset, 0.3 + offset, 1], [0, 0, 1, 1]),
                  transform: [
                    { translateY: during([0, 0.26 + offset, 0.85 + offset, 1], [-58, -58, 6, 6]) },
                    { translateX: during([0, 0.26 + offset, 0.85 + offset, 1], [0, 0, lane, lane]) },
                    { scale: during([0, 0.26 + offset, 0.85 + offset, 1], [0.14, 0.14, 0.86, 0.86]) },
                  ],
                },
              ]}
            >
              <View style={styles.carShadow} />
              <Image source={piece.model?.image} resizeMode="contain" style={styles.carImage} />
            </Animated.View>
          );
        })}
        {escaped && SPARKS.map((spark, index) => (
          <Animated.View
            key={index}
            style={[
              styles.spark,
              {
                backgroundColor: spark.color,
                left: `${spark.x}%`,
                top: `${spark.y}%`,
                opacity: during([0, 0.38, 0.56, 0.85, 1], [0, 0, 0.9, 0.9, 0.45]),
                transform: [
                  { translateX: during([0, 0.38, 1], [0, 0, Math.cos(spark.angle) * 50]) },
                  { translateY: during([0, 0.38, 1], [0, 0, Math.sin(spark.angle) * 40 + 26]) },
                  { rotate: `${index * 29}deg` },
                ],
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const SLATE = '#1B2836';

const styles = StyleSheet.create({
  scene: {
    width: '100%',
    height: BASE_HEIGHT,
    overflow: 'hidden',
    backgroundColor: '#223144',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#2C3E50',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: { width: '100%', height: BASE_HEIGHT },
  star: { position: 'absolute', width: 2.5, height: 2.5, borderRadius: 1.5, backgroundColor: '#FAF3E0' },
  moon: {
    position: 'absolute',
    right: '14%',
    top: 16,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F3E5C2',
    opacity: 0.9,
  },
  acropolis: { position: 'absolute', left: '10%', top: 38, width: 82, opacity: 0.35 },
  templeRoof: {
    height: 0,
    borderLeftWidth: 41,
    borderRightWidth: 41,
    borderBottomWidth: 14,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#D8CCB2',
  },
  templeColumns: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderTopWidth: 3.5,
    borderBottomWidth: 3.5,
    borderColor: '#D8CCB2',
  },
  templeColumn: { width: 7, height: 20, backgroundColor: '#D8CCB2' },
  horizon: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 48,
    backgroundColor: '#2E4352',
    borderTopWidth: 2,
    borderColor: SLATE,
  },
  road: {
    position: 'absolute',
    bottom: -175,
    left: '23%',
    width: '54%',
    height: 245,
    backgroundColor: '#3B4652',
    transform: [{ rotate: '45deg' }],
    borderWidth: 2,
    borderColor: SLATE,
  },
  roadDash: {
    position: 'absolute',
    bottom: 10,
    left: '50%',
    marginLeft: -3,
    width: 6,
    height: 22,
    borderRadius: 2,
    backgroundColor: '#E8DCC2',
    opacity: 0.75,
  },
  gateGlow: {
    position: 'absolute',
    top: 38,
    left: '36%',
    width: '28%',
    height: 126,
    backgroundColor: '#E7B44C',
    opacity: 0.14,
    borderRadius: 64,
  },
  gate: { position: 'absolute', top: 34, left: '50%', marginLeft: -76, width: 152, height: 120 },
  lintel: {
    position: 'absolute',
    top: -10,
    left: -20,
    width: 192,
    height: 24,
    borderWidth: 2,
    borderColor: SLATE,
    borderRadius: 5,
    backgroundColor: '#C8B085',
    zIndex: 3,
    justifyContent: 'center',
  },
  greekKey: { marginHorizontal: 10, borderWidth: 1.5, borderColor: '#5B4930', height: 8, borderRadius: 2 },
  column: {
    position: 'absolute',
    top: 10,
    bottom: 0,
    width: 22,
    backgroundColor: '#E4D8BE',
    borderWidth: 2,
    borderColor: SLATE,
    zIndex: 3,
  },
  doorway: {
    position: 'absolute',
    top: 14,
    left: 11,
    right: 11,
    bottom: 0,
    backgroundColor: '#E7C883',
    borderWidth: 2,
    borderColor: SLATE,
    overflow: 'hidden',
  },
  door: {
    position: 'absolute',
    width: '50%',
    height: '100%',
    backgroundColor: '#6B4F37',
    borderWidth: 2,
    borderColor: SLATE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doorMedallion: {
    width: 18,
    height: 30,
    backgroundColor: '#B89457',
    borderWidth: 1.5,
    borderColor: SLATE,
    transform: [{ rotate: '45deg' }],
  },
  torch: {
    position: 'absolute',
    top: 102,
    width: 6,
    height: 30,
    backgroundColor: '#7C6245',
    borderWidth: 1.5,
    borderColor: SLATE,
  },
  flame: {
    position: 'absolute',
    top: -13,
    left: -4.5,
    width: 12,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#E7B44C',
    borderWidth: 1.5,
    borderColor: '#C46841',
  },
  car: { position: 'absolute', top: 90, width: 148, height: 96, zIndex: 5 },
  carImage: { width: '100%', height: '100%' },
  carShadow: {
    position: 'absolute',
    bottom: 4,
    left: 18,
    right: 18,
    height: 12,
    borderRadius: 60,
    backgroundColor: 'rgba(17, 25, 38, 0.45)',
  },
  spark: { position: 'absolute', width: 4, height: 8, borderRadius: 2, zIndex: 6 },
});
