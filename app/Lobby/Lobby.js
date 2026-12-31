import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, View,
} from 'react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { off, onValue, push, ref } from 'firebase/database';
import { db } from '../../firebaseConfig';
import TeamContainer from './components/TeamContainer';
import LowerButtonContainer from '../shared/components/LowerButtonContainer/LowerButtonContainer';
import InputField from '../shared/components/InputField/InputField';
import BackButton from '../shared/components/BackButton/BackButton';
import {
  chooseTeamForLocalPlayer, countPlayers, getLobbyReadiness, getRequiredTeamKeys,
  getTeamEntries, getPlayerCapacity,
} from './lobbyState';
import { mutateLobbyRoster, startCharacterSelection } from './lobbyService';
import { saveActiveGameId } from '../shared/storage/userSettings';
import JoinPanel from '../Tv/JoinPanel';
import CastButton from '../Tv/CastButton';
import FullscreenButton from '../Tv/FullscreenButton';
import { getPlannedScenario, isPartyEvent } from '../GameScreen/plannedScenario';
import { useTranslation } from '../shared/i18n/useTranslation';

const asTeamObject = (players, teamKey) => Object.fromEntries(getTeamEntries(players, teamKey));

export default function Lobby({ navigation, route }) {
  const { gameID, gameSettings, tv: isTv = false } = route.params;
  const isFocused = useIsFocused();
  const { t, language } = useTranslation();
  const [gameData, setGameData] = useState(gameSettings || route.params || {});
  const [teamMembers, setTeamMembers] = useState();
  const [localDeviceID, setLocalDeviceID] = useState(null);
  const [userName, setUserName] = useState('');
  const [isAddingPlayer, setIsAddingPlayer] = useState(false);
  const nameInputRef = useRef(null);
  const [isStarting, setIsStarting] = useState(false);
  const [showStartError, setShowStartError] = useState(false);
  const [pendingRosterAction, setPendingRosterAction] = useState(null);

  const host = Boolean(localDeviceID && gameData?.hostDeviceID === localDeviceID);
  const readiness = useMemo(
    () => getLobbyReadiness(gameData, teamMembers),
    [gameData, teamMembers, language]
  );
  const requiredTeamKeys = getRequiredTeamKeys(gameData);
  const roomIsFull = readiness.capacity && readiness.playerCount >= readiness.capacity;
  const localPlacesFull = roomIsFull || Boolean(gameData?.betaScenario && !chooseTeamForLocalPlayer(gameData, teamMembers));

  useEffect(() => {
    AsyncStorage.getItem('deviceID').then(setLocalDeviceID);
    saveActiveGameId(gameID);
  }, [gameID]);

  useEffect(() => {
    const playersRef = ref(db, `players/${gameID}`);
    onValue(playersRef, (snapshot) => {
      if (snapshot.exists()) {
        setTeamMembers(snapshot.val());
      } else {
        Alert.alert(t('lobby.roomUnavailableTitle'), t('lobby.roomDeleted'));
        navigation.navigate('Home', {});
      }
    });
    return () => off(playersRef);
  }, [gameID, navigation]);

  useEffect(() => {
    const gameRef = ref(db, `games/${gameID}`);
    onValue(gameRef, (snapshot) => {
      if (snapshot.exists()) setGameData(snapshot.val());
    });
    return () => off(gameRef);
  }, [gameID]);

  useEffect(() => {
    if (!teamMembers || !isFocused) return;
    if (gameData?.status === 'characterSelection') {
      navigation.navigate('CharacterSelection', { gameID, gameData, teamMembers, tv: isTv });
    } else if (gameData?.status === 'game' && gameData?.gameplay) {
      navigation.replace('GameScreen', { gameID, gameData, teamMembers, tv: isTv });
    }
  }, [gameData, gameID, isFocused, navigation, teamMembers]);

  // Once the roster is complete, a later problem only shows after a new tap on START.
  useEffect(() => {
    if (readiness.isReady) setShowStartError(false);
  }, [readiness.isReady]);

  const runRosterAction = async (actionKey, mutate) => {
    if (!host || pendingRosterAction) return false;
    setPendingRosterAction(actionKey);
    try {
      const result = await mutateLobbyRoster({
        gameID,
        hostDeviceID: localDeviceID,
        mutate,
      });
      if (!result.ok) Alert.alert(t('lobby.rosterFailedTitle'), result.message);
      return result.ok;
    } catch (error) {
      console.log('Unable to update lobby roster', error);
      Alert.alert(t('lobby.rosterFailedTitle'), t('common.checkConnection'));
      return false;
    } finally {
      setPendingRosterAction(null);
    }
  };

  const handleAddPlayer = async () => {
    const trimmedName = userName.trim();
    if (!trimmedName || isAddingPlayer || localPlacesFull) return;
    // Clear right away and keep the focus, so the next name can be typed while this one saves.
    setUserName('');
    nameInputRef.current?.focus();
    setIsAddingPlayer(true);
    const playerId = push(ref(db, `players/${gameID}/team1`)).key;
    try {
      const added = await runRosterAction(`add:${playerId}`, ({ game, players }) => {
        const capacity = getPlayerCapacity(game);
        if (!capacity || countPlayers(players) >= capacity) {
          return { error: { code: 'full', message: t('lobby.errors.roomFull') } };
        }
        const teamKey = chooseTeamForLocalPlayer(game, players);
        if (!teamKey) return { error: { code: 'reserved', message: t('lobby.errors.placesReserved') } };
        const team = asTeamObject(players, teamKey);
        return {
          players: {
            ...players,
            [teamKey]: { ...team, [playerId]: { name: trimmedName, isLeader: false } },
          },
        };
      });
      if (!added) setUserName((current) => current || trimmedName);
    } finally {
      setIsAddingPlayer(false);
    }
  };

  const handleRules = () => {
    navigation.navigate('RulesScreen', { gameID });
  };

  const handleRemovePlayer = (teamKey, playerId, player) => {
    if (player.isLeader) {
      Alert.alert(t('lobby.assignLeaderFirstTitle'), t('lobby.leadersCannotBeRemoved'));
      return;
    }
    runRosterAction(`remove:${playerId}`, ({ players }) => {
      const team = asTeamObject(players, teamKey);
      if (!team[playerId] || team[playerId].isLeader) {
        return { error: { code: 'changed', message: t('lobby.errors.cannotRemove') } };
      }
      delete team[playerId];
      return { players: { ...players, [teamKey]: Object.keys(team).length ? team : '' } };
    });
  };

  const handleMovePlayer = (sourceTeamKey, destinationTeamKey, playerId) => {
    runRosterAction(`move:${playerId}`, ({ game, players }) => {
      if (!getRequiredTeamKeys(game).includes(destinationTeamKey)) {
        return { error: { code: 'invalid_team', message: t('lobby.errors.teamNotUsed') } };
      }
      const source = asTeamObject(players, sourceTeamKey);
      const destination = asTeamObject(players, destinationTeamKey);
      const player = source[playerId];
      if (!player) {
        return { error: { code: 'changed', message: t('lobby.errors.alreadyMoved') } };
      }
      delete source[playerId];
      const destinationHasLeader = Object.values(destination)
        .some((member) => member?.isLeader);
      destination[playerId] = {
        ...player,
        isLeader: Boolean(player.isLeader && player.deviceID && !destinationHasLeader),
      };
      return {
        players: {
          ...players,
          [sourceTeamKey]: Object.keys(source).length ? source : '',
          [destinationTeamKey]: destination,
        },
      };
    });
  };

  const handleAssignLeader = (teamKey, playerId) => {
    runRosterAction(`leader:${playerId}`, ({ players }) => {
      const team = asTeamObject(players, teamKey);
      if (!team[playerId]?.deviceID) {
        return {
          error: {
            code: 'no_device',
            message: t('lobby.errors.phoneOnlyLeader'),
          },
        };
      }
      const nextTeam = Object.fromEntries(Object.entries(team).map(([id, player]) => [
        id,
        { ...player, isLeader: id === playerId },
      ]));
      return { players: { ...players, [teamKey]: nextTeam } };
    });
  };

  const handleBack = () => {
    if (gameData?.betaScenario || gameData?.eventScenario) {
      navigation.navigate('Home');
      return;
    }
    if (!host) {
      navigation.goBack();
      return;
    }
    navigation.push('CreateGameScreen', {
      editingGameID: gameID,
      gameSettings: {
        difficulty: gameData?.difficulty || '',
        duration: gameData?.duration || '',
        nrOfPlayers: gameData?.nrOfPlayers || '',
        persons: gameData?.persons || {},
      },
    });
  };

  const handleNextButton = async () => {
    if (!host || !teamMembers || isStarting) return;
    if (!readiness.isReady) {
      setShowStartError(true);
      return;
    }
    setIsStarting(true);
    try {
      const result = await startCharacterSelection({ gameID, hostDeviceID: localDeviceID });
      if (!result.ok) Alert.alert(t('lobby.notReadyTitle'), result.message);
    } catch (error) {
      console.log('Unable to start game', error);
      Alert.alert(t('lobby.startFailedTitle'), t('common.checkConnection'));
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.mainContainer, isTv && styles.tvContainer]}>
      {isTv ? <JoinPanel gameID={gameID} /> : null}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.keyboardView, isTv && styles.tvLobby]}
      >
        <View style={styles.upperContainer}>
          <View style={styles.headerSide}>
            <BackButton navigation={navigation} onPress={handleBack} />
          </View>
          <View style={styles.gamePinContainer}>
            <Text style={styles.gamePinLabel}>{t('common.gameId')}</Text>
            <Text adjustsFontSizeToFit numberOfLines={1} style={styles.gamePin}>{gameID}</Text>
          </View>
          <View style={[styles.headerSide, styles.headerRight]}>
            {host && !isTv && isPartyEvent(getPlannedScenario(gameData)) ? (
              <CastButton
                connected={Boolean(gameData.tvHost)}
                gameID={gameID}
                size={28}
                style={styles.castButton}
              />
            ) : null}
            {host || isTv ? (
              <FullscreenButton
                size={20}
                showLabel
                style={styles.fullscreenButton}
              />
            ) : null}
          </View>
        </View>

        <ScrollView
          style={styles.teamScroll}
          contentContainerStyle={styles.teamContainerWrapper}
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {requiredTeamKeys.map((teamKey, index) => (
            <TeamContainer
              key={teamKey}
              team={teamMembers?.[teamKey]}
              teamKey={teamKey}
              index={index + 1}
              requiredTeamKeys={requiredTeamKeys}
              onRemovePlayer={handleRemovePlayer}
              onMovePlayer={handleMovePlayer}
              onAssignLeader={handleAssignLeader}
              canManage={host && !pendingRosterAction}
            />
          ))}
        </ScrollView>

        {host && (
          <View style={styles.addPlayerSection}>
            <Text style={styles.addPlayerLabel}>
              {t('lobby.addPlayerLabel', { players: readiness.playerCount, capacity: readiness.capacity || '?' })}
            </Text>
            <View style={styles.inputContainer}>
              <InputField
                placeholder={localPlacesFull ? t('lobby.placeholderFull') : t('lobby.placeholderName')}
                value={userName}
                setValue={setUserName}
                accessibilityLabel={t('lobby.localPlayerNameLabel')}
                inputRef={nameInputRef}
                keepFocusOnSubmit
                containerStyle={styles.inputField}
                inputStyle={styles.inputFieldText}
                onSubmitEditing={handleAddPlayer}
              />
              <Pressable
                accessibilityLabel={t('lobby.addPlayer')}
                accessibilityRole="button"
                accessibilityState={{ disabled: !userName.trim() || isAddingPlayer || localPlacesFull }}
                disabled={!userName.trim() || isAddingPlayer || localPlacesFull}
                onPress={handleAddPlayer}
                style={({ pressed }) => [
                  styles.addButton,
                  (!userName.trim() || isAddingPlayer || localPlacesFull) && styles.addButtonDisabled,
                  pressed && styles.addButtonPressed,
                ]}
              >
                <Text style={styles.addButtonText}>{isAddingPlayer ? t('lobby.adding') : t('lobby.add')}</Text>
              </Pressable>
            </View>
            {gameData?.betaScenario && <Text style={styles.readinessText}>{t('lobby.betaNote')}</Text>}
          </View>
        )}

        {showStartError && !readiness.isReady ? (
          <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.readinessBanner}>
            <Text style={styles.readinessTitle}>{t('lobby.notReady')}</Text>
            <Text style={styles.readinessText}>{readiness.reason}</Text>
          </View>
        ) : null}

        <LowerButtonContainer
          LeftButtonVisible
          LeftButtonCopy={t('lobby.rules')}
          handleLeftButton={handleRules}
          RightButtonCopy={isStarting ? t('lobby.starting') : host ? t('lobby.start') : t('lobby.waiting')}
          handleRightButton={handleNextButton}
          RightButtonDisabled={!host || isStarting}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    backgroundColor: '#FAF3E0', flex: 1, alignItems: 'center', paddingHorizontal: 20,
  },
  keyboardView: { flex: 1, width: '100%' },
  tvContainer: { flexDirection: 'row', justifyContent: 'center', gap: 48 },
  tvLobby: { width: 520, flexGrow: 0, flexBasis: 520 },
  upperContainer: { width: '100%', height: 60, flexDirection: 'row' },
  // Equal sides keep the game code centered, with or without host action buttons.
  headerSide: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  headerRight: { justifyContent: 'flex-end', gap: 8 },
  castButton: { width: 60, height: 60, borderWidth: 2, borderRadius: 12 },
  fullscreenButton: { minHeight: 44, paddingHorizontal: 12, borderWidth: 2, borderRadius: 12 },
  gamePinContainer: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 10 },
  gamePinLabel: { color: '#2C3E50', fontFamily: 'dogicapixel', fontSize: 10 },
  gamePin: { color: '#2C3E50', fontFamily: 'dogicapixelbold', fontSize: 28 },
  teamScroll: { width: '100%', flex: 1 },
  teamContainerWrapper: { paddingTop: 12, paddingBottom: 8 },
  addPlayerSection: { width: '100%', marginBottom: 12 },
  addPlayerLabel: {
    color: '#2C3E50', fontFamily: 'dogicapixelbold', fontSize: 11, marginBottom: 8,
  },
  inputContainer: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  inputField: {
    flex: 1, minHeight: 54, marginTop: 0, backgroundColor: '#FFFFFF',
    borderColor: '#2C3E50', borderWidth: 2, borderRadius: 12,
  },
  inputFieldText: { color: '#2C3E50', fontSize: 13, textAlign: 'left' },
  addButton: {
    minWidth: 82, minHeight: 54, paddingHorizontal: 12, backgroundColor: '#1BA39C',
    borderColor: '#2C3E50', borderWidth: 2, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  addButtonDisabled: { opacity: 0.42 },
  addButtonPressed: { opacity: 0.75, transform: [{ translateY: 1 }] },
  addButtonText: { color: '#FFFFFF', fontFamily: 'dogicapixelbold', fontSize: 12 },
  readinessBanner: {
    width: '100%', backgroundColor: '#FADBD8', borderColor: '#A93226',
    borderWidth: 2, borderRadius: 12, padding: 10, marginBottom: 10,
  },
  readinessTitle: { color: '#2C3E50', fontFamily: 'dogicapixelbold', fontSize: 10 },
  readinessText: {
    color: '#2C3E50', fontFamily: 'dogicapixel', fontSize: 9, lineHeight: 15, marginTop: 5,
  },
});
