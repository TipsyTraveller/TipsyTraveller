import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SantaHat from '../../shared/christmas/SantaHat';
import SnowCap from '../../shared/christmas/SnowCap';
import { BET_SIPS } from '../party';
import { getChallengeCardSize } from './ChallengePopup';

/** Waiting teams bet sips on the active team while its challenge runs. */
export default function BetPanel({ activeTeamColor, activeTeamLabel, bet, challengeTitle, onBet, performer, resultLines }) {
  const [sips, setSips] = useState(1);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { cardWidth, cardHeight } = getChallengeCardSize({ width, height, insets });
  const choice = (success, label, hint, style) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => onBet(success, sips)}
      style={({ pressed }) => [styles.button, style, pressed && styles.pressed]}
    >
      <Text style={styles.buttonText}>{label}</Text>
      <Text style={styles.buttonHint}>{hint}</Text>
    </Pressable>
  );

  return (
    <View style={styles.overlay}>
      <View style={[styles.card, { width: cardWidth, height: cardHeight }]}>
        <SantaHat width={52} rotate={-18} style={styles.hat} />
        <View style={styles.side}>
          <Text style={styles.sideEyebrow}>AAN ZET</Text>
          <View style={[styles.teamChip, { backgroundColor: activeTeamColor || '#1BA39C' }]}>
            <Text style={styles.teamText}>{activeTeamLabel.toUpperCase()}</Text>
          </View>
          {performer ? <Text numberOfLines={2} style={styles.performer}>{performer}</Text> : null}
        </View>
        <View style={styles.main}>
          <SnowCap />
          <Text numberOfLines={2} style={styles.title}>{challengeTitle}</Text>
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
              <View style={styles.row}>
                <Text style={styles.question}>INZET</Text>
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
                <Text style={styles.question}>🍺</Text>
              </View>
              <View style={styles.row}>
                {choice(true, 'LUKT', 'Ze halen het', styles.yes)}
                {choice(false, 'MISLUKT', 'Ze verknallen het', styles.no)}
              </View>
              <Text style={styles.hint}>Juist: zij drinken. Fout: jullie drinken.</Text>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,16,26,0.65)' },
  card: { flexDirection: 'row', backgroundColor: '#FFF1CD', borderColor: '#111111', borderWidth: 4, borderRadius: 18 },
  hat: { top: -20, left: -14 },
  side: { width: '30%', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 10, backgroundColor: '#2C3E50', borderTopLeftRadius: 13, borderBottomLeftRadius: 13 },
  sideEyebrow: { fontFamily: 'dogicapixel', fontSize: 9, color: '#FFF1CD' },
  teamChip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, borderWidth: 2, borderColor: '#111111' },
  teamText: { fontFamily: 'dogicapixelbold', fontSize: 11, color: '#FFFFFF' },
  performer: { fontFamily: 'dogicapixelbold', fontSize: 18, color: '#FFF1CD', textAlign: 'center' },
  main: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 14 },
  title: { fontFamily: 'dogicapixelbold', fontSize: 14, lineHeight: 22, color: '#2C3E50', textAlign: 'center' },
  row: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 10 },
  question: { fontFamily: 'dogicapixelbold', fontSize: 11, color: '#2C3E50' },
  token: { width: 44, height: 44, borderRadius: 22, borderWidth: 3, borderColor: '#111111', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  tokenActive: { backgroundColor: '#2C3E50', transform: [{ scale: 1.12 }] },
  tokenText: { fontFamily: 'dogicapixelbold', fontSize: 14, color: '#111111' },
  tokenTextActive: { color: '#FFF1CD' },
  button: { flex: 1, minHeight: 58, gap: 5, borderRadius: 12, borderWidth: 3, borderBottomWidth: 6, borderColor: '#111111', alignItems: 'center', justifyContent: 'center' },
  pressed: { borderBottomWidth: 3, transform: [{ translateY: 3 }] },
  yes: { backgroundColor: '#1BA39C' },
  no: { backgroundColor: '#E8412F' },
  buttonText: { fontFamily: 'dogicapixelbold', fontSize: 15, color: '#FFFFFF' },
  buttonHint: { fontFamily: 'dogicapixel', fontSize: 8, color: '#FFFFFF' },
  hint: { fontFamily: 'dogicapixel', fontSize: 8, color: '#4A5A6B', textAlign: 'center' },
  results: { alignItems: 'center', gap: 10 },
  resultLine: { fontFamily: 'dogicapixel', fontSize: 11, lineHeight: 18, color: '#2C3E50', textAlign: 'center' },
  stamp: { paddingVertical: 12, paddingHorizontal: 18, borderWidth: 4, borderRadius: 10, transform: [{ rotate: '-4deg' }] },
  stampYes: { borderColor: '#147A74' },
  stampNo: { borderColor: '#C8243B' },
  stampText: { fontFamily: 'dogicapixelbold', fontSize: 16 },
});
