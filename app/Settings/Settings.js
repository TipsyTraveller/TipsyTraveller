import React, { useState, useEffect } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Header from '../shared/components/Header/Header';
import {
  DEFAULT_SETTINGS,
  getSettings,
  resetSettings,
  saveSettings,
} from '../shared/storage/userSettings';
import LanguageToggle from '../shared/components/LanguageToggle/LanguageToggle';
import { useTranslation } from '../shared/i18n/useTranslation';

export default function Settings({ navigation }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [saveBanner, setSaveBanner] = useState('');
  const [expandedSection, setExpandedSection] = useState(null);
  const { t } = useTranslation();

  useEffect(() => {
    loadCurrentSettings();

    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (e.data.action.type === 'GO_BACK' || e.data.action.type === 'POP') {
        e.preventDefault();
        navigation.navigate('Home');
      }
    });

    return unsubscribe;
  }, [navigation]);

  const loadCurrentSettings = async () => {
    const loaded = await getSettings();
    setSettings(loaded);
  };

  const handleUpdateToggle = async (key, value) => {
    const updated = { ...settings, [key]: value };
    setSettings(updated);
    await saveSettings({ [key]: value });
  };

  const handleResetSettings = () => {
    Alert.alert(
      t('settings.restoreTitle'),
      t('settings.restoreMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('settings.restoreConfirm'),
          style: 'destructive',
          onPress: async () => {
            const defaults = await resetSettings();
            setSettings(defaults);
            setSaveBanner('settings.restoredBanner');
            setTimeout(() => setSaveBanner(''), 2500);
          },
        },
      ]
    );
  };

  const toggleAccordion = (sectionKey) => {
    setExpandedSection((prev) => (prev === sectionKey ? null : sectionKey));
  };

  return (
    <SafeAreaView style={styles.container}>
      <Header
        navigation={navigation}
        showBackButton
        title={t('settings.title')}
        activeScreen="settings"
        onBackPress={() => navigation.navigate('Home')}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled={true}
        bounces={true}
        alwaysBounceVertical={true}
      >
        {/* Banner notification */}
        {Boolean(saveBanner) && (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>✓ {t(saveBanner)}</Text>
          </View>
        )}

        {/* Section: Language */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>{t('settings.language.title')}</Text>
          </View>

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingName}>{t('settings.language.name')}</Text>
              <Text style={styles.settingSubtext}>{t('settings.language.subtext')}</Text>
            </View>
            <LanguageToggle />
          </View>
        </View>

        {/* Section 1: Audio & Haptics */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>{t('settings.audio.title')}</Text>
          </View>

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingName}>{t('settings.audio.ambientMusic')}</Text>
              <Text style={styles.settingSubtext}>{t('settings.audio.ambientMusicSub')}</Text>
            </View>
            <Switch
              value={settings.ambientMusic}
              onValueChange={(val) => handleUpdateToggle('ambientMusic', val)}
              trackColor={{ false: '#CCC', true: '#1BA39C' }}
              thumbColor={settings.ambientMusic ? '#FFF1CD' : '#FFF'}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingName}>{t('settings.audio.haptic')}</Text>
              <Text style={styles.settingSubtext}>{t('settings.audio.hapticSub')}</Text>
            </View>
            <Switch
              value={settings.hapticFeedback}
              onValueChange={(val) => handleUpdateToggle('hapticFeedback', val)}
              trackColor={{ false: '#CCC', true: '#1BA39C' }}
              thumbColor={settings.hapticFeedback ? '#FFF1CD' : '#FFF'}
            />
          </View>
        </View>

        {/* Section 2: Room Rules */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>{t('settings.roomRules.title')}</Text>
          </View>
          <Text style={[styles.fieldHint, styles.fieldHintAboveField]}>
            {t('settings.roomRules.hint')}
          </Text>

          <Text style={styles.fieldLabel}>{t('settings.roomRules.timerPace')}</Text>
          <View style={styles.modeButtonGroup}>
            <TouchableOpacity
              style={[
                styles.modeButton,
                settings.challengeTimer === 'relaxed' && styles.modeButtonActive,
              ]}
              onPress={() => handleUpdateToggle('challengeTimer', 'relaxed')}
              activeOpacity={0.8}
            >
              <Text style={styles.modeButtonEmoji}>🏖️</Text>
              <Text
                style={[
                  styles.modeButtonText,
                  settings.challengeTimer === 'relaxed' && styles.modeButtonTextActive,
                ]}
              >
                {t('settings.roomRules.relaxed')}
              </Text>
              <Text style={styles.modeButtonDescription}>{t('settings.roomRules.relaxedSub')}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modeButton,
                settings.challengeTimer === 'speed' && styles.modeButtonActive,
              ]}
              onPress={() => handleUpdateToggle('challengeTimer', 'speed')}
              activeOpacity={0.8}
            >
              <Text style={styles.modeButtonEmoji}>⚡</Text>
              <Text
                style={[
                  styles.modeButtonText,
                  settings.challengeTimer === 'speed' && styles.modeButtonTextActive,
                ]}
              >
                {t('settings.roomRules.speed')}
              </Text>
              <Text style={styles.modeButtonDescription}>{t('settings.roomRules.speedSub')}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Section 3: Gameplay & 3D Board */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>{t('settings.gameplay.title')}</Text>
          </View>

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingName}>{t('settings.gameplay.fastDice')}</Text>
              <Text style={styles.settingSubtext}>{t('settings.gameplay.fastDiceSub')}</Text>
            </View>
            <Switch
              value={settings.fastDice}
              onValueChange={(val) => handleUpdateToggle('fastDice', val)}
              trackColor={{ false: '#CCC', true: '#1BA39C' }}
              thumbColor={settings.fastDice ? '#FFF1CD' : '#FFF'}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingName}>{t('settings.gameplay.cameraFollow')}</Text>
              <Text style={styles.settingSubtext}>{t('settings.gameplay.cameraFollowSub')}</Text>
            </View>
            <Switch
              value={settings.cameraFollow}
              onValueChange={(val) => handleUpdateToggle('cameraFollow', val)}
              trackColor={{ false: '#CCC', true: '#1BA39C' }}
              thumbColor={settings.cameraFollow ? '#FFF1CD' : '#FFF'}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingName}>{t('settings.gameplay.autoAdvance')}</Text>
              <Text style={styles.settingSubtext}>{t('settings.gameplay.autoAdvanceSub')}</Text>
            </View>
            <Switch
              value={settings.autoAdvanceTurn}
              onValueChange={(val) => handleUpdateToggle('autoAdvanceTurn', val)}
              trackColor={{ false: '#CCC', true: '#1BA39C' }}
              thumbColor={settings.autoAdvanceTurn ? '#FFF1CD' : '#FFF'}
            />
          </View>
        </View>

        {/* Section 4: How To Play Quick Guide */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>{t('settings.guide.title')}</Text>
          </View>

          <View style={styles.accordionContainer}>
            <TouchableOpacity
              style={styles.accordionHeader}
              onPress={() => toggleAccordion('rules_overview')}
              activeOpacity={0.8}
            >
              <Text style={styles.accordionTitle} {...ONE_LINE}>{t('settings.guide.diceTitle')}</Text>
              <Text style={styles.accordionArrow}>
                {expandedSection === 'rules_overview' ? '▲' : '▼'}
              </Text>
            </TouchableOpacity>
            {expandedSection === 'rules_overview' && (
              <View style={styles.accordionBody}>
                <Text style={styles.guideText}>
                  {t('settings.guide.diceBody')}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.accordionHeader}
              onPress={() => toggleAccordion('rules_challenges')}
              activeOpacity={0.8}
            >
              <Text style={styles.accordionTitle} {...ONE_LINE}>{t('settings.guide.challengesTitle')}</Text>
              <Text style={styles.accordionArrow}>
                {expandedSection === 'rules_challenges' ? '▲' : '▼'}
              </Text>
            </TouchableOpacity>
            {expandedSection === 'rules_challenges' && (
              <View style={styles.accordionBody}>
                <Text style={styles.guideText}>
                  {t('settings.guide.challengesBody')}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.accordionHeader}
              onPress={() => toggleAccordion('rules_kickflip')}
              activeOpacity={0.8}
            >
              <Text style={styles.accordionTitle} {...ONE_LINE}>{t('settings.guide.roadblocksTitle')}</Text>
              <Text style={styles.accordionArrow}>
                {expandedSection === 'rules_kickflip' ? '▲' : '▼'}
              </Text>
            </TouchableOpacity>
            {expandedSection === 'rules_kickflip' && (
              <View style={styles.accordionBody}>
                <Text style={styles.guideText}>
                  {t('settings.guide.roadblocksBody')}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.accordionHeader}
              onPress={() => toggleAccordion('rules_finish')}
              activeOpacity={0.8}
            >
              <Text style={styles.accordionTitle} {...ONE_LINE}>{t('settings.guide.finishTitle')}</Text>
              <Text style={styles.accordionArrow}>
                {expandedSection === 'rules_finish' ? '▲' : '▼'}
              </Text>
            </TouchableOpacity>
            {expandedSection === 'rules_finish' && (
              <View style={styles.accordionBody}>
                <Text style={styles.guideText}>
                  {t('settings.guide.finishBody')}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Section 5: App Information */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>{t('settings.about.title')}</Text>
          </View>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>{t('settings.about.version')}</Text>
            <Text style={styles.aboutValue} {...ONE_LINE}>1.0.0 (Expo SDK 58)</Text>
          </View>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>{t('settings.about.engine')}</Text>
            <Text style={styles.aboutValue} {...ONE_LINE}>React Three Fiber / Three.js</Text>
          </View>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>{t('settings.about.backend')}</Text>
            <Text style={styles.aboutValue} {...ONE_LINE}>Firebase Realtime Database</Text>
          </View>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>{t('settings.about.typography')}</Text>
            <Text style={styles.aboutValue} {...ONE_LINE}>Dogica Pixel</Text>
          </View>
        </View>

        {/* Section 6: Restore Defaults */}
        <View style={[styles.card, styles.resetCard]}>
          <Text style={styles.resetTitle}>{t('settings.reset.title')}</Text>
          <Text style={styles.resetSubtext}>
            {t('settings.reset.text')}
          </Text>
          <TouchableOpacity
            style={styles.resetButton}
            onPress={handleResetSettings}
            activeOpacity={0.8}
          >
            <Text style={styles.resetButtonText}>{t('settings.reset.button')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// Native shrinks a long label to fit one line. React Native Web ignores adjustsFontSizeToFit and
// would cut the label off instead, so on web it keeps wrapping.
const ONE_LINE = Platform.OS === 'web'
  ? {}
  : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.7 };

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF3E0',
    ...Platform.select({
      web: {
        height: '100%',
        maxHeight: '100vh',
        overflow: 'hidden',
      },
    }),
  },
  scroll: {
    flex: 1,
    width: '100%',
    ...Platform.select({
      web: {
        height: '100%',
        maxHeight: '100%',
        minHeight: 0,
        overflowY: 'auto',
      },
    }),
  },
  scrollContent: {
    flexGrow: 1,
    width: '100%',
    paddingHorizontal: 16,
    paddingBottom: 40,
    alignItems: 'center',
    ...Platform.select({
      web: {
        minHeight: '100%',
      },
    }),
  },
  banner: {
    backgroundColor: '#1BA39C',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
    marginBottom: 16,
    width: '100%',
    maxWidth: 520,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#2C3E50',
  },
  bannerText: {
    color: '#FFFFFF',
    fontFamily: 'dogicapixelbold',
    fontSize: 11,
    textAlign: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 3,
    borderColor: '#2C3E50',
    padding: 16,
    marginBottom: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#2C3E50',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
      },
      android: {
        elevation: 4,
      },
      web: {
        boxShadow: '0px 4px 10px rgba(44, 62, 80, 0.15)',
      },
    }),
  },
  cardHeader: {
    borderBottomWidth: 2,
    borderBottomColor: '#FAF3E0',
    paddingBottom: 10,
    marginBottom: 14,
  },
  cardTitle: {
    fontFamily: 'dogicapixelbold',
    fontSize: 12.5,
    color: '#2C3E50',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  settingInfo: {
    flex: 1,
    paddingRight: 16,
  },
  settingName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 3,
  },
  settingSubtext: {
    fontSize: 11,
    color: '#666',
    lineHeight: 15,
  },
  divider: {
    height: 1,
    backgroundColor: '#EAEAEA',
    marginVertical: 10,
  },
  fieldLabel: {
    fontFamily: 'dogicapixelbold',
    fontSize: 9.5,
    color: '#2C3E50',
    marginBottom: 8,
  },
  fieldHint: {
    fontSize: 10.5,
    color: '#666',
    marginTop: 8,
    fontStyle: 'italic',
  },
  fieldHintAboveField: {
    marginTop: 0,
    marginBottom: 14,
  },
  modeButtonGroup: {
    flexDirection: 'row',
    gap: 10,
  },
  modeButton: {
    flex: 1,
    backgroundColor: '#FAF3E0',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#CCC',
    padding: 12,
    alignItems: 'center',
  },
  modeButtonActive: {
    backgroundColor: '#FFF1CD',
    borderColor: '#2C3E50',
    borderWidth: 2.5,
  },
  modeButtonEmoji: {
    fontSize: 22,
    marginBottom: 4,
  },
  modeButtonText: {
    fontFamily: 'dogicapixelbold',
    fontSize: 9.5,
    color: '#555',
    marginBottom: 4,
    textAlign: 'center',
  },
  modeButtonTextActive: {
    color: '#2C3E50',
  },
  modeButtonDescription: {
    fontSize: 9.5,
    color: '#777',
    textAlign: 'center',
  },
  accordionContainer: {
    gap: 8,
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FAF3E0',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#2C3E50',
    padding: 12,
  },
  accordionTitle: {
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
    color: '#2C3E50',
    flex: 1,
  },
  accordionArrow: {
    fontSize: 12,
    color: '#2C3E50',
    marginLeft: 8,
  },
  accordionBody: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#E0D8C0',
    padding: 12,
    marginTop: 2,
  },
  guideText: {
    fontSize: 11.5,
    color: '#2C3E50',
    lineHeight: 18,
  },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
  },
  aboutLabel: {
    fontSize: 12,
    color: '#666',
  },
  aboutValue: {
    fontFamily: 'dogicapixelbold',
    fontSize: 9.5,
    color: '#2C3E50',
    flex: 1,
    marginLeft: 12,
    textAlign: 'right',
  },
  resetCard: {
    borderColor: '#D71920',
    backgroundColor: '#FFF5F5',
  },
  resetTitle: {
    fontFamily: 'dogicapixelbold',
    fontSize: 11,
    color: '#D71920',
    marginBottom: 6,
  },
  resetSubtext: {
    fontSize: 11,
    color: '#666',
    marginBottom: 12,
  },
  resetButton: {
    backgroundColor: '#D71920',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#2C3E50',
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetButtonText: {
    fontFamily: 'dogicapixelbold',
    fontSize: 9.5,
    color: '#FFFFFF',
  },
});
