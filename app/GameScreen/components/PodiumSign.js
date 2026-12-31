import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { getTeamDrinkTotal, getTopDrinkers } from '../drinkLedger';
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
const TV_TEAMS_DURATION_MS = 10000;
const TV_DRINKERS_DURATION_MS = 8000;
const EASE_IN = Easing.bezier(0.42, 0, 1, 1);
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);

const Pint = ({ width }) => (
  <Svg width={width} height={width * 1.25} viewBox="0 0 80 100">
    <Path d="M58 38 H70 Q76 38 76 45 V66 Q76 73 70 73 H57" fill="none" stroke="#111111" strokeWidth="13" />
    <Path d="M58 38 H70 Q76 38 76 45 V66 Q76 73 70 73 H57" fill="none" stroke="#DCEBF5" strokeWidth="5" />
    <Path d="M8 20 H60 L56 95 H12 Z" fill="#F5A623" stroke="#111111" strokeWidth="5" strokeLinejoin="round" />
    <Path d="M20 42 L22 84 M34 42 V84 M48 42 L46 84" fill="none" stroke="#FFD36B" strokeWidth="5" />
    <Path d="M6 32 Q2 18 14 18 Q16 6 28 10 Q36 2 44 10 Q56 6 57 18 Q68 20 62 32 Q56 38 50 33 Q46 44 38 34 Q26 40 22 33 Q12 40 6 32 Z" fill="#FFFFFF" stroke="#111111" strokeWidth="5" strokeLinejoin="round" />
  </Svg>
);

/**
 * End of the game on every screen: road-sign podium for teams, plus a second
 * "Top Drinkers" podium for the individual players who took the most sips.
 * Phones can switch views manually; the TV cycles between both automatically.
 */
