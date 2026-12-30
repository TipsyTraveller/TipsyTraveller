import { StyleSheet, Text, View } from 'react-native';

/** How the bets on the last challenge ended. */
export default function BetResults({ large, lines }) {
  return (
    <View pointerEvents="none" style={large ? styles.overlay : styles.inline}>
      <View style={[styles.box, !large && styles.boxInline]}>
        <Text style={[styles.heading, large && styles.headingLarge]}>GOKUITSLAG</Text>
        {lines.map((line) => <Text key={line} style={[styles.line, large && styles.lineLarge]}>{`🍺 ${line}`}</Text>)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', left: 0, right: 0, bottom: 14, zIndex: 850, elevation: 85, alignItems: 'center' },
  inline: { alignSelf: 'stretch', marginTop: 8 },
  box: {
    maxWidth: '90%', alignItems: 'center', gap: 6, paddingVertical: 10, paddingHorizontal: 18,
    backgroundColor: '#FFF1CD', borderColor: '#111111', borderWidth: 3, borderRadius: 14,
  },
  boxInline: { maxWidth: '100%', paddingVertical: 6, paddingHorizontal: 6 },
  heading: { fontFamily: 'dogicapixelbold', fontSize: 9, color: '#C8243B' },
  headingLarge: { fontSize: 14 },
  line: { fontFamily: 'dogicapixelbold', fontSize: 9, color: '#111111', textAlign: 'center' },
  lineLarge: { fontSize: 16, lineHeight: 24 },
});
