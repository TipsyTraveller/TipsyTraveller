import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import {
  isFullscreenActive,
  isFullscreenSupported,
  subscribeFullscreen,
  toggleFullscreen,
} from './fullscreen';
import { useTranslation } from '../shared/i18n/useTranslation';

const ENTER_FULLSCREEN_PATH = 'M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z';
const EXIT_FULLSCREEN_PATH = 'M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z';

/** Fullscreen toggle for the web host/TV view so a laptop fills a TV over HDMI. */
export default function FullscreenButton({
  size = 18,
  showLabel = false,
  style,
}) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const supported = Platform.OS === 'web' && isFullscreenSupported();
  const [active, setActive] = useState(() => (supported ? isFullscreenActive() : false));

  useEffect(() => {
    if (!supported) return undefined;
    setActive(isFullscreenActive());
    return subscribeFullscreen(setActive);
  }, [supported]);

  if (!supported) return null;

  const displayLabel = showLabel && !active && width >= 500;

  return (
    <Pressable
      accessibilityLabel={active ? t('tv.fullscreen.exit') : t('tv.fullscreen.enter')}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      hitSlop={8}
      onPress={() => { toggleFullscreen(); }}
      style={({ pressed }) => [
        styles.button,
        style,
        active && styles.buttonActive,
        pressed && styles.pressed,
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path
          d={active ? EXIT_FULLSCREEN_PATH : ENTER_FULLSCREEN_PATH}
          fill={active ? '#FFFFFF' : '#2C3E50'}
        />
      </Svg>
      {displayLabel ? <Text style={styles.label}>{t('tv.fullscreen.label')}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 36,
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 9,
    borderWidth: 1,
    borderColor: '#2C3E50',
    borderRadius: 8,
    backgroundColor: '#FFF1CD',
    ...Platform.select({
      web: {
        cursor: 'pointer',
        userSelect: 'none',
      },
    }),
  },
  buttonActive: {
    backgroundColor: '#1BA39C',
  },
  label: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 7,
  },
  pressed: {
    opacity: 0.8,
  },
});
