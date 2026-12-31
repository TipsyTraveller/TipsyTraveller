import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { get, onValue, ref, runTransaction } from 'firebase/database';
import { useFrame } from '@react-three/fiber/native';
import GameCanvas from '../shared/components/GameCanvas';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { db } from '../../firebaseConfig';
import Header from '../shared/components/Header/Header';
import VehicleModel from '../GameScreen/components/VehicleModel';
import { preloadBoardAssets } from '../GameScreen/constants/boardAssets';
import { GAME_PIECES, getTeamLabel as getGameTeamLabel } from '../GameScreen/constants/gamePieces';
import { isChristmasGame } from '../GameScreen/constants/christmasEvent';
import { getModelOptionsForGame, MODEL_OPTIONS } from '../GameScreen/constants/modelOptions';
import { createInitialGameplay } from '../GameScreen/gameplayState';
import { getProfile } from '../shared/storage/userSettings';
import { getLobbyReadiness, getRequiredTeamKeys } from '../Lobby/lobbyState';
import { runBetaRoomAction } from '../Lobby/lobbyService';
import { useTranslation } from '../shared/i18n/useTranslation';
import {
  getInitialSelectionTeamName,
  isDefaultTeamName,
  isTeamNameValidForGame,
  normalizeTeamName,
} from './teamName';
import {
  getInitialVehicleIndex,
  getVehicleTakenByTeam,
  isTeamSelectionReady,
  reduceVehicleSelection,
  transactVehicleSelection,
} from './vehicleSelection';

const getTeamColor = (teamKey) => (
  GAME_PIECES.find((team) => team.id === teamKey)?.color || '#d71920'
);

