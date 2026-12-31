import { useEffect } from 'react';
import { Platform } from 'react-native';
import { get, onValue, ref, runTransaction, update } from 'firebase/database';
import { db } from '../../../firebaseConfig';
import { loadChristmasRoomSnapshot } from '../christmas/christmasPlanStorage';
import { getTeamLabel } from '../../GameScreen/constants/gamePieces';
import { isChristmasGame } from '../../GameScreen/constants/christmasEvent';
import { getModelOptionsForGame } from '../../GameScreen/constants/modelOptions';
import { isTeamNameValidForGame } from '../../CharacterSelection/teamName';
import { getInitialVehicleIndex, transactVehicleSelection } from '../../CharacterSelection/vehicleSelection';
import { roomRulesFromSettings } from '../../GameScreen/constants/roomRules';
import { joinRoomTransaction, restoreHostConnection, startCharacterSelection } from '../../Lobby/lobbyService';
import { ALL_TEAM_KEYS, findPlayerByDevice, getLobbyReadiness } from '../../Lobby/lobbyState';
import { CHRISTMAS_GAME_SETTINGS } from '../christmas/christmas';
import { getRoomRoute } from '../roomNavigation';
import { getSettings, saveActiveGameId } from '../storage/userSettings';
import { getOrCreateDevDeviceId } from './devFirebaseService';
import { navigationRef, resetRoot } from './devNavigation';

// Only a development bundle can use the test room, so the party build never auto-joins.
export const TEST_ROOM = __DEV__ ? process.env.EXPO_PUBLIC_TEST_ROOM : undefined;

const hostParam = () => (
  Platform.OS === 'web' ? new URLSearchParams(window.location.search).get('host') : null
);

const openRoom = async (gameData, { tv }) => {
  const players = await get(ref(db, `players/${TEST_ROOM}`));
  const route = getRoomRoute({ gameID: TEST_ROOM, gameData, teamMembers: players.val() || {} });
  await saveActiveGameId(TEST_ROOM);
  resetRoot([{ name: 'Home' }, { name: route.name, params: { ...route.params, tv } }]);
};

const hostRoom = async (deviceID) => {
  const gameRef = ref(db, `games/${TEST_ROOM}`);
  let game = (await get(gameRef)).val();
  if (game && !game.testRoom) {
    console.warn(`[TestRoom] Room ${TEST_ROOM} is a real game; choose another test code.`);
    return false;
  }

  if (!game || game.hostDeviceID !== deviceID || hostParam() === 'new') {
    game = {
      ...CHRISTMAS_GAME_SETTINGS,
      roomRules: roomRulesFromSettings(await getSettings()),
      ...await loadChristmasRoomSnapshot(),
      tvHost: true,
      testRoom: true,
      HostName: 'TV',
      createdAt: Date.now(),
      hostDeviceID: deviceID,
      status: 'lobby',
    };
    await update(ref(db), {
      [`games/${TEST_ROOM}`]: game,
      [`players/${TEST_ROOM}`]: { playerCounter: 0, team1: '', team2: '', team3: '' },
    });
    // The next reload has to resume this room instead of starting over again.
    window.history.replaceState(null, '', '/?host');
  }
  await restoreHostConnection({ gameID: TEST_ROOM, gameData: game, deviceID });
  await openRoom(game, { tv: true });
  return true;
};

// The host leaves the lobby as soon as every team has a leader phone.
const startWhenReady = async (players, deviceID) => {
  const game = (await get(ref(db, `games/${TEST_ROOM}`))).val();
  if (game?.status !== 'lobby' || !getLobbyReadiness(game, players).isReady) return;
  await startCharacterSelection({ gameID: TEST_ROOM, hostDeviceID: deviceID });
};

const CHRISTMAS_TEST_TEAM_NAMES = ['Rendieren', 'Elfen', 'Kerstballen'];

const pickVehicle = async (game, deviceID) => {
  const players = (await get(ref(db, `players/${TEST_ROOM}`))).val();
  const own = findPlayerByDevice(players, deviceID);
  if (!own?.player.isLeader || game.teamModels?.[own.teamKey]) return;
  const modelOptions = getModelOptionsForGame(game);
  const teamIndex = ALL_TEAM_KEYS.indexOf(own.teamKey);
  const existingTeamName = game.teamNames?.[own.teamKey];
  const teamName = isTeamNameValidForGame(game, existingTeamName)
    ? existingTeamName
    : (isChristmasGame(game)
      ? CHRISTMAS_TEST_TEAM_NAMES[teamIndex % CHRISTMAS_TEST_TEAM_NAMES.length]
      : getTeamLabel(game, own.teamKey));
  const modelIndex = getInitialVehicleIndex({
    gameData: game,
    modelOptions,
    teamKey: own.teamKey,
  });
  const chosenModel = modelOptions[modelIndex] || modelOptions[0];
  await transactVehicleSelection(
    (updater) => runTransaction(ref(db, `games/${TEST_ROOM}`), updater, { applyLocally: false }),
    {
      teamKey: own.teamKey,
      modelId: chosenModel.id,
      teamName,
      allowedModelIds: modelOptions.map((model) => model.id),
    }
  );
};

const joinRoom = async (gameData, deviceID) => {
  const result = await joinRoomTransaction({
    gameID: TEST_ROOM,
    deviceID,
    name: `${Platform.OS} ${deviceID.slice(-11, -8)}`,
  });
  if (result.ok) await openRoom(gameData, { tv: false });
  else console.warn(`[TestRoom] ${result.message}`);
};

/** Puts every screen back in one fixed room after a reload. See docs/DEV_PORTAL.md. */
export default function TestRoom() {
  useEffect(() => {
    let active = true;
    let stop = () => {};
    let joinedRoom = null;
    const report = (error) => console.warn('[TestRoom]', error);

    const start = async () => {
      const deviceID = await getOrCreateDevDeviceId();
      while (active && !navigationRef.isReady()) {
        await new Promise((resolve) => { setTimeout(resolve, 50); });
      }
      if (!active) return;
      if (hostParam() !== null) {
        if (!await hostRoom(deviceID) || !active) return;
        stop = onValue(ref(db, `players/${TEST_ROOM}`), (snapshot) => {
          startWhenReady(snapshot.val(), deviceID).catch(report);
        }, report);
        return;
      }
      // Waits for the host, and joins again when the host starts a new room.
      stop = onValue(ref(db, `games/${TEST_ROOM}`), (snapshot) => {
        const game = snapshot.val();
        if (!game?.testRoom) return;
        if (game.status === 'characterSelection') pickVehicle(game, deviceID).catch(report);
        if (game.disconnectedAt || game.createdAt === joinedRoom) return;
        joinedRoom = game.createdAt;
        joinRoom(game, deviceID).catch(report);
      }, report);
    };

    start().catch(report);
    return () => { active = false; stop(); };
  }, []);

  return null;
}
