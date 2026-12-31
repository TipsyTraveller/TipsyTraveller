import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from '../../shared/i18n/useTranslation';

const SPARKS = Array.from({ length: 28 }, (_, index) => ({
  x: 12 + (index * 37) % 76,
  y: 12 + (index * 19) % 36,
  color: ['#ffcc77', '#77e2d4', '#fff4d3', '#f59378'][index % 4],
  angle: index * 2.4,
}));
const BASE_HEIGHT = 245;

/** Lightweight stage animation using the same vehicle artwork as the podium. */
export default function MinotaurEscapeScene({ pieces = [], escaped = false, compact = false, onComplete }) {
  const { t } = useTranslation();
  const clock = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  const [width, setWidth] = useState(600);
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
      duration: 3600,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start(({ finished }) => { if (finished) completion.current?.(); });
    return () => animation.stop();
  }, [clock, escaped, reduceMotion]);

  const during = (inputRange, outputRange) => clock.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  const height = compact ? 168 : BASE_HEIGHT;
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
        {SPARKS.slice(0, 15).map((spark, index) => (
          <View
            key={`star${index}`}
            style={[styles.star, { left: `${spark.x}%`, top: `${spark.y}%`, opacity: 0.25 + (index % 3) * 0.2 }]}
          />
        ))}
        <View style={styles.moon} />
        <View style={styles.acropolis}>
          <View style={styles.templeRoof} />
          <View style={styles.templeColumns}>
            {[0, 1, 2, 3, 4].map((id) => <View key={id} style={styles.templeColumn} />)}
          </View>
        </View>
        <View style={styles.road} />
        <View style={styles.gateGlow} />
        <View style={styles.gate}>
          <View style={styles.lintel}><View style={styles.greekKey} /></View>
          <View style={[styles.column, { left: -12 }]} />
          <View style={[styles.column, { right: -12 }]} />
          <View style={styles.doorway}>
            <Animated.View style={[styles.door, { left: 0, transform: [{ translateX: during([0, 0.35, 1], [0, -85, -85]) }] }]}>
              <View style={styles.doorMedallion} />
            </Animated.View>
            <Animated.View style={[styles.door, { right: 0, transform: [{ translateX: during([0, 0.35, 1], [0, 85, 85]) }] }]}>
              <View style={styles.doorMedallion} />
            </Animated.View>
          </View>
        </View>
        {[0, 1].map((side) => (
          <View key={side} style={[styles.torch, { left: side ? '77%' : '21%' }]}>
            <View style={styles.flame} />
          </View>
        ))}
        {escaped && pieces.map((piece, index) => {
          const stageWidth = compact ? width / stageScale : width;
          const lane = (index - (pieces.length - 1) / 2) * Math.min(115, stageWidth / 3.2);
          const offset = Math.min(index * 0.06, 0.12);
          return (
            <Animated.View
              key={piece.id}
              style={[
                styles.car,
                {
                  left: stageWidth / 2 - 85,
                  opacity: during([0, 0.22 + offset, 0.3 + offset, 1], [0, 0, 1, 1]),
                  transform: [
                    { translateY: during([0, 0.26 + offset, 0.85 + offset, 1], [-70, -70, 8, 8]) },
                    { translateX: during([0, 0.26 + offset, 0.85 + offset, 1], [0, 0, lane, lane]) },
                    { scale: during([0, 0.26 + offset, 0.85 + offset, 1], [0.12, 0.12, 0.9, 0.9]) },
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
                opacity: during([0, 0.4, 0.58, 0.85, 1], [0, 0, 1, 1, 0.6]),
                transform: [
                  { translateX: during([0, 0.4, 1], [0, 0, Math.cos(spark.angle) * 55]) },
                  { translateY: during([0, 0.4, 1], [0, 0, Math.sin(spark.angle) * 45 + 30]) },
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

const styles = StyleSheet.create({
  scene: { width: '100%', height: BASE_HEIGHT, overflow: 'hidden', backgroundColor: '#0a1724', borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stage: { width: '100%', height: BASE_HEIGHT },
  star: { position: 'absolute', width: 2, height: 2, borderRadius: 1, backgroundColor: '#fff3d4' },
  moon: { position: 'absolute', right: '16%', top: 24, width: 35, height: 35, borderRadius: 18, backgroundColor: '#f4ddb0', opacity: 0.85 },
  acropolis: { position: 'absolute', left: '12%', top: 54, width: 94, opacity: 0.32 },
  templeRoof: { height: 0, borderLeftWidth: 47, borderRightWidth: 47, borderBottomWidth: 16, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#e8b966' },
  templeColumns: { flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 5, borderBottomWidth: 5, borderColor: '#e8b966' },
  templeColumn: { width: 8, height: 25, backgroundColor: '#e8b966' },
  road: { position: 'absolute', bottom: -180, left: '20%', width: '60%', height: 300, backgroundColor: '#21313a', transform: [{ rotate: '45deg' }], borderWidth: 1, borderColor: '#45616a' },
  gateGlow: { position: 'absolute', top: 66, left: '35%', width: '30%', height: 160, backgroundColor: '#e7aa3c', opacity: 0.12, borderRadius: 80 },
  gate: { position: 'absolute', top: 55, left: '50%', marginLeft: -88, width: 176, height: 144 },
  lintel: { position: 'absolute', top: -12, left: -26, width: 228, height: 28, borderTopWidth: 4, borderBottomWidth: 4, borderColor: '#edc984', backgroundColor: '#a77c43', zIndex: 3 },
  greekKey: { marginHorizontal: 10, marginTop: 4, borderWidth: 2, borderColor: '#574427', height: 11 },
  column: { position: 'absolute', top: 10, bottom: 0, width: 25, backgroundColor: '#b99762', borderLeftWidth: 5, borderRightWidth: 5, borderColor: '#ddbd83', zIndex: 3 },
  doorway: { position: 'absolute', top: 16, left: 13, right: 13, bottom: 0, backgroundColor: '#efcf80', overflow: 'hidden' },
  door: { position: 'absolute', width: '50%', height: '100%', backgroundColor: '#533e2a', borderWidth: 3, borderColor: '#b89353', alignItems: 'center', justifyContent: 'center' },
  doorMedallion: { width: 26, height: 44, borderWidth: 3, borderColor: '#a98444', transform: [{ rotate: '45deg' }] },
  torch: { position: 'absolute', top: 131, width: 5, height: 34, backgroundColor: '#856d46' },
  flame: { position: 'absolute', top: -15, left: -5, width: 15, height: 23, borderRadius: 10, backgroundColor: '#ffcb68', borderWidth: 3, borderColor: '#e78940' },
  car: { position: 'absolute', top: 121, width: 170, height: 110, zIndex: 5 },
  carImage: { width: '100%', height: '100%' },
  carShadow: { position: 'absolute', bottom: 3, left: 20, right: 20, height: 15, borderRadius: 70, backgroundColor: '#0009' },
  spark: { position: 'absolute', width: 3, height: 9, borderRadius: 2, zIndex: 6 },
});