export default function CharacterSelection({ navigation, route }) {
  const { gameID, gameData: initialGameData, teamMembers } = route.params;
  const [liveGameData, setLiveGameData] = useState(initialGameData || {});
  const [isTeamLeader, setIsTeamLeader] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [playerTeam, setPlayerTeam] = useState(null);
  const [selectedModelIndex, setSelectedModelIndex] = useState(0);
  const [teamName, setTeamName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [gameDataToStart, setGameDataToStart] = useState(null);
  const { height } = useWindowDimensions();
  const hasNavigatedRef = useRef(false);
  const initialGameplayRef = useRef(null);
  const isChristmas = isChristmasGame(liveGameData);
  const modelOptions = getModelOptionsForGame(liveGameData);
  const safeSelectedModelIndex = selectedModelIndex < modelOptions.length ? selectedModelIndex : 0;
  const selectedModel = modelOptions[safeSelectedModelIndex];
  const confirmedModelIdRef = useRef(null);
  const liveGameDataRef = useRef(liveGameData);
  liveGameDataRef.current = liveGameData;
  const hasManuallyBrowsedRef = useRef(false);
  const initializedSelectionKeyRef = useRef(null);
  const { t } = useTranslation();

  useEffect(() => {
    preloadBoardAssets();
  }, []);

  useEffect(() => {
    if (!playerTeam) return undefined;
    const initKey = `${gameID}:${playerTeam}:${isChristmas ? 'christmas' : 'standard'}`;
    if (initializedSelectionKeyRef.current === initKey) return undefined;
    let active = true;
    getProfile().then((profile) => {
      if (!active || initializedSelectionKeyRef.current === initKey) return;
      initializedSelectionKeyRef.current = initKey;
      if (confirmedModelIdRef.current || hasManuallyBrowsedRef.current) return;
      setSelectedModelIndex((currentIndex) => getInitialVehicleIndex({
        gameData: liveGameDataRef.current,
        modelOptions,
        teamKey: playerTeam,
        preferredVehicleId: profile.preferredVehicle,
        currentIndex,
      }));
    });
    return () => { active = false; };
  }, [gameID, isChristmas, modelOptions, playerTeam]);

  const requiredTeamKeys = useMemo(
    () => getRequiredTeamKeys(liveGameData),
    [liveGameData?.betaScenario, liveGameData?.nrOfPlayers]
  );
  const allTeamsReady = requiredTeamKeys.every(
    (teamKey) => isTeamSelectionReady(liveGameData, teamKey)
  );
  const readyTeamCount = requiredTeamKeys.filter(
    (teamKey) => isTeamSelectionReady(liveGameData, teamKey)
  ).length;
  const confirmedModelId = playerTeam
    ? liveGameData?.teamModels?.[playerTeam]
    : null;
  confirmedModelIdRef.current = confirmedModelId;
  const confirmedTeamName = playerTeam
    ? liveGameData?.teamNames?.[playerTeam]
    : null;
  const takenByTeam = getVehicleTakenByTeam(liveGameData, selectedModel?.id, playerTeam);
  const takenByTeamLabel = takenByTeam ? getGameTeamLabel(liveGameData, takenByTeam) : null;

  useEffect(() => {
    const identifyPlayer = async () => {
      const deviceID = await AsyncStorage.getItem('deviceID');
      if (!deviceID) return;

      let foundTeamKey = null;
      let foundTeamLeader = false;

      requiredTeamKeys.forEach((teamKey) => {
        const team = teamMembers?.[teamKey];
        if (!team || typeof team !== 'object') return;

        Object.values(team).forEach((player) => {
          if (player.deviceID === deviceID) {
            foundTeamKey = teamKey;
            foundTeamLeader = Boolean(player.isLeader);
          }
        });
      });

      setPlayerTeam(foundTeamKey);
      setIsTeamLeader(foundTeamLeader);
      setIsHost(liveGameData?.hostDeviceID === deviceID);
    };

    identifyPlayer();
  }, [liveGameData?.hostDeviceID, requiredTeamKeys, teamMembers]);

  useEffect(() => {
    hasNavigatedRef.current = false;
    initialGameplayRef.current = null;
    hasManuallyBrowsedRef.current = false;
    initializedSelectionKeyRef.current = null;
    setGameDataToStart(null);
    setLiveGameData(initialGameData || {});

    if (gameID === 'DEV-MOCK') return undefined;

    const gameRef = ref(db, `games/${gameID}`);
    const unsubscribe = onValue(gameRef, (snapshot) => {
      if (!snapshot.exists()) return;

      const nextGameData = snapshot.val();
      setLiveGameData(nextGameData);

      if (nextGameData.status === 'game' && !hasNavigatedRef.current) {
        hasNavigatedRef.current = true;
        setGameDataToStart(nextGameData);
      }
    });

    return unsubscribe;
  }, [gameID, initialGameData, navigation, teamMembers]);

  useEffect(() => {
    if (!gameDataToStart) return undefined;

    // Native devices can fail to create the board's Expo GL context while the
    // vehicle-preview context is still being removed. Rendering the loading
    // state first gives React a frame to unmount that Canvas before the new
    // screen creates its own one.
    const frame = requestAnimationFrame(() => {
      navigation.replace('GameScreen', {
        gameID,
        gameData: gameDataToStart,
        teamMembers,
        tv: route.params.tv,
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [gameDataToStart, gameID, navigation, teamMembers]);

  useEffect(() => {
    if (!playerTeam || !confirmedModelId) return;

    const confirmedIndex = modelOptions.findIndex(
      (model) => model.id === confirmedModelId
    );
    if (confirmedIndex >= 0) setSelectedModelIndex(confirmedIndex);
  }, [confirmedModelId, modelOptions, playerTeam]);

  useEffect(() => {
    if (!playerTeam) return;
    setTeamName((current) => getInitialSelectionTeamName(liveGameData, playerTeam, current));
  }, [confirmedTeamName, isChristmas, playerTeam]);

  useEffect(() => {
    if (!isHost || !allTeamsReady || liveGameData?.status !== 'characterSelection') {
      return;
    }

    const startedAt = Date.now();
    const startGame = async () => {
      if (liveGameData?.betaScenario) {
        const deviceID = await AsyncStorage.getItem('deviceID');
        await runBetaRoomAction({
          kind: 'beginGame', gameID, deviceID,
          initializeGameplay: (game, players) => {
            if (!initialGameplayRef.current) initialGameplayRef.current = createInitialGameplay(game, startedAt, players);
            return initialGameplayRef.current;
          },
        });
        return;
      }
      const playersSnapshot = await get(ref(db, `players/${gameID}`));
      await runTransaction(ref(db, `games/${gameID}`), (currentGame) => {
        if (!currentGame || currentGame.status !== 'characterSelection') return undefined;
        const currentPlayers = playersSnapshot.val() || {};
        const readiness = getLobbyReadiness(
          currentGame,
          currentPlayers,
          { requireVehicles: true }
        );
        if (!readiness.isReady) return undefined;
        const allNamesValid = getRequiredTeamKeys(currentGame).every(
          (teamKey) => isTeamNameValidForGame(currentGame, currentGame?.teamNames?.[teamKey])
        );
        if (!allNamesValid) return undefined;

        if (!initialGameplayRef.current) {
          initialGameplayRef.current = createInitialGameplay(currentGame, startedAt, currentPlayers);
        }

        return {
          ...currentGame,
          gameplay: initialGameplayRef.current,
          status: 'game',
        };
      });
    };

    startGame().catch((error) => {
      console.log('Unable to start game after vehicle selection', error);
    });
  }, [allTeamsReady, gameID, isHost, liveGameData?.status]);

  const handlePreviousModel = () => {
    hasManuallyBrowsedRef.current = true;
    setSelectedModelIndex((previousIndex) => {
      const currentIndex = previousIndex < modelOptions.length ? previousIndex : 0;
      return currentIndex === 0 ? modelOptions.length - 1 : currentIndex - 1;
    });
  };

  const handleNextModel = () => {
    hasManuallyBrowsedRef.current = true;
    setSelectedModelIndex((previousIndex) => {
      const currentIndex = previousIndex < modelOptions.length ? previousIndex : 0;
      return currentIndex === modelOptions.length - 1 ? 0 : currentIndex + 1;
    });
  };

  const handleConfirm = async () => {
    if (!playerTeam || isSaving) return;

    const trimmedTeamName = normalizeTeamName(teamName);
    if (!isTeamNameValidForGame(liveGameData, trimmedTeamName)) {
      Alert.alert(
        t('character.nameTeamTitle'),
        isChristmas && isDefaultTeamName(trimmedTeamName)
          ? t('character.changeDefaultNameMessage')
          : t('character.nameTeamMessage')
      );
      return;
    }

    const currentTakenByTeam = getVehicleTakenByTeam(liveGameData, selectedModel.id, playerTeam);
    if (currentTakenByTeam) {
      Alert.alert(
        t('character.vehicleTakenTitle'),
        t('character.vehicleTakenMessage', {
          team: getGameTeamLabel(liveGameData, currentTakenByTeam),
        })
      );
      return;
    }

    const allowedModelIds = modelOptions.map((model) => model.id);

    if (gameID === 'DEV-MOCK') {
      const reduced = reduceVehicleSelection(liveGameData, {
        teamKey: playerTeam,
        modelId: selectedModel.id,
        teamName: trimmedTeamName,
        allowedModelIds,
      });
      if (!reduced.outcome.ok || !reduced.nextGame) {
        if (reduced.outcome.code === 'vehicle_taken') {
          Alert.alert(
            t('character.vehicleTakenTitle'),
            t('character.vehicleTakenMessage', {
              team: reduced.outcome.takenByLabel || getGameTeamLabel(liveGameData, reduced.outcome.takenByTeam),
            })
          );
        }
        return;
      }
      const nextGameData = {
        ...reduced.nextGame,
        status: 'game',
      };
      hasNavigatedRef.current = true;
      setLiveGameData(nextGameData);
      setGameDataToStart(nextGameData);
      return;
    }

    setIsSaving(true);
    try {
      const outcome = await transactVehicleSelection(
        (updater) => runTransaction(ref(db, `games/${gameID}`), updater, { applyLocally: false }),
        {
          teamKey: playerTeam,
          modelId: selectedModel.id,
          teamName: trimmedTeamName,
          allowedModelIds,
        }
      );
      if (!outcome.ok) {
        if (outcome.code === 'vehicle_taken') {
          Alert.alert(
            t('character.vehicleTakenTitle'),
            t('character.vehicleTakenMessage', {
              team: outcome.takenByLabel || getGameTeamLabel(liveGameDataRef.current, outcome.takenByTeam),
            })
          );
        } else if (outcome.code === 'invalid_name') {
          Alert.alert(
            t('character.nameTeamTitle'),
            isChristmas && isDefaultTeamName(trimmedTeamName)
              ? t('character.changeDefaultNameMessage')
              : t('character.nameTeamMessage')
          );
        } else if (outcome.code !== 'closed') {
          Alert.alert(t('character.saveFailedTitle'), t('common.checkConnection'));
        }
      }
    } catch (error) {
      console.log('Unable to save vehicle selection', error);
      Alert.alert(t('character.saveFailedTitle'), t('common.checkConnection'));
    } finally {
      setIsSaving(false);
    }
  };

  const normalizedTeamName = normalizeTeamName(teamName);
  const teamNameIsValid = isTeamNameValidForGame(liveGameData, normalizedTeamName);
  const defaultTeamNameBlocked = isChristmas && isDefaultTeamName(normalizedTeamName);
  const choiceIsSaved = confirmedModelId === selectedModel.id
    && !takenByTeam
    && normalizeTeamName(confirmedTeamName) === normalizedTeamName
    && teamNameIsValid;
  const confirmDisabled = !teamNameIsValid || Boolean(takenByTeam) || choiceIsSaved || isSaving;

  if (gameDataToStart) {
    return (
      <SafeAreaView style={styles.mainContainer}>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingTitle}>{t('character.loadingMap')}</Text>
          <Text style={styles.loadingText}>{t('character.loadingText')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.mainContainer}>
      <Header
        showBackButton
        showFullscreenButton={isHost || Boolean(route.params?.tv)}
        navigation={navigation}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        bounces={false}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={styles.scroll}
      >
        <View style={styles.titleContainer}>
          <Text style={styles.title}>{t('character.title')}</Text>
          <Text style={styles.subtitle}>
            {isTeamLeader && playerTeam
              ? t('character.garage', { team: getGameTeamLabel(liveGameData, playerTeam).toUpperCase() })
              : t('character.leaderPicking')}
          </Text>
        </View>

        <View style={styles.readinessContainer}>
          <Text style={styles.readinessLabel}>
            {t('character.teamsReady', { ready: readyTeamCount, total: requiredTeamKeys.length })}
          </Text>
          <View style={styles.readinessTeams}>
            {requiredTeamKeys.map((teamKey) => {
              const modelId = liveGameData?.teamModels?.[teamKey];
              const model = MODEL_OPTIONS.find((option) => option.id === modelId);
              const teamIsReady = Boolean(model && isTeamSelectionReady(liveGameData, teamKey));
              return (
                <View
                  key={teamKey}
                  style={[
                    styles.readinessPill,
                    teamIsReady && styles.readinessPillReady,
                  ]}
                >
                  <View
                    style={[styles.teamDot, { backgroundColor: getTeamColor(teamKey) }]}
                  />
                  <Text style={styles.readinessTeam}>
                    {getGameTeamLabel(liveGameData, teamKey)}
                  </Text>
                  <Text style={teamIsReady ? styles.readyText : styles.choosingText}>
                    {teamIsReady ? t('character.ready') : t('character.picking')}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.lowerContainer}>
          {isTeamLeader ? (
            <View style={styles.selectionCard}>
              <View style={styles.teamNameContainer}>
                <Text style={styles.teamNameLabel}>{t('character.teamNameLabel')}</Text>
                <TextInput
                  accessibilityLabel={t('character.teamNameA11y')}
                  autoCapitalize="words"
                  autoCorrect={false}
                  maxLength={14}
                  onChangeText={setTeamName}
                  placeholder={t('character.teamNamePlaceholder')}
                  placeholderTextColor="#9A9488"
                  returnKeyType="done"
                  style={[
                    styles.teamNameInput,
                    defaultTeamNameBlocked && styles.teamNameInputError,
                  ]}
                  value={teamName}
                />
                {isChristmas && !teamNameIsValid ? (
                  <Text
                    style={[
                      styles.teamNameHint,
                      defaultTeamNameBlocked && styles.teamNameHintError,
                    ]}
                  >
                    {defaultTeamNameBlocked
                      ? t('character.changeDefaultNameHint')
                      : t('character.enterTeamNameHint')}
                  </Text>
                ) : null}
              </View>
              <View
                style={[
                  styles.modelPreview,
                  takenByTeam && styles.modelPreviewTaken,
                  { height: Math.max(150, Math.min(230, height * 0.3)) },
                ]}
              >
                <GameCanvas camera={{ position: [0, 0.45, 3.1], fov: 38 }}>
                  <ambientLight intensity={1.8} />
                  <hemisphereLight args={['#fff7df', '#223144', 1.4]} />
                  <directionalLight position={[3, 4, 4]} intensity={2.2} />
                  <Suspense fallback={null}>
                    <RotatingVehiclePreview
                      color={getTeamColor(playerTeam)}
                      model={selectedModel}
                    />
                  </Suspense>
                </GameCanvas>
                {takenByTeam ? (
                  <View pointerEvents="none" style={styles.takenBadge}>
                    <View
                      style={[styles.teamDot, { backgroundColor: getTeamColor(takenByTeam) }]}
                    />
                    <Text numberOfLines={1} style={styles.takenBadgeText}>
                      {t('character.takenBy', { team: takenByTeamLabel.toUpperCase() })}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.selectorContainer}>
                <TouchableOpacity
                  accessibilityLabel={t('character.previousVehicle')}
                  accessibilityRole="button"
                  onPress={handlePreviousModel}
                  style={styles.arrowButton}
                >
                  <Text style={styles.arrowText}>{'‹'}</Text>
                </TouchableOpacity>
                <View style={styles.modelNameContainer}>
                  <Text style={styles.modelName}>{selectedModel.label}</Text>
                  <Text style={styles.modelCount}>
                    {t('character.rideCount', { index: safeSelectedModelIndex + 1, total: modelOptions.length })}
                  </Text>
                </View>
                <TouchableOpacity
                  accessibilityLabel={t('character.nextVehicle')}
                  accessibilityRole="button"
                  onPress={handleNextModel}
                  style={styles.arrowButton}
                >
                  <Text style={styles.arrowText}>{'›'}</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                accessibilityRole="button"
                disabled={confirmDisabled}
                onPress={handleConfirm}
                style={[
                  styles.confirmButton,
                  confirmDisabled && styles.confirmButtonDisabled,
                ]}
              >
                <Text style={styles.confirmText}>
                  {isSaving
                    ? t('character.saving')
                    : takenByTeam
                      ? t('character.rideTaken')
                      : choiceIsSaved
                        ? t('character.rideSelected')
                        : t('character.selectRide')}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.waitingContainer}>
              <Text style={styles.waitingTitle}>{t('character.hangTight')}</Text>
              <Text style={styles.waitingText}>
                {t('character.waitingText')}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function RotatingVehiclePreview({ color, model }) {
  const groupRef = useRef();

  useFrame((state, delta) => {
    if (groupRef.current) groupRef.current.rotation.y += delta * 0.7;
  });

  return (
    <group ref={groupRef}>
      <VehicleModel color={color} mode="preview" model={model} />
    </group>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: '#FAF3E0',
    alignItems: 'center',
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    // paddingBottom: 20,
  },
  scroll: {
    width: '100%',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  loadingTitle: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 20,
    textAlign: 'center',
  },
  loadingText: {
    color: '#59636A',
    fontSize: 14,
    marginTop: 12,
    textAlign: 'center',
  },
  titleContainer: {
    width: '90%',
    maxWidth: 620,
    marginTop: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#2C3E50',
  },
  title: {
    color: '#2C3E50',
    fontFamily: 'dogicapixel',
    fontSize: 18,
    lineHeight: 24,
  },
  subtitle: {
    color: '#7A7468',
    fontFamily: 'dogicapixel',
    fontSize: 9,
    marginTop: 6,
  },
  readinessContainer: {
    width: '90%',
    maxWidth: 620,
    marginTop: 12,
  },
  readinessLabel: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 9,
    marginBottom: 8,
  },
  readinessTeams: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  readinessPill: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#E6DDC8',
    flexDirection: 'row',
    alignItems: 'center',
  },
  readinessPillReady: {
    borderColor: '#1BA39C',
    backgroundColor: '#E6F6F3',
  },
  teamDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  readinessTeam: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 9,
    marginRight: 8,
  },
  readyText: {
    color: '#1BA39C',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
  },
  choosingText: {
    color: '#7A7468',
    fontFamily: 'dogicapixel',
    fontSize: 8,
  },
  lowerContainer: {
    width: '90%',
    maxWidth: 620,
    alignItems: 'center',
    marginTop: 14,
  },
  selectionCard: {
    width: '100%',
    padding: 12,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    shadowColor: '#111111',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 8,
  },
  teamNameContainer: {
    marginBottom: 12,
  },
  teamNameLabel: {
    color: '#7A7468',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
    marginBottom: 6,
  },
  teamNameInput: {
    minHeight: 50,
    borderColor: '#2C3E50',
    borderRadius: 12,
    borderWidth: 2,
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 12,
    paddingHorizontal: 14,
    textAlign: 'center',
  },
  teamNameInputError: {
    borderColor: '#A93226',
  },
  teamNameHint: {
    color: '#7A7468',
    fontFamily: 'dogicapixel',
    fontSize: 8,
    lineHeight: 13,
    marginTop: 6,
    textAlign: 'center',
  },
  teamNameHintError: {
    color: '#A93226',
  },
  modelPreview: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: 14,
    backgroundColor: '#FFF1CD',
  },
  modelPreviewTaken: {
    borderWidth: 2,
    borderColor: '#A93226',
  },
  takenBadge: {
    position: 'absolute',
    bottom: 10,
    alignSelf: 'center',
    maxWidth: '90%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#FFF5F5',
    borderWidth: 2,
    borderColor: '#A93226',
  },
  takenBadgeText: {
    flexShrink: 1,
    color: '#A93226',
    fontFamily: 'dogicapixelbold',
    fontSize: 8,
  },
  selectorContainer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 12,
  },
  arrowButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFF1CD',
    borderWidth: 3,
    borderColor: '#2C3E50',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: {
    color: '#2C3E50',
    fontSize: 30,
    lineHeight: 32,
    fontFamily: 'dogicapixelbold',
  },
  modelNameContainer: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  modelName: {
    color: '#2C3E50',
    textAlign: 'center',
    fontSize: 14,
    fontFamily: 'dogicapixelbold',
    textTransform: 'uppercase',
  },
  modelCount: {
    color: '#7A7468',
    marginTop: 4,
    fontSize: 9,
    fontFamily: 'dogicapixel',
  },
  confirmButton: {
    width: '100%',
    minHeight: 58,
    borderRadius: 16,
    backgroundColor: '#1BA39C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmButtonDisabled: {
    opacity: 0.55,
  },
  confirmText: {
    color: '#2C3E50',
    fontFamily: 'dogicapixelbold',
    fontSize: 12,
  },
  waitingContainer: {
    width: '100%',
    minHeight: 210,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 30,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    shadowColor: '#111111',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 8,
  },
  waitingTitle: {
    color: '#1BA39C',
    textAlign: 'center',
    fontFamily: 'dogicapixelbold',
    fontSize: 18,
    marginBottom: 16,
  },
  waitingText: {
    color: '#2C3E50',
    textAlign: 'center',
    fontFamily: 'dogicapixel',
    fontSize: 12,
    lineHeight: 20,
  },
});
