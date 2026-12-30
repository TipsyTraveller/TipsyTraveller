import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import SantaHat from '../../shared/christmas/SantaHat';
import SnowCap from '../../shared/christmas/SnowCap';
import { fitText, LINE_HEIGHT } from '../fitText';
import { BET_SIPS } from '../party';
import { getChallengeCardSize } from './ChallengePopup';

const SIDE_SHARE = 0.24;
// Long team names get a wider column, so they stay readable.
const WIDE_SIDE_SHARE = 0.3;
const MIN_TEAM_SIZE = 10;
const SIDE_PADDING = 8;
// Horizontal padding and border of the team chip.
const CHIP_EDGES = 2 * (10 + 3);
const MAIN_PADDING = 22;
const ROW_GAP = 12;
// Border and breathing room inside a bet button.
const BUTTON_EDGES = 2 * (3 + 5);

const Beer = () => (
  <Svg width={56} height={48} viewBox="0 0 24 24">
    <Path d="M16 10h4v8h-4" fill="none" stroke="#111111" strokeWidth={2} />
    <Rect x={4} y={8} width={12} height={13} fill="#F2B84B" stroke="#111111" strokeWidth={2} />
    <Path d="M3 9V5h3V3h8v2h3v4z" fill="#FFFFFF" stroke="#111111" strokeWidth={2} strokeLinejoin="round" />
  </Svg>
);

