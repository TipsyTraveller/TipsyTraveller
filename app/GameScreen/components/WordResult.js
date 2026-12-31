import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { fitText, LINE_HEIGHT } from '../fitText';
import { useTranslation } from '../../shared/i18n/useTranslation';

// Drawn for the card body of an 844 x 390 phone; other sizes scale along.
const DESIGN_HEIGHT = 316;
const BAND_HEIGHT = 118;
const PADDING = 17;
const GAP = 8;
const POINTS_WIDTH = 132;

const Pint = ({ height }) => (
  <Svg width={(height * 10) / 11} height={height} viewBox="0 0 10 11">
    <Path d="M0 1h8v1h2v6h-2v3h-8z" fill="#111111" />
    <Path d="M8 3h1v4h-1z" fill="#FFF1CD" />
    <Path d="M1 2h6v2h-6z" fill="#FFFFFF" />
    <Path d="M1 4h6v6h-6z" fill="#E8892B" />
    <Path d="M2 5h1v4h-1zM5 5h1v4h-1z" fill="#111111" opacity={0.28} />
  </Svg>
);

const FittedText = ({ children, style, ...box }) => {
  const { text, lines, fontSize } = fitText(children, box);
  return (
    <Text allowFontScaling={false} numberOfLines={lines} style={[styles.text, style, { fontSize, lineHeight: fontSize * LINE_HEIGHT }]}>
      {text}
    </Text>
  );
};

const getColumns = (count) => {
  if (count <= 2) return Math.max(1, count);
  if (count === 4) return 2;
  return count <= 6 ? 3 : 4;
};

/**
 * The verdict of a card in a coloured band. `shrink` keeps it low above a map or a comparison.
 */
export function ResultBand({ detail, height, points = null, shrink = 1, success, title, width }) {
  const { t } = useTranslation();
  const scale = Math.max(0.75, Math.min(1.6, height / DESIGN_HEIGHT));
  const size = (value) => value * scale;
  const innerWidth = width - size(PADDING) * 2;
  const hasPoints = points !== null;
  const pointsWidth = hasPoints ? Math.min(size(POINTS_WIDTH), innerWidth * 0.36) : 0;
  const titleWidth = hasPoints ? innerWidth - pointsWidth - size(GAP) : innerWidth;

  return (
    <View
      style={[
        styles.band,
        { height: size(BAND_HEIGHT) * shrink, paddingHorizontal: size(PADDING), paddingTop: size(12) * shrink },
        !success && styles.bandMissed,
      ]}
    >
      <View style={{ gap: size(8) * shrink }}>
        <FittedText max={size(26) * shrink} width={titleWidth} height={size(52) * shrink}>{title}</FittedText>
        {detail ? (
          <FittedText max={size(9)} width={titleWidth} height={size(24)}>{detail.toUpperCase()}</FittedText>
        ) : null}
      </View>
      {hasPoints ? (
        <View style={[styles.points, { width: pointsWidth, gap: size(4) * shrink }]}>
          <FittedText max={size(44) * shrink} width={pointsWidth}>{points > 0 ? `+${points}` : '0'}</FittedText>
          <FittedText max={size(9)} width={pointsWidth}>{t('challenge.result.points')}</FittedText>
        </View>
      ) : null}
    </View>
  );
}

/**
 * End of a judged card: the verdict in a coloured band, then everyone who drinks.
 * `detail` is the line under the verdict; leave `points` out for cards without a score.
 * Without `drinkers` the card shows only the points, for `scorer`.
 */
export default function WordResult({ detail, drinkers, drinkHeading, height, points = null, scorer, sips, success, title, width }) {
  const { t } = useTranslation();
  const scale = Math.max(0.75, Math.min(1.6, height / DESIGN_HEIGHT));
  const size = (value) => value * scale;
  const innerWidth = width - size(PADDING) * 2;

  if (!drinkers) {
    return (
      <View style={styles.fill}>
        <ResultBand detail={detail} height={height} success={success} title={title} width={width} />
        <View style={[styles.drinks, styles.score, { gap: size(10) }]}>
          <FittedText max={size(56)} width={innerWidth}>{points > 0 ? `+${points}` : '0'}</FittedText>
          <FittedText max={size(13)} width={innerWidth} style={styles.heading}>
            {t('challenge.result.pointsFor', { team: String(scorer || t('challenge.result.teamFallback')).toUpperCase() })}
          </FittedText>
        </View>
      </View>
    );
  }

  const columns = getColumns(drinkers.length);
  const rows = Math.ceil(drinkers.length / columns);
  const chipWidth = Math.floor((innerWidth - size(GAP) * (columns - 1)) / columns);
  const chipHeight = Math.min(size(52), (height - size(BAND_HEIGHT + 60)) / Math.max(1, rows) - size(GAP));
  const nobodyDrinks = !sips || !drinkers.length;

  return (
    <View style={styles.fill}>
      <ResultBand detail={detail} height={height} points={points} success={success} title={title} width={width} />
      <View style={[styles.drinks, { paddingHorizontal: size(PADDING), gap: size(14) }]}>
        <FittedText max={size(16)} width={innerWidth} style={styles.heading}>
          {drinkHeading ?? (nobodyDrinks
            ? t('challenge.result.nobodyDrinks')
            : t(drinkers.length > 1 ? 'challenge.result.sipsEachFor' : 'challenge.result.sipsFor', { count: sips }))}
        </FittedText>
        {nobodyDrinks ? null : (
          <View style={[styles.names, { gap: size(GAP) }]}>
            {drinkers.map((name, index) => (
              <View key={`${index}:${name}`} style={[styles.chip, { width: chipWidth, height: chipHeight, gap: size(6) }]}>
                <Pint height={Math.min(size(22), chipHeight * 0.5)} />
                <FittedText max={size(11)} width={chipWidth - size(42)} height={chipHeight - 10} style={styles.name}>
                  {name.toUpperCase()}
                </FittedText>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  text: { color: '#111111', fontFamily: 'dogicapixelbold' },
  band: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#1BA39C', borderBottomColor: '#111111', borderBottomWidth: 4,
  },
  bandMissed: { backgroundColor: '#E8412F' },
  points: { alignItems: 'center' },
  drinks: { flex: 1, justifyContent: 'center' },
  score: { alignItems: 'center' },
  heading: { color: '#2C3E50' },
  names: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FFD166', borderColor: '#111111', borderWidth: 3, borderRadius: 10,
  },
  name: { textAlign: 'center' },
});
