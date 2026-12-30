import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Modal, Pressable, StyleSheet, Text, View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { castRoomToTv, setRoomTv, watchTvs } from './tvCast';
import { TV_ADDRESS } from './castChannel';
import useChromecast from './useChromecast';
import { useTranslation } from '../shared/i18n/useTranslation';

const START_TIMEOUT_MS = 45000;

const CAST_PATH = 'M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm0-4v2'
  + 'c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11zM21 3H3c-1.1 0-2 .9-2 2v3h2V5h18v14h-7v2h7'
  + 'c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z';

/** Cast icon for the host phone: opens the room on a Chromecast, or on a TV that already runs the app. */
export default function CastButton({ connected, gameID, size = 24, style }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [tvs, setTvs] = useState([]);
  const [sentTo, setSentTo] = useState(null);
  const [failed, setFailed] = useState(false);
  const chromecast = useChromecast({
    connected,
    gameID,
    onEnded: () => { setRoomTv(gameID, false).catch(() => {}); },
    onFailed: () => {
      setFailed(true);
      if (!connected) chromecast.stop().catch(() => {});
    },
  });
  const { ChooserAnchor, isStarting, stop } = chromecast;
  const isWaiting = isStarting && !connected && !failed;

  useEffect(() => {
    if (!open) return undefined;
    setSentTo(null);
    setFailed(false);
    return watchTvs(setTvs, () => setFailed(true));
  }, [open]);

  // The TV itself reports that it shows the room.
  useEffect(() => {
    if (connected && (sentTo || isStarting)) setOpen(false);
  }, [connected, isStarting, sentTo]);

  // A Chromecast that opens the page but never shows the room may not block another try.
  useEffect(() => {
    if (!isWaiting) return undefined;
    const timeout = setTimeout(() => {
      setFailed(true);
      stop().catch(() => {});
    }, START_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [isWaiting, stop]);

  const chooseChromecast = () => {
    setFailed(false);
    chromecast.choose().then((shown) => { if (!shown) setFailed(true); }, () => setFailed(true));
  };

  const cast = (code) => {
    setSentTo(code);
    setFailed(false);
    castRoomToTv(code, gameID).catch(() => {
      setSentTo(null);
      setFailed(true);
    });
  };

  const disconnect = () => {
    stop().catch(() => {});
    setRoomTv(gameID, false).then(() => setOpen(false), () => setFailed(true));
  };

  return (
    <>
      <Pressable
        accessibilityLabel={connected ? t('tv.cast.connectedLabel') : t('tv.cast.castLabel')}
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.icon, style, connected && styles.iconConnected, pressed && styles.pressed]}
      >
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d={CAST_PATH} fill={connected ? '#FFFFFF' : '#2C3E50'} />
        </Svg>
      </Pressable>
      {ChooserAnchor ? <ChooserAnchor pointerEvents="none" style={styles.anchor} /> : null}
      <Modal
        animationType="fade"
        onRequestClose={() => setOpen(false)}
        supportedOrientations={['portrait', 'landscape']}
        transparent
        visible={open}
      >
        <View style={styles.backdrop}>
          <View accessibilityViewIsModal style={styles.card}>
            <Text style={styles.title}>{t('tv.cast.title')}</Text>
            {connected ? <Text style={styles.copy}>{t('tv.cast.showing')}</Text> : null}
            {chromecast.isAvailable && !connected ? (
              <>
                <Text style={styles.copy}>
                  {isWaiting ? t('tv.cast.starting') : t('tv.cast.sameWifi')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={isWaiting}
                  onPress={chooseChromecast}
                  style={({ pressed }) => [styles.button, styles.tv, pressed && styles.pressed]}
                >
                  {isWaiting ? <ActivityIndicator color="#FFFFFF" size="small" /> : null}
                  <Text style={styles.tvText}>{isWaiting ? t('tv.cast.connecting') : t('tv.cast.chooseChromecast')}</Text>
                </Pressable>
              </>
            ) : null}
            {tvs.length ? (
              <>
                <Text style={styles.copy}>{t('tv.cast.pickNumber')}</Text>
                {tvs.map((code) => (
                  <Pressable
                    key={code}
                    accessibilityRole="button"
                    disabled={Boolean(sentTo)}
                    onPress={() => cast(code)}
                    style={({ pressed }) => [styles.button, styles.tv, pressed && styles.pressed]}
                  >
                    <Text style={styles.tvText}>{`TV ${code}`}</Text>
                    {sentTo === code ? <ActivityIndicator color="#FFFFFF" size="small" /> : null}
                  </Pressable>
                ))}
              </>
            ) : !connected && !chromecast.isAvailable ? (
              <>
                <Text style={styles.copy}>{t('tv.cast.openOnLaptop')}</Text>
                <Text selectable style={styles.address}>{`${TV_ADDRESS}${gameID}`}</Text>
                <Text style={styles.copy}>{t('tv.cast.castFromMenu')}</Text>
              </>
            ) : null}
            {failed ? <Text style={styles.error}>{t('tv.cast.failed')}</Text> : null}
            {connected ? (
              <Pressable accessibilityRole="button" onPress={disconnect} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
                <Text style={styles.buttonText}>{t('tv.cast.continueWithout')}</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
              <Text style={styles.buttonText}>{t('tv.cast.close')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  icon: {
    minWidth: 40, minHeight: 32, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
    borderWidth: 1, borderColor: '#2C3E50', borderRadius: 8, backgroundColor: '#FFF1CD',
  },
  anchor: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  iconConnected: { backgroundColor: '#1BA39C' },
  pressed: { opacity: 0.8 },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(20, 38, 56, 0.85)' },
  card: {
    width: '100%', maxWidth: 360, gap: 12, padding: 18,
    borderWidth: 3, borderColor: '#111111', borderRadius: 18, backgroundColor: '#FFF1CD',
  },
  title: { fontFamily: 'dogicapixelbold', fontSize: 14, color: '#2C3E50', textAlign: 'center' },
  copy: { fontFamily: 'dogicapixel', fontSize: 10, lineHeight: 18, color: '#2C3E50', textAlign: 'center' },
  address: { fontFamily: 'dogicapixelbold', fontSize: 10, lineHeight: 18, color: '#1BA39C', textAlign: 'center' },
  error: { fontFamily: 'dogicapixelbold', fontSize: 9, lineHeight: 16, color: '#C8243B', textAlign: 'center' },
  button: {
    minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    borderWidth: 2, borderColor: '#111111', borderRadius: 10, backgroundColor: '#FFFFFF',
  },
  tv: { backgroundColor: '#1BA39C' },
  tvText: { fontFamily: 'dogicapixelbold', fontSize: 14, color: '#FFFFFF' },
  buttonText: { fontFamily: 'dogicapixelbold', fontSize: 10, color: '#2C3E50' },
});