export default function PodiumSign({
  canRematch,
  gamePieces,
  isTv = false,
  onLeaveGame,
  onRematch,
  rankByPoints,
  teamMembers = {},
  teamProgress,
}) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [view, setView] = useState('teams');
  // One clock in milliseconds; every movement below reads its own part of it.
  const clock = useRef(new Animated.Value(0)).current;

  const podium = useMemo(() => (
    [...gamePieces]
      .sort((left, right) => compareTeamStandings(teamProgress[left.id], teamProgress[right.id], rankByPoints))
      .slice(0, PLACES.length)
      .map((piece, index) => ({ piece, place: PLACES[index], progress: teamProgress[piece.id] || {} }))
  ), [gamePieces, rankByPoints, teamProgress]);

  const topDrinkers = useMemo(
    () => getTopDrinkers({ gamePieces, teamMembers, teamProgress, limit: PLACES.length }),
    [gamePieces, teamMembers, teamProgress]
  );
  const hasDrinkersPodium = topDrinkers.length > 0;
  const activeView = view === 'drinkers' && hasDrinkersPodium ? 'drinkers' : 'teams';

  useEffect(() => {
    clock.setValue(0);
    const entrance = Animated.timing(clock, {
      toValue: END_MS, duration: END_MS, easing: Easing.linear, useNativeDriver: false,
    });
    entrance.start();
    return () => entrance.stop();
  }, [activeView, clock]);

  // On the TV nobody has a touch screen, so cycle automatically between both podiums.
  useEffect(() => {
    if (!isTv || !hasDrinkersPodium) return undefined;
    const duration = activeView === 'teams' ? TV_TEAMS_DURATION_MS : TV_DRINKERS_DURATION_MS;
    const timer = setTimeout(() => {
      setView((current) => (current === 'teams' ? 'drinkers' : 'teams'));
    }, duration);
    return () => clearTimeout(timer);
  }, [activeView, hasDrinkersPodium, isTv]);

  const during = (inputRange, outputRange, easing) => (
    clock.interpolate({ inputRange, outputRange, easing, extrapolate: 'clamp' })
  );

  const frontItems = activeView === 'teams'
    ? podium.map(({ piece, place }, index) => {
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
      })
    : topDrinkers.map((drinker, index) => {
        const place = PLACES[index];
        const pintWidth = index === 0 ? 116 : 92;
        const start = CARS_AT + index * 180;
        return (
          <Animated.View
            key={`pint-${drinker.playerId}`}
            style={{
              position: 'absolute',
              left: place.left + (SIGN.width - pintWidth) / 2,
              bottom: 58,
              transform: [{ translateX: during([start, start + 700, start + 900], [-1500, 12, 0], EASE_OUT) }],
            }}
          >
            <Pint width={pintWidth} />
          </Animated.View>
        );
      });

  const renderTeamPlate = (place, progress) => {
    const rank = t(place.rankKey);
    const position = Number(progress.finishPosition) || 0;
    const bonus = FINISH_BONUSES[position - 1] || 0;
    if (rankByPoints && position) {
      return bonus
        ? t('hud.podium.plateFinishBonus', { rank, position, bonus })
        : t('hud.podium.plateFinish', { rank, position });
    }
    return bonus ? t('hud.podium.plateBonus', { rank, bonus }) : rank;
  };

  return (
    <>
      <RoadScene front={frontItems}>
        <Text allowFontScaling={false} style={styles.heading}>
          {activeView === 'drinkers' ? t('hud.podium.drinkersHeading') : t('hud.podium.heading')}
        </Text>

        {activeView === 'teams'
          ? podium.map(({ piece, place, progress }, index) => {
              const name = fitText(String(piece.label).toUpperCase(), { max: 34, width: SIGN.width - 60, height: 34 * LINE_HEIGHT * 2 });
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
                          {renderTeamPlate(place, progress)}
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
            })
          : topDrinkers.map((drinker, index) => {
              const place = PLACES[index];
              const rankSlot = PLACES[Math.min(drinker.rank - 1, PLACES.length - 1)] || place;
              const name = fitText(String(drinker.name).toUpperCase(), { max: 32, width: SIGN.width - 60, height: 32 * LINE_HEIGHT * 2 });
              return (
                <Animated.View
                  key={`drinker-${drinker.playerId}`}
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
                  {drinker.rank === 1 ? (
                    <>
                      <Lamp style={{ left: 40, top: -30 }} />
                      <Lamp startsOff style={{ right: 40, top: -30 }} />
                    </>
                  ) : null}
                  <View style={[styles.board, { backgroundColor: drinker.teamColor || '#1BA39C' }]}>
                    <View style={styles.inner}>
                      <View style={[styles.plate, { backgroundColor: rankSlot.plate }]}>
                        <Text allowFontScaling={false} style={styles.plateText}>
                          {t(rankSlot.rankKey)}
                        </Text>
                      </View>
                      <Text
                        allowFontScaling={false}
                        numberOfLines={name.lines}
                        style={[styles.name, { fontSize: name.fontSize, lineHeight: name.fontSize * LINE_HEIGHT }]}
                      >
                        {name.text}
                      </Text>
                      <Text allowFontScaling={false} style={styles.score}>
                        {t('hud.sipsCount', { count: drinker.drinks })}
                      </Text>
                      <Text allowFontScaling={false} numberOfLines={1} style={styles.sips}>
                        {String(drinker.teamLabel).toUpperCase()}
                      </Text>
                    </View>
                  </View>
                </Animated.View>
              );
            })}
      </RoadScene>

      {hasDrinkersPodium && !isTv ? (
        <View style={[styles.switchWrap, { left: insets.left + 20, bottom: insets.bottom + 16 }]}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setView((current) => (current === 'teams' ? 'drinkers' : 'teams'))}
            style={({ pressed }) => [styles.button, styles.drinkSwitch, pressed && styles.buttonPressed]}
          >
            <Text allowFontScaling={false} style={styles.buttonText}>
              {activeView === 'teams' ? t('hud.podium.showDrinkers') : t('hud.podium.showTeams')}
            </Text>
          </Pressable>
        </View>
      ) : null}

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
  plate: { paddingVertical: 4, paddingHorizontal: 10, borderColor: '#111111', borderWidth: 3, borderRadius: 10 },
  plateText: { fontFamily: 'dogicapixelbold', fontSize: 12, color: '#111111' },
  name: { maxWidth: '100%', fontFamily: 'dogicapixelbold', color: '#FFFFFF', textAlign: 'center' },
  score: { fontFamily: 'dogicapixelbold', fontSize: 22, color: '#FFFFFF' },
  sips: { fontFamily: 'dogicapixel', fontSize: 13, color: '#FFFFFF' },
  switchWrap: { position: 'absolute', zIndex: 860, elevation: 86 },
  drinkSwitch: { backgroundColor: '#FFD166' },
  actions: { position: 'absolute', zIndex: 860, elevation: 86, flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: { minHeight: 44, justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 20, backgroundColor: '#1BA39C', borderColor: '#111111', borderWidth: 3, borderBottomWidth: 7, borderRadius: 12 },
  leave: { backgroundColor: '#FFF1CD' },
  buttonPressed: { borderBottomWidth: 3, transform: [{ translateY: 3 }] },
  buttonText: { fontFamily: 'dogicapixelbold', fontSize: 14, color: '#111111' },
  waiting: { fontFamily: 'dogicapixel', fontSize: 12, color: '#FFF1CD' },
});
