import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SantaHat from '../../shared/christmas/SantaHat';
import SnowCap from '../../shared/christmas/SnowCap';
import { BET_SIPS } from '../party';
import { FlagStrip, getChallengeCardSize, Perforation, styles as cardStyles } from './ChallengePopup';

/** Waiting teams bet sips on the active team while its challenge runs. */
export default function BetPanel({ activeTeamColor, activeTeamLabel, bet, challenge, challengeTitle, onBet, performer, resultLines }) {
  const [sips, setSips] = useState(1);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height < 430;
  const { cardWidth, cardHeight } = getChallengeCardSize({ width, height, insets });
  const roomy = cardHeight >= 280;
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
      <View style={{ width: cardWidth, height: cardHeight }}>
      <View style={cardStyles.scrollContent}>
        <View style={[cardStyles.stubWrap, compact && cardStyles.stubWrapCompact]}>
          <View pointerEvents="none" style={cardStyles.stubShadow} />
          <View style={[cardStyles.stub, compact && cardStyles.stubCompact]}>
            <FlagStrip country={challenge?.country} />
            <Perforation />
            <SnowCap />
            <Text numberOfLines={1} style={cardStyles.stubLabel}>Country Challenge</Text>
            <Text numberOfLines={1} style={[cardStyles.country, compact && cardStyles.countryCompact]}>{challenge?.country}</Text>
            {challenge?.city ? <Text style={cardStyles.city}>{challenge.city}</Text> : null}
            <View style={cardStyles.stubSpacer} />
            <Text style={[cardStyles.stubLabel, styles.turnLabel]}>Aan zet</Text>
            <View style={[cardStyles.teamBadge, { backgroundColor: activeTeamColor || '#1BA39C' }]}>
              <Text style={[cardStyles.teamBadgeText, styles.teamText]}>{activeTeamLabel}</Text>
            </View>
          </View>
          <SantaHat width={52} rotate={-22} style={{ left: -18, top: -20 }} />
        </View>
        <View style={cardStyles.bodyWrap}>
          <View pointerEvents="none" style={cardStyles.bodyShadow} />
          <View style={[cardStyles.body, compact && cardStyles.bodyCompact]}>
          <SnowCap />
          <View style={cardStyles.bodyHeader}>
            <Text style={cardStyles.missionCode}>{performer ? `PERFORMER: ${performer}` : 'GOK MEE'}</Text>
          </View>
          <Text numberOfLines={2} style={[cardStyles.title, compact && cardStyles.titleCompact, roomy && cardStyles.titleRoomy]}>{challengeTitle}</Text>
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
              <Text style={styles.hint}>Juist: zij drinken. Fout: jullie drinken.</Text>
              <View style={[styles.row, styles.stakes]}>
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
            </>
          )}
          </View>
        </View>
      </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,16,26,0.65)' },
  turnLabel: { marginBottom: 6 },
  teamText: { color: '#FFFFFF' },
  row: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', gap: 10 },
  // Takes the free space, so the choices sit at the bottom like the outcome buttons.
  stakes: { flex: 1 },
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
  hint: { marginTop: 8, fontFamily: 'dogicapixel', fontSize: 10, lineHeight: 16, color: '#111111' },
  results: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  resultLine: { fontFamily: 'dogicapixel', fontSize: 11, lineHeight: 18, color: '#2C3E50', textAlign: 'center' },
  stamp: { paddingVertical: 12, paddingHorizontal: 18, borderWidth: 4, borderRadius: 10, transform: [{ rotate: '-4deg' }] },
  stampYes: { borderColor: '#147A74' },
  stampNo: { borderColor: '#C8243B' },
  stampText: { fontFamily: 'dogicapixelbold', fontSize: 16 },
});
