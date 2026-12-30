import { memo, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { CHRISTMAS_ENABLED } from './christmas';

// A few drifting layers instead of one animation per flake keeps this cheap over the 3D board.
const LAYERS = [
  { count: 14, size: 3, opacity: 0.55, duration: 26000 },
  { count: 10, size: 4, opacity: 0.7, duration: 19000 },
  { count: 7, size: 6, opacity: 0.85, duration: 14000 },
];

function SnowLayer({ layer, seed, width, height, color, animate }) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!animate) return undefined;
    progress.setValue(0);
    const loop = Animated.loop(Animated.timing(progress, {
      toValue: 1,
      duration: layer.duration,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
    }));
    loop.start();
    return () => loop.stop();
  }, [animate, layer.duration, progress]);

  const flakes = Array.from({ length: layer.count }, (_, index) => ({
    left: (index * 173 + seed * 97) % width,
    top: (index * 97 + index * index * 31 + seed * 61) % height,
  }));
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [0, height] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY }] }]}>
      {/* The second copy sits one screen higher so the loop has no visible seam. */}
      {[0, -height].map((offset) => flakes.map((flake, index) => (
        <View
          key={`${offset}-${index}`}
          style={{
            position: 'absolute',
            left: flake.left,
            top: flake.top + offset,
            width: layer.size,
            height: layer.size,
            borderRadius: layer.size / 2,
            backgroundColor: color,
            opacity: layer.opacity,
          }}
        />
      )))}
    </Animated.View>
  );
}

function Snowfall({ color = '#FFFFFF' }) {
  const [size, setSize] = useState(null);
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (active) setAnimate(!reduced);
    });
    return () => { active = false; };
  }, []);

  if (!CHRISTMAS_ENABLED) return null;

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.clip]}
      onLayout={({ nativeEvent: { layout } }) => setSize(layout)}
    >
      {size?.width && size?.height ? LAYERS.map((layer, index) => (
        <SnowLayer
          key={layer.duration}
          layer={layer}
          seed={index + 1}
          width={size.width}
          height={size.height}
          color={color}
          animate={animate}
        />
      )) : null}
    </View>
  );
}

const styles = StyleSheet.create({ clip: { overflow: 'hidden' } });

export default memo(Snowfall);