/** Waiting teams bet sips on the active team while its challenge runs. */
export default function BetPanel({ activeTeamColor, activeTeamLabel, bet, categoryPicker, challengeTitle, onBet, performer, resultLines }) {
  const [sips, setSips] = useState(1);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { cardWidth, cardHeight } = getChallengeCardSize({ width, height, insets });
  // The card border takes 8 points of its width.
  const getTextWidth = (share) => Math.floor((cardWidth - 8) * share) - 2 * SIDE_PADDING;
  const fitTeam = (share) => (
    fitText(activeTeamLabel.toUpperCase(), { max: 13, width: getTextWidth(share) - CHIP_EDGES, height: 32 })
  );
  const sideShare = fitTeam(SIDE_SHARE).fontSize < MIN_TEAM_SIZE ? WIDE_SIDE_SHARE : SIDE_SHARE;
  const team = fitTeam(sideShare);
  const textWidth = getTextWidth(sideShare);
  const sideWidth = textWidth + 2 * SIDE_PADDING;
  const playerText = categoryPicker ? `${categoryPicker} kiest de categorie.` : performer;
  const player = playerText ? fitText(playerText, { max: categoryPicker ? 16 : 23, width: textWidth, height: 48 }) : null;
  const buttonWidth = (cardWidth - 8 - sideWidth - 2 * MAIN_PADDING - ROW_GAP) / 2 - BUTTON_EDGES;
  // Both buttons share the size of the longest label.
  const buttonLabel = fitText('Mislukt', { max: 16, width: buttonWidth });
  const fitted = ({ fontSize }) => ({ fontSize, lineHeight: fontSize * LINE_HEIGHT });
  const choice = (success, label, style) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => onBet(success, sips)}
      style={({ pressed }) => [styles.button, style, pressed && styles.pressed]}
    >
      <Text allowFontScaling={false} style={[styles.buttonText, fitted(buttonLabel)]}>{label}</Text>
    </Pressable>
  );

  const isBetting = !resultLines && !bet;

  return (
    <View style={styles.overlay}>
      <View style={[styles.card, { width: cardWidth, height: cardHeight }]}>
        <SantaHat width={52} rotate={-18} style={styles.hat} />
        <View style={[styles.side, { width: sideWidth }]}>
          <Text style={styles.sideEyebrow}>AAN ZET</Text>
          <View style={[styles.teamChip, { backgroundColor: activeTeamColor || '#1BA39C' }]}>
            <Text allowFontScaling={false} numberOfLines={team.lines} style={[styles.teamText, fitted(team)]}>{team.text}</Text>
          </View>
          {player ? (
            <Text allowFontScaling={false} accessibilityLiveRegion={categoryPicker ? "polite" : undefined} numberOfLines={player.lines} style={[styles.performer, fitted(player)]}>{player.text}</Text>
          ) : null}
        </View>
        <View style={styles.main}>
          <SnowCap />
          <Text adjustsFontSizeToFit numberOfLines={2} style={styles.title}>{isBetting ? 'INZET' : challengeTitle}</Text>
          {resultLines ? (
            <View style={styles.results}>
              {(resultLines.length ? resultLines : ['Niemand gokte.']).map((line) => (
                <Text key={line} style={styles.resultLine}>{line}</Text>
              ))}
            </View>
          ) : bet ? (
            <View style={styles.results}>
              <View style={[styles.stamp, bet.success ? styles.stampYes : styles.stampNo]}>
                <Text style={[styles.stampText, { color: bet.success ? '#147A74' : '#C8243B' }]}>
                  {`${bet.sips} 🍺 OP ${bet.success ? 'LUKT' : 'MISLUKT'}`}
                </Text>
              </View>
              <Text style={styles.hint}>Inzet staat vast. Kijk maar mee!</Text>
            </View>
          ) : (
            <>
              <View style={[styles.row, styles.tokens]}>
                {BET_SIPS.map((value) => (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityLabel={`Zet ${value} in`}
                    accessibilityState={{ selected: sips === value }}
                    onPress={() => setSips(value)}
                    style={[styles.token, sips === value && styles.tokenActive]}
                  >
                    <Text style={[styles.tokenText, sips === value && styles.tokenTextActive]}>{value}</Text>
                  </Pressable>
                ))}
                <Beer />
              </View>
              <View style={styles.row}>
                {choice(false, 'Mislukt', styles.no)}
                {choice(true, 'Lukt', styles.yes)}
              </View>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,16,26,0.65)' },
  card: { flexDirection: 'row', backgroundColor: '#FFF1CD', borderColor: '#111111', borderWidth: 4, borderRadius: 18 },
  hat: { top: -20, left: -14 },
  side: { alignItems: 'center', justifyContent: 'center', gap: 15, padding: SIDE_PADDING, backgroundColor: '#2C3E50', borderTopLeftRadius: 13, borderBottomLeftRadius: 13 },
  sideEyebrow: { fontFamily: 'dogicapixel', fontSize: 11, color: '#FFF1CD' },
  teamChip: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 22, borderWidth: 3, borderColor: '#111111' },
  teamText: { fontFamily: 'dogicapixelbold', color: '#FFFFFF', textAlign: 'center' },
  performer: { fontFamily: 'dogicapixelbold', color: '#FFF1CD', textAlign: 'center' },
  main: { flex: 1, justifyContent: 'space-between', paddingTop: 28, paddingBottom: 16, paddingHorizontal: MAIN_PADDING },
  title: { fontFamily: 'dogicapixelbold', fontSize: 24, lineHeight: 35, color: '#2C3E50', textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: ROW_GAP },
  // Offsets the empty space under the title letters, so the row looks centered.
  tokens: { justifyContent: 'center', marginTop: -8 },
  token: { width: 58, height: 58, borderRadius: 29, borderWidth: 3, borderColor: '#111111', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  tokenActive: { backgroundColor: '#2C3E50' },
  tokenText: { fontFamily: 'dogicapixelbold', fontSize: 20, color: '#111111' },
  tokenTextActive: { color: '#FFF1CD' },
  button: { flex: 1, height: 61, borderRadius: 12, borderWidth: 3, borderBottomWidth: 7, borderColor: '#111111', alignItems: 'center', justifyContent: 'center' },
  pressed: { borderBottomWidth: 3, transform: [{ translateY: 3 }] },
  yes: { backgroundColor: '#1BA39C' },
  no: { backgroundColor: '#E8412F' },
  buttonText: { fontFamily: 'dogicapixelbold', color: '#FFFFFF' },
  hint: { fontFamily: 'dogicapixel', fontSize: 11, lineHeight: 18, color: '#2C3E50' },
  results: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  resultLine: { fontFamily: 'dogicapixel', fontSize: 11, lineHeight: 18, color: '#2C3E50', textAlign: 'center' },
  stamp: { paddingVertical: 12, paddingHorizontal: 18, borderWidth: 4, borderRadius: 10, transform: [{ rotate: '-4deg' }] },
  stampYes: { borderColor: '#147A74' },
  stampNo: { borderColor: '#C8243B' },
  stampText: { fontFamily: 'dogicapixelbold', fontSize: 16 },
});
