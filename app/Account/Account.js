import React, { useState, useEffect } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Header from '../shared/components/Header/Header';
import {
  BADGE_OPTIONS,
  DEFAULT_STATS,
  getProfile,
  getStats,
  resetAccountData,
  saveProfile,
  saveStats,
} from '../shared/storage/userSettings';
import { MODEL_OPTIONS } from '../GameScreen/constants/modelOptions';
import { useTranslation } from '../shared/i18n/useTranslation';

export default function Account({ navigation }) {
  const [userName, setUserName] = useState('');
  const [selectedBadge, setSelectedBadge] = useState('legend');
  const [selectedVehicle, setSelectedVehicle] = useState('barrel_roadster');
  const [stats, setStats] = useState(DEFAULT_STATS);
  const [saveBanner, setSaveBanner] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const { t, tc } = useTranslation();

  useEffect(() => {
    loadAccountData();
    const unsubscribeFocus = navigation.addListener('focus', loadAccountData);

    const unsubscribeBeforeRemove = navigation.addListener('beforeRemove', (e) => {
      if (e.data.action.type === 'GO_BACK' || e.data.action.type === 'POP') {
        e.preventDefault();
        navigation.navigate('Home');
      }
    });

    return () => {
      unsubscribeFocus();
      unsubscribeBeforeRemove();
    };
  }, [navigation]);

  const loadAccountData = async () => {
    try {
      const [profileData, statsData] = await Promise.all([
        getProfile(),
        getStats(),
      ]);

      setUserName(profileData.name || '');
      setSelectedBadge(profileData.badge || 'legend');
      setSelectedVehicle(profileData.preferredVehicle || 'barrel_roadster');
      setStats(statsData || DEFAULT_STATS);
    } catch (error) {
      console.warn('Error loading account info:', error);
    }
  };

  const handleSaveProfile = async () => {
    Keyboard.dismiss();
    setIsSaving(true);
    try {
      await saveProfile({
        name: userName.trim(),
        badge: selectedBadge,
        preferredVehicle: selectedVehicle,
      });

      setSaveBanner('account.banner.saved');
      setTimeout(() => setSaveBanner(''), 2500);
    } catch (error) {
      Alert.alert(t('account.saveFailedTitle'), t('account.saveFailedMessage'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetStats = () => {
    Alert.alert(
      t('account.resetStatsTitle'),
      t('account.resetStatsMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('account.reset'),
          style: 'destructive',
          onPress: async () => {
            await saveStats(DEFAULT_STATS);
            setStats(DEFAULT_STATS);
            setSaveBanner('account.banner.statsReset');
            setTimeout(() => setSaveBanner(''), 2500);
          },
        },
      ]
    );
  };

  const handleResetAll = () => {
    Alert.alert(
      t('account.resetAllTitle'),
      t('account.resetAllMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('account.clearAll'),
          style: 'destructive',
          onPress: async () => {
            await resetAccountData();
            await loadAccountData();
            setSaveBanner('account.banner.dataCleared');
            setTimeout(() => setSaveBanner(''), 2500);
          },
        },
      ]
    );
  };

  const activeBadgeInfo = BADGE_OPTIONS.find((b) => b.id === selectedBadge) || BADGE_OPTIONS[0];

  return (
    <SafeAreaView style={styles.container}>
      <Header
        navigation={navigation}
        showBackButton
        title={t('account.title')}
        activeScreen="account"
        onBackPress={() => navigation.navigate('Home')}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}
      >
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

          {/* Identity Card */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{t('account.identity')}</Text>
            </View>

            <View style={styles.avatarPreviewRow}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarEmoji}>{activeBadgeInfo.emoji}</Text>
              </View>
              <View style={styles.avatarTextCol}>
                <Text style={styles.avatarBadgeLabel}>{tc(activeBadgeInfo.label)}</Text>
                <Text style={styles.avatarSubtext}>{tc(activeBadgeInfo.description)}</Text>
              </View>
            </View>

            <Text style={styles.fieldLabel}>{t('account.defaultUsername')}</Text>
            <TextInput
              style={styles.textInput}
              value={userName}
              onChangeText={setUserName}
              placeholder={t('account.usernamePlaceholder')}
              placeholderTextColor="#999"
              maxLength={18}
              autoCapitalize="words"
            />
            <Text style={styles.fieldHint}>
              {t('account.usernameHint')}
            </Text>

            <Text style={[styles.fieldLabel, { marginTop: 16 }]}>{t('account.chooseTitle')}</Text>
            <View style={styles.badgeGrid}>
              {BADGE_OPTIONS.map((badge) => {
                const isSelected = selectedBadge === badge.id;
                return (
                  <TouchableOpacity
                    key={badge.id}
                    style={[styles.badgeChip, isSelected && styles.badgeChipSelected]}
                    onPress={() => setSelectedBadge(badge.id)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.badgeChipEmoji}>{badge.emoji}</Text>
                    <Text style={[styles.badgeChipText, isSelected && styles.badgeChipTextSelected]}>
                      {tc(badge.label)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.fieldLabel, { marginTop: 16 }]}>{t('account.favoriteVehicle')}</Text>
            <ScrollView
              horizontal
              nestedScrollEnabled={true}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.vehicleScroll}
            >
              {MODEL_OPTIONS.map((model) => {
                const isSelected = selectedVehicle === model.id;
                return (
                  <TouchableOpacity
                    key={model.id}
                    style={[styles.vehicleChip, isSelected && styles.vehicleChipSelected]}
                    onPress={() => setSelectedVehicle(model.id)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.vehicleChipEmoji}>🚗</Text>
                    <Text style={[styles.vehicleChipLabel, isSelected && styles.vehicleChipLabelSelected]}>
                      {model.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={[styles.primaryButton, isSaving && styles.buttonDisabled]}
              onPress={handleSaveProfile}
              disabled={isSaving}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryButtonText}>
                {isSaving ? t('account.saving') : t('account.saveProfile')}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Tour Career Statistics */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{t('account.statsTitle')}</Text>
            </View>

            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statEmoji}>🏆</Text>
                <Text style={styles.statValue}>{stats.toursCompleted}</Text>
                <Text style={styles.statLabel}>{t('account.stats.tours')}</Text>
              </View>

              <View style={styles.statBox}>
                <Text style={styles.statEmoji}>🎯</Text>
                <Text style={styles.statValue}>{stats.challengesCompleted}</Text>
                <Text style={styles.statLabel}>{t('account.stats.challenges')}</Text>
              </View>

              <View style={styles.statBox}>
                <Text style={styles.statEmoji}>🍻</Text>
                <Text style={styles.statValue}>{stats.sipsLogged}</Text>
                <Text style={styles.statLabel}>{t('account.stats.sips')}</Text>
              </View>

              <View style={styles.statBox}>
                <Text style={styles.statEmoji}>🎲</Text>
                <Text style={styles.statValue}>{stats.diceRolls}</Text>
                <Text style={styles.statLabel}>{t('account.stats.dice')}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={handleResetStats}
              activeOpacity={0.8}
            >
              <Text style={styles.secondaryButtonText}>{t('account.resetStats')}</Text>
            </TouchableOpacity>
          </View>

          {/* Account Reset */}
          <View style={[styles.card, styles.dangerCard]}>
            <Text style={styles.dangerTitle}>{t('account.dangerZone')}</Text>
            <Text style={styles.dangerSubtext}>
              {t('account.dangerText')}
            </Text>
            <TouchableOpacity
              style={styles.dangerButton}
              onPress={handleResetAll}
              activeOpacity={0.8}
            >
              <Text style={styles.dangerButtonText}>{t('account.eraseData')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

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
  keyboardView: {
    flex: 1,
    width: '100%',
    ...Platform.select({
      web: {
        height: '100%',
        maxHeight: '100%',
        minHeight: 0,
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
    fontSize: 13,
    color: '#2C3E50',
  },
  avatarPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF1CD',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#2C3E50',
    padding: 12,
    marginBottom: 16,
  },
  avatarCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FFFFFF',
    borderWidth: 2.5,
    borderColor: '#2C3E50',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatarEmoji: {
    fontSize: 26,
  },
  avatarTextCol: {
    flex: 1,
  },
  avatarBadgeLabel: {
    fontFamily: 'dogicapixelbold',
    fontSize: 12,
    color: '#2C3E50',
    marginBottom: 4,
  },
  avatarSubtext: {
    fontSize: 11,
    color: '#555',
  },
  fieldLabel: {
    fontFamily: 'dogicapixelbold',
    fontSize: 9.5,
    color: '#2C3E50',
    marginBottom: 8,
  },
  fieldHint: {
    fontSize: 10,
    color: '#777',
    marginTop: 6,
  },
  textInput: {
    width: '100%',
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#2C3E50',
    backgroundColor: '#FAF3E0',
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '600',
    color: '#2C3E50',
  },
  badgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  badgeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FAF3E0',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#CCC',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  badgeChipSelected: {
    backgroundColor: '#FFF1CD',
    borderColor: '#2C3E50',
    borderWidth: 2.5,
  },
  badgeChipEmoji: {
    fontSize: 14,
    marginRight: 6,
  },
  badgeChipText: {
    fontSize: 11,
    color: '#555',
    fontWeight: '600',
  },
  badgeChipTextSelected: {
    color: '#2C3E50',
    fontWeight: 'bold',
  },
  vehicleScroll: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 4,
  },
  vehicleChip: {
    backgroundColor: '#FAF3E0',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#CCC',
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  vehicleChipSelected: {
    backgroundColor: '#1BA39C',
    borderColor: '#2C3E50',
    borderWidth: 2.5,
  },
  vehicleChipEmoji: {
    fontSize: 16,
    marginBottom: 2,
  },
  vehicleChipLabel: {
    fontSize: 10,
    color: '#555',
    fontWeight: '600',
  },
  vehicleChipLabelSelected: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  primaryButton: {
    backgroundColor: '#1BA39C',
    borderRadius: 12,
    borderWidth: 2.5,
    borderColor: '#2C3E50',
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    shadowColor: '#2C3E50',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  primaryButtonText: {
    fontFamily: 'dogicapixelbold',
    fontSize: 12,
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  statBox: {
    width: '48%',
    backgroundColor: '#FAF3E0',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#2C3E50',
    padding: 10,
    alignItems: 'center',
  },
  statEmoji: {
    fontSize: 22,
    marginBottom: 4,
  },
  statValue: {
    fontFamily: 'dogicapixelbold',
    fontSize: 18,
    color: '#2C3E50',
    marginBottom: 2,
  },
  statLabel: {
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    color: '#666',
    textAlign: 'center',
    marginBottom: 8,
  },
  secondaryButton: {
    backgroundColor: '#FFF1CD',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#2C3E50',
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontFamily: 'dogicapixelbold',
    fontSize: 9.5,
    color: '#2C3E50',
  },
  dangerCard: {
    borderColor: '#D71920',
    backgroundColor: '#FFF5F5',
  },
  dangerTitle: {
    fontFamily: 'dogicapixelbold',
    fontSize: 11,
    color: '#D71920',
    marginBottom: 6,
  },
  dangerSubtext: {
    fontSize: 11,
    color: '#666',
    marginBottom: 12,
  },
  dangerButton: {
    backgroundColor: '#D71920',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#2C3E50',
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerButtonText: {
    fontFamily: 'dogicapixelbold',
    fontSize: 10,
    color: '#FFFFFF',
  },
});
