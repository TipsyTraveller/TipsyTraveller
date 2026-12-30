import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import QrCode from '../shared/components/QrCode';
import { useTranslation } from '../shared/i18n/useTranslation';

const getOrigin = () => (Platform.OS === 'web' ? window.location.origin : '');

/** Room code for players with the app, plus a QR code that opens the browser version. */
export default function JoinPanel({ gameID }) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const origin = getOrigin();
  // Phones cannot reach the laptop through localhost, so there the browser version is not offered.
  const canJoinInBrowser = Boolean(origin) && !/\/\/(localhost|127\.0\.0\.1)/.test(origin);

  return (
    <View style={styles.column}>
      <Text style={styles.title}>{t('tv.join.title')}</Text>
      <Text style={styles.copy}>{t('tv.join.copy', { button: t('home.joinGame') })}</Text>
      <Text style={styles.pin}>{gameID}</Text>
      {canJoinInBrowser ? (
        <>
          <Text style={styles.copy}>{t('tv.join.browser')}</Text>
          <QrCode value={`${origin}/?pin=${gameID}`} size={Math.min(200, height * 0.3)} />
          <Text style={styles.url}>{origin}</Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { alignItems: 'center', justifyContent: 'center', gap: 14, maxWidth: 380 },
  title: { fontFamily: 'dogicapixelbold', fontSize: 26, color: '#2C3E50', textAlign: 'center' },
  copy: { fontFamily: 'dogicapixel', fontSize: 12, lineHeight: 20, color: '#2C3E50', textAlign: 'center' },
  pin: { fontFamily: 'dogicapixelbold', fontSize: 64, color: '#1BA39C' },
  url: { fontFamily: 'dogicapixel', fontSize: 10, color: '#2C3E50' },
});
