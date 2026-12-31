import { useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Snowfall from '../../shared/christmas/Snowfall';
import { useTranslation } from '../../shared/i18n/useTranslation';
import FullscreenButton from '../../Tv/FullscreenButton';
import { ROUTE_FLIGHT_SECONDS } from '../constants/camera';
import { TOURING_CREAM, TOURING_NAVY, TOURING_TEAL } from '../constants/touringPalette';

const RULE_MS = 9000;
// The flight itself, then the whole route stays in view for a while.
const ROUTE_MS = ROUTE_FLIGHT_SECONDS * 1000 + 1500;
// The slide color covers the board until the flight has drawn its first frames.
const COVER_START = 150 / ROUTE_MS;
const COVER_END = 500 / ROUTE_MS;
const TITLE_START = (ROUTE_FLIGHT_SECONDS * 740) / ROUTE_MS;
const TITLE_END = (ROUTE_FLIGHT_SECONDS * 820) / ROUTE_MS;

// The texts live in the `hud.intro.slides` translations, one group per key.
const SLIDES = [
  { icon: '🚗', key: 'road' },
  { icon: '🎲', key: 'roll' },
  { icon: '🍻', key: 'bet' },
  { icon: '🚧', key: 'points' },
  { icon: '🎁', key: 'gift' },
  { route: true },
];

/**
 * The rules and the route on the TV. It runs by itself, so nobody needs a mouse or a remote.
 * The last slide is see-through: the board behind it plays the route flight.
 */
export default function IntroDeck({ canSkip, onDone, onRouteSlide, stopCount }) {
  const { width, height } = useWindowDimensions();
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  // A TV reports 960 x 540 points, a laptop more; the slides keep the same proportions.
  const unit = Math.min(width / 960, height / 540);
  const slide = SLIDES[index];

  const showsRoute = Boolean(slide.route);
  useLayoutEffect(() => {
    onRouteSlide(showsRoute);
    return () => onRouteSlide(false);
  }, [onRouteSlide, showsRoute]);

  // Before paint, so a new slide never shows the end state of the previous one.
  useLayoutEffect(() => {
    const duration = SLIDES[index].route ? ROUTE_MS : RULE_MS;
    progress.setValue(0);
    const bar = Animated.timing(progress, {
      toValue: 1, duration, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web',
    });
    bar.start();
    const next = setTimeout(() => {
      if (index < SLIDES.length - 1) setIndex(index + 1);
      else onDoneRef.current();
    }, duration);
    return () => {
      bar.stop();
      clearTimeout(next);
    };
  }, [index, progress]);

  const titleOpacity = progress.interpolate({
    inputRange: [0, TITLE_START, TITLE_END, 1], outputRange: [0, 0, 1, 1],
  });
  const coverOpacity = progress.interpolate({
    inputRange: [0, COVER_START, COVER_END, 1], outputRange: [1, 1, 0, 0],
  });
  const text = (size, lineHeight = size * 1.6) => ({ fontSize: size * unit, lineHeight: lineHeight * unit });

  return (
    <View style={[styles.screen, showsRoute && styles.routeScreen, { padding: 28 * unit, gap: 16 * unit }]}>
      {showsRoute
        ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.cover, { opacity: coverOpacity }]} />
        : <Snowfall />}
      {showsRoute ? (
        <Animated.View style={[styles.routeTitle, {
          marginTop: -14 * unit, opacity: titleOpacity, paddingHorizontal: 24 * unit, paddingVertical: 8 * unit,
        }]}>
          <Text style={[styles.title, text(20)]}>{t('hud.intro.routeTitle', { count: stopCount })}</Text>
        </Animated.View>
      ) : (
        <View style={styles.center}>
          <View style={[styles.card, { width: 890 * unit, padding: 30 * unit, gap: 16 * unit }]}>
            <Text style={{ fontSize: 60 * unit }}>{slide.icon}</Text>
            <Text style={[styles.title, text(34, 46)]}>{t(`hud.intro.slides.${slide.key}.title`)}</Text>
            <Text style={[styles.body, text(24, 38)]}>{t(`hud.intro.slides.${slide.key}.body`)}</Text>
          </View>
        </View>
      )}
      <View style={[styles.bars, { gap: 8 * unit }]}>
        {SLIDES.map((item, position) => (
          <View key={item.key || 'route'} style={[styles.bar, { height: 8 * unit }]}>
            <Animated.View
              style={[
                styles.fill,
                { transform: [{ scaleX: position < index ? 1 : position === index ? progress : 0 }] },
              ]}
            />
          </View>
        ))}
      </View>
      <View pointerEvents="box-none" style={styles.topActions}>
        <FullscreenButton size={16} showLabel />
        {canSkip ? (
          <Pressable accessibilityLabel={t('hud.intro.skipA11y')} accessibilityRole="button" onPress={onDone} style={[styles.skip, showsRoute && styles.skipOnMap]}>
            <Text style={[styles.bold, styles.light, text(9)]}>{t('hud.intro.skip')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { ...StyleSheet.absoluteFill, zIndex: 850, elevation: 85, backgroundColor: '#24747A' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { alignItems: 'center', borderWidth: 4, borderColor: '#111111', borderRadius: 22, backgroundColor: TOURING_CREAM },
  title: { fontFamily: 'dogicapixelbold', color: TOURING_NAVY, textAlign: 'center' },
  body: { fontFamily: 'dogicapixel', color: TOURING_NAVY, textAlign: 'center' },
  bold: { fontFamily: 'dogicapixelbold', color: TOURING_NAVY },
  light: { color: TOURING_CREAM },
  cover: { backgroundColor: '#24747A' },
  routeScreen: { justifyContent: 'space-between', backgroundColor: 'transparent' },
  routeTitle: { alignSelf: 'center', borderWidth: 4, borderColor: '#111111', borderRadius: 18, backgroundColor: TOURING_CREAM },
  bars: { flexDirection: 'row' },
  bar: { flex: 1, overflow: 'hidden', borderRadius: 999, backgroundColor: 'rgba(20, 38, 56, 0.85)' },
  fill: { flex: 1, borderRadius: 999, backgroundColor: TOURING_TEAL, transformOrigin: 'left' },
  topActions: { position: 'absolute', top: 14, right: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  skip: { padding: 12 },
  skipOnMap: { borderRadius: 9, backgroundColor: TOURING_NAVY },
});
