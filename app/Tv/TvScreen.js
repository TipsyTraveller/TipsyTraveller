import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { onValue, ref } from 'firebase/database';
import { db } from '../../firebaseConfig';
import Header from '../shared/components/Header/Header';
import NumberInput from '../shared/components/NumberInput/NumberInput';
import Button from '../shared/components/Button/Button';
import AsyncStorage from '@react-native-async-storage/async-storage';
import JoinPanel from './JoinPanel';
import { restoreHostConnection } from '../Lobby/lobbyService';
import Snowfall from '../shared/christmas/Snowfall';
import { ALL_TEAM_KEYS, getRequiredTeamKeys, getTeamEntries } from '../Lobby/lobbyState';

/** Spectator screen for the laptop on the TV: QR code first, the board once the game runs. */
export default function TvScreen({ navigation, route }) {
  const [gamePin, setGamePin] = useState('');
  const [gameData, setGameData] = useState(undefined);
  const [players, setPlayers] = useState({});
  const gameID = route.params?.gameID;

  useEffect(() => {
    if (!gameID) return undefined;
    setGameData(undefined);
    const stopGame = onValue(ref(db, `games/${gameID}`), (snapshot) => setGameData(snapshot.val()));
    const stopPlayers = onValue(ref(db, `players/${gameID}`), (snapshot) => setPlayers(snapshot.val() || {}));
    return () => { stopGame(); stopPlayers(); };
  }, [gameID]);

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
      <Header showBackButton navigation={navigation} />
      <ScrollView contentContainerStyle={styles.content}>
        {!gameID ? (
          <View style={styles.entry}>
            <Text style={styles.title}>TV-SCHERM</Text>
            <Text style={styles.copy}>Maak de kamer op je gsm en typ hier de code.</Text>
            <NumberInput placeholder="GAME PIN" value={gamePin} setValue={setGamePin} />
            <Button
              buttonCopy="Toon op tv"
              disabled={gamePin.length !== 4}
              handlePress={() => navigation.setParams({ gameID: gamePin })}
            />
          </View>
        ) : !gameData ? (
          <Text style={styles.copy}>{gameData === null ? `Kamer ${gameID} bestaat niet.` : 'Laden…'}</Text>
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
  copy: { fontFamily: 'dogicapixel', fontSize: 12, lineHeight: 20, color: '#2C3E50' },
});
