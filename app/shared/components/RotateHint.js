import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

// The board is built for landscape. The native apps lock the orientation, a browser cannot.
export default function RotateHint() {
  const { width, height } = useWindowDimensions();
  if (Platform.OS !== 'web' || width >= height) return null;

  return (
    <View style={styles.cover}>
      <Text style={styles.title}>DRAAI JE GSM</Text>
      <Text style={styles.copy}>Het bord speel je liggend. Draait het niet mee? Zet de rotatievergrendeling uit.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFillObject, zIndex: 1000, padding: 32, gap: 16,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#FAF3E0',
  },
  title: { fontFamily: 'dogicapixelbold', fontSize: 24, color: '#2C3E50', textAlign: 'center' },
  copy: { fontFamily: 'dogicapixel', fontSize: 12, lineHeight: 22, color: '#2C3E50', textAlign: 'center' },
});
