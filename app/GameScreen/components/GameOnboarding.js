import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../../shared/i18n/useTranslation';

// The texts live in the `hud.onboarding.pages` translations, one group per key.
const PAGES = [
  { key: 'leader', icon: '📱' },
  { key: 'turn', icon: '🎲' },
  { key: 'roadblocks', icon: '🚧' },
  { key: 'reconnect', icon: '↻' },
];

export default function GameOnboarding({ onDismiss, visible }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { t } = useTranslation();
  const [pageIndex, setPageIndex] = useState(0);

  useEffect(() => {
    if (visible) setPageIndex(0);
  }, [visible]);

  const page = PAGES[pageIndex];
  const isLast = pageIndex === PAGES.length - 1;
  const cardWidth = Math.min(590, Math.max(280, width - insets.left - insets.right - 48));

  if (!visible) return null;

  return (
    <View
      accessibilityViewIsModal
      pointerEvents="auto"
      style={[
        styles.overlay,
        {
          paddingTop: Math.max(16, insets.top + 12),
          paddingBottom: Math.max(16, insets.bottom + 12),
          paddingLeft: Math.max(24, insets.left + 16),
          paddingRight: Math.max(24, insets.right + 16),
        },
      ]}
    >
      <View style={[styles.card, { width: cardWidth }]}>
        <Pressable accessibilityLabel={t('hud.onboarding.skipA11y')} onPress={onDismiss} style={styles.skipButton}>
          <Text style={styles.skipText}>{t('hud.onboarding.skip')}</Text>
        </Pressable>
        <Text style={styles.icon}>{page.icon}</Text>
        <Text style={styles.eyebrow}>{t(`hud.onboarding.pages.${page.key}.eyebrow`)}</Text>
        <Text style={styles.title}>{t(`hud.onboarding.pages.${page.key}.title`)}</Text>
        <Text style={styles.body}>{t(`hud.onboarding.pages.${page.key}.body`)}</Text>
        <View style={styles.footer}>
          <View style={styles.dots}>
            {PAGES.map((item, index) => (
              <View key={item.key} style={[styles.dot, index === pageIndex && styles.dotActive]} />
            ))}
          </View>
          <Pressable
            accessibilityLabel={t(isLast ? 'hud.onboarding.startA11y' : 'hud.onboarding.nextA11y')}
            onPress={() => (isLast ? onDismiss() : setPageIndex((index) => index + 1))}
            style={({ pressed }) => [styles.nextButton, pressed && styles.pressed]}
          >
            <Text style={styles.nextText}>{t(isLast ? 'hud.onboarding.start' : 'hud.onboarding.next')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#24747A',
    zIndex: 70,
    elevation: 70,
  },
  card: {
    minHeight: 250,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF1CD',
    borderWidth: 3,
    borderColor: '#111111',
    borderRadius: 18,
    paddingHorizontal: 34,
    paddingVertical: 20,
  },
  skipButton: { position: 'absolute', right: 14, top: 12, padding: 8 },
  skipText: { fontFamily: 'dogicapixelbold', fontSize: 9, color: '#59636A' },
  icon: { fontSize: 38, marginBottom: 8 },
  eyebrow: { fontFamily: 'dogicapixelbold', fontSize: 9, color: '#E8412F', marginBottom: 8 },
  title: { fontFamily: 'dogicapixelbold', fontSize: 20, color: '#223144', textAlign: 'center', marginBottom: 12 },
  body: { maxWidth: 500, fontSize: 14, lineHeight: 21, color: '#2C3E50', textAlign: 'center' },
  footer: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22 },
  dots: { flexDirection: 'row', gap: 7 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#C8BFA6' },
  dotActive: { width: 22, backgroundColor: '#1BA39C' },
  nextButton: { minWidth: 116, alignItems: 'center', backgroundColor: '#E8412F', borderWidth: 2, borderColor: '#111111', borderRadius: 9, paddingHorizontal: 16, paddingVertical: 12 },
  nextText: { fontFamily: 'dogicapixelbold', fontSize: 10, color: '#FFFFFF' },
  pressed: { opacity: 0.82, transform: [{ translateY: 1 }] },
});
