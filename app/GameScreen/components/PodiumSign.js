import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTeamDrinkTotal } from '../drinkLedger';
import { fitText, LINE_HEIGHT } from '../fitText';
import { compareTeamStandings, FINISH_BONUSES } from '../gameplayState';
import { useTranslation } from '../../shared/i18n/useTranslation';
import RoadScene, { Lamp } from './RoadScene';

const SIGN = { width: 340, height: 200 };
const ROAD_TOP = 566;
const CAR_WIDTH = 250;
// First place stands highest, in the middle; the sign of the last place drops first.
const PLACES = [
  { rankKey: 'hud.podium.rank1', left: 470, top: 96, plate: '#FFD166', drop: 1500 },
  { rankKey: 'hud.podium.rank2', left: 70, top: 176, plate: '#D5DBE1', drop: 750 },
  { rankKey: 'hud.podium.rank3', left: 870, top: 226, plate: '#E0A070', drop: 0 },
];
const CARS_AT = 2400;
const END_MS = 3600;
const EASE_IN = Easing.bezier(0.42, 0, 1, 1);
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);

/** End of the game on every screen: one road sign per team, highest for the winner, with each team's own car below it. */
export default function PodiumSign({ canRematch, gamePieces, onLeaveGame, onRematch, rankByPoints, teamProgress }) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  // One clock in milliseconds; every movement below reads its own part of it.
  const clock = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const entrance = Animated.timing(clock, {
      toValue: END_MS, duration: END_MS, easing: Easing.linear, useNativeDriver: false,
    });
    entrance.start();
    return () => entrance.stop();
  }, [clock]);

  const podium = useMemo(() => (
    [...gamePieces]
      .sort((left, right) => compareTeamStandings(teamProgress[left.id], teamProgress[right.id], rankByPoints))
      .slice(0, PLACES.length)
      .map((piece, index) => ({ piece, place: PLACES[index], progress: teamProgress[piece.id] || {} }))
  ), [gamePieces, rankByPoints, teamProgress]);

  const during = (inputRange, outputRange, easing) => (
    clock.interpolate({ inputRange, outputRange, easing, extrapolate: 'clamp' })
  );

  const cars = podium.map(({ piece, place }, index) => {
    const image = piece.model?.image;
    if (!image) return null;
    const source = Image.resolveAssetSource?.(image) || image;
    const height = source?.width ? CAR_WIDTH * (source.height / source.width) : 180;
    const start = CARS_AT + index * 200;
    return (
      <Animated.Image
        key={piece.id}
        source={image}
        style={{
          position: 'absolute', left: place.left + (SIGN.width - CAR_WIDTH) / 2, bottom: 52, width: CAR_WIDTH, height,
          transform: [{ translateX: during([start, start + 700, start + 900], [-1500, 12, 0], EASE_OUT) }],
        }}
      />
    );
  });

  return (
    <>
      <RoadScene front={cars}>
        <Text allowFontScaling={false} style={styles.heading}>{t('hud.podium.heading')}</Text>
        {podium.map(({ piece, place, progress }, index) => {
          const name = fitText(String(piece.label).toUpperCase(), { max: 34, width: SIGN.width - 60, height: 34 * LINE_HEIGHT * 2 });
          const bonus = FINISH_BONUSES[Number(progress.finishPosition) - 1] || 0;
          const sips = getTeamDrinkTotal(progress.playerDrinks);
          return (
            <Animated.View
              key={piece.id}
              style={[styles.sign, {
                left: place.left,
                top: place.top,
                transform: [
                  { translateY: during([place.drop, place.drop + 540, place.drop + 720, place.drop + 900], [-900, 0, -24, 0], EASE_IN) },
                ],
              }]}
            >
              <View style={[styles.pole, { left: 122, height: ROAD_TOP - place.top - SIGN.height + 14 }]} />
              <View style={[styles.pole, { left: 192, height: ROAD_TOP - place.top - SIGN.height + 14 }]} />
              {index === 0 ? (
                <>
                  <Lamp style={{ left: 40, top: -30 }} />
                  <Lamp startsOff style={{ right: 40, top: -30 }} />
                </>
              ) : null}
              <View style={[styles.board, { backgroundColor: piece.color || '#1BA39C' }]}>
                <View style={styles.inner}>
                  <View style={[styles.plate, { backgroundColor: place.plate }]}>
                    <Text allowFontScaling={false} style={styles.plateText}>
                      {bonus ? t('hud.podium.plateBonus', { rank: t(place.rankKey), bonus }) : t(place.rankKey)}
                    </Text>
                  </View>
                  <Text
                    allowFontScaling={false}
                    numberOfLines={name.lines}
                    style={[styles.name, { fontSize: name.fontSize, lineHeight: name.fontSize * LINE_HEIGHT }]}
                  >
                    {name.text}
                  </Text>
                  <Text allowFontScaling={false} style={styles.score}>{t('hud.points', { score: progress.score || 0 })}</Text>
                  <Text allowFontScaling={false} style={styles.sips}>{t('hud.sipsCount', { count: sips })}</Text>
                </View>
              </View>
            </Animated.View>
          );
        })}
      </RoadScene>
      {onLeaveGame ? (
        <View style={[styles.actions, { right: insets.right + 20, bottom: insets.bottom + 16 }]}>
          {canRematch ? (
            <Pressable accessibilityRole="button" onPress={onRematch}
              style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}>
              <Text allowFontScaling={false} style={styles.buttonText}>{t('hud.podium.rematch')}</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={onLeaveGame}
            style={({ pressed }) => [styles.button, styles.leave, pressed && styles.buttonPressed]}>
            <Text allowFontScaling={false} style={styles.buttonText}>{t('hud.podium.leave')}</Text>
          </Pressable>
          {canRematch ? null : <Text allowFontScaling={false} style={styles.waiting}>{t('hud.podium.waiting')}</Text>}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  heading: { position: 'absolute', left: 0, right: 0, top: 22, textAlign: 'center', fontFamily: 'dogicapixelbold', fontSize: 34, color: '#FFF1CD' },
  sign: { position: 'absolute', ...SIGN },
  pole: { position: 'absolute', top: SIGN.height - 14, width: 26, backgroundColor: '#8A8F96', borderColor: '#111111', borderWidth: 4 },
  board: { ...StyleSheet.absoluteFill, padding: 10, borderColor: '#111111', borderWidth: 5, borderRadius: 26 },
  inner: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8, borderColor: '#FFFFFF', borderWidth: 4, borderRadius: 16, overflow: 'hidden' },
  plate: { paddingVertical: 4, paddingHorizontal: 12, borderColor: '#111111', borderWidth: 3, borderRadius: 10 },
  plateText: { fontFamily: 'dogicapixelbold', fontSize: 13, color: '#111111' },
  name: { maxWidth: '100%', fontFamily: 'dogicapixelbold', color: '#FFFFFF', textAlign: 'center' },
  score: { fontFamily: 'dogicapixelbold', fontSize: 22, color: '#FFFFFF' },
  sips: { fontFamily: 'dogicapixel', fontSize: 13, color: '#FFFFFF' },
  actions: { position: 'absolute', zIndex: 860, elevation: 86, flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: { minHeight: 44, justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 20, backgroundColor: '#1BA39C', borderColor: '#111111', borderWidth: 3, borderBottomWidth: 7, borderRadius: 12 },
  leave: { backgroundColor: '#FFF1CD' },
  buttonPressed: { borderBottomWidth: 3, transform: [{ translateY: 3 }] },
  buttonText: { fontFamily: 'dogicapixelbold', fontSize: 14, color: '#111111' },
  waiting: { fontFamily: 'dogicapixel', fontSize: 12, color: '#FFF1CD' },
});
