import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';

const SPARKS = Array.from({ length: 28 }, (_, index) => ({
  x: 12 + (index * 37) % 76,
  y: 12 + (index * 19) % 36,
  color: ['#ffcc77', '#77e2d4', '#fff4d3', '#f59378'][index % 4],
  angle: index * 2.4,
}));

/** Lightweight stage animation using the same vehicle artwork as the podium. */
export default function MinotaurEscapeScene({ pieces, escaped = false, onComplete }) {
  const clock = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  const [width, setWidth] = useState(600);
  const completion = useRef(onComplete);
  completion.current = onComplete;
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (mounted) setReduceMotion(value); });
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
    const animation = Animated.timing(clock, { toValue: 1, duration: 3600, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' });
    animation.start(({ finished }) => { if (finished) completion.current?.(); });
    return () => animation.stop();
  }, [clock, escaped, reduceMotion]);
  const during = (inputRange, outputRange) => clock.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  return <View style={styles.scene} onLayout={(event) => setWidth(event.nativeEvent.layout.width)} accessibilityLabel={escaped ? 'De poort gaat open. Jullie voertuigen rijden Athene binnen onder het vuurwerk.' : 'De bronzen poort van het labyrint onder de sterrenhemel.'}>
    {SPARKS.slice(0, 15).map((spark, index) => <View key={`star${index}`} style={[styles.star, { left: `${spark.x}%`, top: `${spark.y}%`, opacity: .25 + (index % 3) * .2 }]} />)}
    <View style={styles.moon} />
    <View style={styles.acropolis}><View style={styles.templeRoof} /><View style={styles.templeColumns}>{[0, 1, 2, 3, 4].map((id) => <View key={id} style={styles.templeColumn} />)}</View></View>
    <View style={styles.road} />
    <View style={styles.gateGlow} />
    <View style={styles.gate}>
      <View style={styles.lintel}><View style={styles.greekKey} /></View>
      <View style={[styles.column, { left: -12 }]} />
      <View style={[styles.column, { right: -12 }]} />
      <View style={styles.doorway}>
        <Animated.View style={[styles.door, { left: 0, transform: [{ translateX: during([0, .35, 1], [0, -85, -85]) }] }]}><View style={styles.doorMedallion} /></Animated.View>
        <Animated.View style={[styles.door, { right: 0, transform: [{ translateX: during([0, .35, 1], [0, 85, 85]) }] }]}><View style={styles.doorMedallion} /></Animated.View>
      </View>
    </View>
    {[0, 1].map((side) => <View key={side} style={[styles.torch, { left: side ? '77%' : '21%' }]}><View style={styles.flame} /></View>)}
    {escaped && pieces.map((piece, index) => {
      const lane = (index - (pieces.length - 1) / 2) * Math.min(115, width / 3.2);
      const offset = index * .06;
      return <Animated.View key={piece.id} style={[styles.car, { left: width / 2 - 85, opacity: during([0, .22 + offset, .3 + offset, 1], [0, 0, 1, 1]), transform: [
        { translateY: during([0, .26 + offset, .85 + offset, 1], [-70, -70, 8, 8]) },
        { translateX: during([0, .26 + offset, .85 + offset, 1], [0, 0, lane, lane]) },
        { scale: during([0, .26 + offset, .85 + offset, 1], [.12, .12, .9, .9]) },
      ] }]}><View style={styles.carShadow} /><Image source={piece.model?.image} resizeMode="contain" style={styles.carImage} /></Animated.View>;
    })}
    {escaped && SPARKS.map((spark, index) => <Animated.View key={index} style={[styles.spark, { backgroundColor: spark.color, left: `${spark.x}%`, top: `${spark.y}%`, opacity: during([0, .4, .58, .85, 1], [0, 0, 1, 1, .6]), transform: [
      { translateX: during([0, .4, 1], [0, 0, Math.cos(spark.angle) * 55]) },
      { translateY: during([0, .4, 1], [0, 0, Math.sin(spark.angle) * 45 + 30]) },
      { rotate: `${index * 29}deg` },
    ] }]} />)}
  </View>;
}
const styles = StyleSheet.create({
  scene: { width: '100%', height: 245, overflow: 'hidden', backgroundColor: '#0a1724', borderRadius: 16 },
  star: { position: 'absolute', width: 2, height: 2, borderRadius: 1, backgroundColor: '#fff3d4' },
  moon: { position: 'absolute', right: '16%', top: 24, width: 35, height: 35, borderRadius: 18, backgroundColor: '#f4ddb0', opacity: .85 },
  acropolis: { position: 'absolute', left: '12%', top: 54, width: 94, opacity: .32 },
  templeRoof: { height: 0, borderLeftWidth: 47, borderRightWidth: 47, borderBottomWidth: 16, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#e8b966' },
  templeColumns: { flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 5, borderBottomWidth: 5, borderColor: '#e8b966' },
  templeColumn: { width: 8, height: 25, backgroundColor: '#e8b966' },
  road: { position: 'absolute', bottom: -180, left: '20%', width: '60%', height: 300, backgroundColor: '#21313a', transform: [{ rotate: '45deg' }], borderWidth: 1, borderColor: '#45616a' },
  gateGlow: { position: 'absolute', top: 66, left: '35%', width: '30%', height: 160, backgroundColor: '#e7aa3c', opacity: .12, borderRadius: 80 },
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
  carImage: { width: '100%', height: '100%' }, carShadow: { position: 'absolute', bottom: 3, left: 20, right: 20, height: 15, borderRadius: 70, backgroundColor: '#0009' },
  spark: { position: 'absolute', width: 3, height: 9, borderRadius: 2, zIndex: 6 },
});
