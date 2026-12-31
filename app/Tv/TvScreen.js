import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { onValue, ref } from 'firebase/database';
import { db } from '../../firebaseConfig';
import Header from '../shared/components/Header/Header';
import NumberInput from '../shared/components/NumberInput/NumberInput';
import Button from '../shared/components/Button/Button';
import AsyncStorage from '@react-native-async-storage/async-storage';
import JoinPanel from './JoinPanel';
import { announceTv, createTvCode, setRoomTv } from './tvCast';
import { getPlannedScenario, isPartyEvent } from '../GameScreen/plannedScenario';
import { restoreHostConnection } from '../Lobby/lobbyService';
import Snowfall from '../shared/christmas/Snowfall';
import { ALL_TEAM_KEYS, getRequiredTeamKeys, getTeamEntries } from '../Lobby/lobbyState';
import { useTranslation } from '../shared/i18n/useTranslation';

// A Chromecast shows this screen inside public/cast.html, where nobody can press a button.
const HAS_CONTROLS = !Platform.isTV && !(Platform.OS === 'web' && window.self !== window.top);

/** Big screen on the Chromecast or a laptop: waits for a cast, shows the room code, then the board. */
export default function TvScreen({ navigation, route }) {
  const { t } = useTranslation();
  const [gamePin, setGamePin] = useState('');
  const [gameData, setGameData] = useState(undefined);
  const [players, setPlayers] = useState({});
  const [castFailed, setCastFailed] = useState(false);
  const tvCode = useRef(createTvCode()).current;
  const markedRoomRef = useRef(null);
  const gameID = route.params?.gameID;
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });

  useEffect(() => {
    // The Android activity starts in portrait, which a TV cannot show.
    if (Platform.isTV) ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
  }, []);

  useEffect(() => {
    if (gameID) return undefined;
    return announceTv(tvCode, {
      onError: () => setCastFailed(true),
      onRoom: (room) => navigation.setParams({ gameID: room }),
    });
  }, [gameID, navigation, tvCode]);

  useEffect(() => {
    if (!gameID) return undefined;
    setGameData(undefined);
    const stopGame = onValue(ref(db, `games/${gameID}`), (snapshot) => setGameData(snapshot.val()));
    const stopPlayers = onValue(ref(db, `players/${gameID}`), (snapshot) => setPlayers(snapshot.val() || {}));
    return () => { stopGame(); stopPlayers(); };
  }, [gameID]);

  // Written by the TV itself, so phones never wait for a screen that did not open the room.
  // Once per room: afterwards the host may choose to go on without the TV.
  useEffect(() => {
    if (!gameData || markedRoomRef.current === gameID || !isPartyEvent(getPlannedScenario(gameData))) return;
    markedRoomRef.current = gameID;
    setRoomTv(gameID, true).catch((error) => console.log('Unable to report the TV to the room', error));
  }, [gameData, gameID]);

  useEffect(() => {
    if (!gameData) return undefined;
    let active = true;
    AsyncStorage.getItem('deviceID').then((deviceID) => {
      if (!active) return;
      const isHost = Boolean(deviceID && gameData.hostDeviceID === deviceID);
      const params = { gameID, gameData, teamMembers: players, tv: true };
      let next = null;
      if (gameData.status === 'game' && gameData.gameplay) next = ['GameScreen', params];
      // A reloaded host laptop goes back to the screens that run the room.
      else if (isHost && gameData.status === 'characterSelection') next = ['CharacterSelection', params];
      else if (isHost && gameData.status === 'lobby') next = ['LobbyScreen', { gameID, gameSettings: gameData, tv: true }];
      if (!next) return;
      if (isHost) restoreHostConnection({ gameID, gameData, deviceID }).catch(() => {});
      navigation.replace(...next);
    });
    return () => { active = false; };
  }, [gameData, gameID, navigation, players]);

  return (
    <SafeAreaView style={styles.screen}>
      <Snowfall color="#A9C3D6" />
      {HAS_CONTROLS ? <Header showBackButton showFullscreenButton navigation={navigation} /> : null}
      <ScrollView contentContainerStyle={styles.content}>
        {!gameID ? (
          <View style={styles.entry}>
            <Text style={styles.title}>{t('tv.screen.ready')}</Text>
            {castFailed ? (
              <Text style={[styles.copy, styles.centered]}>{t('tv.screen.castFailed')}</Text>
            ) : (
              <>
                <Text style={[styles.copy, styles.centered]}>{t('tv.screen.castHint')}</Text>
                <Text style={styles.code}>{`TV ${tvCode}`}</Text>
                <Text style={[styles.copy, styles.centered]}>{t('tv.screen.orType')}</Text>
              </>
            )}
            <NumberInput placeholder={t('tv.screen.pinPlaceholder')} value={gamePin} setValue={setGamePin} />
            <Button
              buttonCopy={t('tv.screen.show')}
              disabled={gamePin.length !== 4}
              handlePress={() => navigation.setParams({ gameID: gamePin })}
            />
          </View>
        ) : !gameData ? (
          <Text style={styles.copy}>{gameData === null ? t('tv.screen.missingRoom', { gameID }) : t('tv.screen.loading')}</Text>
        ) : (
          <View style={styles.lobby}>
            <JoinPanel gameID={gameID} />
            <View style={styles.teamColumn}>
              {getRequiredTeamKeys(gameData).map((teamKey) => (
                <View key={teamKey} style={styles.team}>
                  <Text style={styles.teamName}>
                    {gameData.teamNames?.[teamKey] || `Team ${ALL_TEAM_KEYS.indexOf(teamKey) + 1}`}
                  </Text>
                  <Text style={styles.copy}>
                    {getTeamEntries(players, teamKey).map(([, player]) => player.name).join(', ') || '…'}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FAF3E0' },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  entry: { width: '90%', maxWidth: 420, gap: 16 },
  lobby: { flexDirection: 'row', flexWrap: 'wrap', gap: 48, alignItems: 'center', justifyContent: 'center' },
  teamColumn: { width: 420, maxWidth: '100%', gap: 12 },
  team: { backgroundColor: '#FFFFFF', borderColor: '#2C3E50', borderWidth: 2, borderRadius: 12, padding: 14 },
  teamName: { fontFamily: 'dogicapixelbold', fontSize: 14, color: '#2C3E50', marginBottom: 8 },
  title: { fontFamily: 'dogicapixelbold', fontSize: 22, color: '#2C3E50', textAlign: 'center' },
  code: { fontFamily: 'dogicapixelbold', fontSize: 52, color: '#1BA39C', textAlign: 'center' },
  centered: { textAlign: 'center' },
  copy: { fontFamily: 'dogicapixel', fontSize: 12, lineHeight: 20, color: '#2C3E50' },
});
