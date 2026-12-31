import { createNavigationContainerRef } from '@react-navigation/native';
import { getOrCreateDevDeviceId, createLiveTestRoom } from './devFirebaseService';
import { getStopsForDuration } from '../../GameScreen/constants/countryStops';
import { loadChristmasRoomSnapshot } from '../christmas/christmasPlanStorage';
import { getCountryStops } from '../../GameScreen/services/countryStopsService';

export const navigationRef = createNavigationContainerRef();

export const navigate = (name, params) => {
  if (navigationRef.isReady()) {
    navigationRef.navigate(name, params);
  } else {
    console.warn('[devNavigation] Navigation container not ready.');
  }
};

export const resetRoot = (routes) => {
  if (navigationRef.isReady()) {
    navigationRef.reset({
      index: routes.length - 1,
      routes,
    });
  }
};

export const getCurrentRouteInfo = () => {
  if (!navigationRef.isReady()) return null;
  const current = navigationRef.getCurrentRoute();
  return {
    name: current?.name || 'Unknown',
    params: current?.params || {},
  };
};

/** The room this device is in, also while a screen without a room (such as Settings) is on top. */
export const getOpenGameID = () => {
  if (!navigationRef.isReady()) return null;
  const routes = navigationRef.getRootState()?.routes || [];
  return [...routes].reverse().find((route) => route.params?.gameID)?.params.gameID || null;
};

/**
 * Starts GameScreen directly with mock data, bypassing lobby and character selection entirely.
 */
export const startInstantGameScreen = async ({
  teamCount = 2,
  teamModels,
  duration = 'long',
  routeStops,
  devRoadblockTest = false,
  devMinotaurFinale = false,
  christmas = false,
} = {}) => {
  const isThreeTeams = teamCount === 3;
  const deviceID = await getOrCreateDevDeviceId();
  const itinerary = christmas
    ? await loadChristmasRoomSnapshot()
    : { routeStops: getStopsForDuration(routeStops || await getCountryStops(), duration) };

  const mockGameData = {
    difficulty: 'medium',
    duration,
    nrOfPlayers: isThreeTeams ? '9-12' : '1-4',
    HostName: 'Dev Host',
    status: 'game',
    teamModels: teamModels || {
      team1: 'car1',
      team2: 'car2',
      ...(isThreeTeams ? { team3: 'car3' } : {}),
    },
    ...itinerary,
  };

  const mockTeamMembers = {
    playerCounter: isThreeTeams ? 6 : 4,
    team1: {
      devHost: {
        name: 'Dev Host',
        isLeader: true,
        deviceID,
      },
      devPartner: {
        name: 'Dev Partner',
        isLeader: false,
        deviceID: 'dev-partner-team1',
      },
    },
    team2: {
      devBot2: {
        name: 'Dev Rival (T2)',
        isLeader: true,
        deviceID: 'dev-bot-team2',
      },
      devPartner2: {
        name: 'Dev Partner (T2)',
        isLeader: false,
        deviceID: '',
      },
    },
    ...(isThreeTeams
      ? {
          team3: {
            devBot3: {
              name: 'Dev Rival (T3)',
              isLeader: true,
              deviceID: 'dev-bot-team3',
            },
            devPartner3: {
              name: 'Dev Partner (T3)',
              isLeader: false,
              deviceID: '',
            },
          },
        }
      : { team3: '' }),
  };

  navigate('GameScreen', {
    gameID: 'DEV-INSTANT',
    isDevGame: true,
    gameData: mockGameData,
    teamMembers: mockTeamMembers,
    ...(devRoadblockTest ? { devRoadblockTest: true } : {}),
    ...(devMinotaurFinale ? { devMinotaurFinale: true } : {}),
  });
};

/**
 * Starts CharacterSelection screen with mock team members,
 * assigning the current device as the Team 1 leader.
 */
export const startInstantCharacterSelection = async ({ teamCount = 2 } = {}) => {
  const isThreeTeams = teamCount === 3;
  const deviceID = await getOrCreateDevDeviceId();

  const mockGameData = {
    difficulty: 'medium',
    duration: 'short',
    nrOfPlayers: isThreeTeams ? '9-12' : '1-4',
    HostName: 'Dev Host',
    hostDeviceID: deviceID,
    status: 'characterSelection',
    teamModels: {
      team2: 'car2',
      ...(isThreeTeams ? { team3: 'car3' } : {}),
    },
    teamNames: {
      team2: 'Team 2',
      ...(isThreeTeams ? { team3: 'Team 3' } : {}),
    },
  };

  const mockTeamMembers = {
    playerCounter: isThreeTeams ? 3 : 2,
    team1: {
      devHost: {
        name: 'Dev Host',
        isLeader: true,
        deviceID,
      },
    },
    team2: {
      devBot2: {
        name: 'Dev Rival (T2)',
        isLeader: true,
        deviceID: 'dev-bot-team2',
      },
    },
    ...(isThreeTeams
      ? {
          team3: {
            devBot3: {
              name: 'Dev Rival (T3)',
              isLeader: true,
              deviceID: 'dev-bot-team3',
            },
          },
        }
      : { team3: '' }),
  };

  navigate('CharacterSelection', {
    gameID: 'DEV-MOCK',
    gameData: mockGameData,
    teamMembers: mockTeamMembers,
  });
};

/**
 * Quickly hosts a live Firebase multiplayer room and opens CharacterSelection
 * with rival team(s) already ready, so pressing "SELECT THIS RIDE" once enters the map.
 */
export const startQuickMultiplayerVehicleSelection = async ({ teamCount = 2 } = {}) => {
  const nrOfPlayers = teamCount === 3 ? '9-12' : '1-4';
  const { gameID, gameData, teamMembers } = await createLiveTestRoom({
    nrOfPlayers,
    status: 'characterSelection',
    preselectRivalVehicles: true,
  });
  navigate('CharacterSelection', {
    gameID,
    gameData,
    teamMembers,
  });
  return gameID;
};

/**
 * Creates a real Firebase test room and opens the Lobby.
 */
export const startLiveTestLobby = async ({ nrOfPlayers = '1-4' } = {}) => {
  const { gameID, gameData } = await createLiveTestRoom({ nrOfPlayers });
  navigate('LobbyScreen', {
    gameID,
    isHost: true,
    hostName: 'Dev Host',
    gameSettings: gameData,
  });
  return gameID;
};
