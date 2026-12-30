import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../../shared/i18n/useTranslation';

/** Spectator screen: room code and who has bet. */
export default function TvPanel({ betTeams = [], roomCode }) {
  const { t } = useTranslation();
  return (
    <View pointerEvents="none" style={styles.panel}>
      <Text style={styles.label}>{t('hud.tv.room', { code: roomCode })}</Text>
      {betTeams.map((team) => <Text key={team} style={styles.line}>{t('hud.tv.hasBet', { team })}</Text>)}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute', left: 10, bottom: 10, padding: 12, gap: 8, zIndex: 800, elevation: 80,
    backgroundColor: '#FFF1CD', borderColor: '#223144', borderWidth: 2, borderRadius: 12,
  },
  label: { fontFamily: 'dogicapixelbold', fontSize: 14, color: '#223144' },
  line: { fontFamily: 'dogicapixel', fontSize: 12, color: '#223144' },
});
