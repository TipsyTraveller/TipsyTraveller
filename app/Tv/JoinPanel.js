import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import QrCode from '../shared/components/QrCode';

const getOrigin = () => (Platform.OS === 'web' ? window.location.origin : '');

/** QR code and room code that phones use to join. */
export default function JoinPanel({ gameID }) {
  const { height } = useWindowDimensions();
  const origin = getOrigin();
  const isLocalOnly = /\/\/(localhost|127\.0\.0\.1)/.test(origin);

  return (
    <View style={styles.column}>
      <Text style={styles.title}>SCAN EN DOE MEE</Text>
      <QrCode value={`${origin}/?pin=${gameID}`} size={Math.min(360, height * 0.5)} />
      <Text style={styles.pin}>{gameID}</Text>
      <Text style={styles.url}>{origin}</Text>
      {isLocalOnly ? (
        <Text style={styles.warning}>Open deze pagina via het wifi-adres van de laptop, niet via localhost.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  title: { fontFamily: 'dogicapixelbold', fontSize: 22, color: '#2C3E50', textAlign: 'center' },
  pin: { fontFamily: 'dogicapixelbold', fontSize: 40, color: '#1BA39C' },
  url: { fontFamily: 'dogicapixel', fontSize: 12, color: '#2C3E50' },
  warning: { fontFamily: 'dogicapixel', fontSize: 11, color: '#A93226', maxWidth: 360, textAlign: 'center' },
});
