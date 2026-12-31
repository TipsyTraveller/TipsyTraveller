import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import MinotaurPreview from '../shared/dev/MinotaurPreview';
import HostPreview from '../shared/dev/HostPreview';
import { isDevPortalEnabled } from '../shared/dev/devConfig';
import { NavigationContainer, NavigationIndependentTree } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

//SCREENS
import Home from '../home/home';
import SelectionPages from '../CreateGame/CreateGame';
import JoinGame from "../JoinGame/JoinGame"
import {useFonts} from "expo-font";
import Lobby from '../Lobby/Lobby';
import HostName from "../HostName/HostName";
import GameScreen from "../GameScreen/GameScreen";
import CharacterSelection from "../CharacterSelection/CharachterSelection";
import Account from '../Account/Account';
import Settings from '../Settings/Settings';
import Rules from '../Rules/Rules';
import { DEV_GAME_ROUTE_PARAMS, START_ON_DEV_GAME_SCREEN } from "./devGameRoute";
import DevPortal from '../shared/dev/DevPortal';
import TestRoom, { TEST_ROOM } from '../shared/dev/TestRoom';
import { navigationRef } from '../shared/dev/devNavigation';
import TvScreen from '../Tv/TvScreen';
import '../shared/webAlert';
import { initLanguage } from '../shared/i18n/languageStorage';

const Stack = createStackNavigator();
const previewParam = isDevPortalEnabled() && Platform.OS === 'web' && typeof window !== 'undefined'
  ? new URLSearchParams(window.location.search).get('preview')
  : null;
const showMinotaurPreview = previewParam === 'minotaur';
const showHostPreview = previewParam === 'host';

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    "dogicapixelbold": require("../../assets/fonts/dogicapixelbold.otf"),
    "dogicapixel": require("../../assets/fonts/dogicapixel.otf"),
  });
  // Screens wait for the saved language so they never flash in the wrong one.
  const [languageReady, setLanguageReady] = useState(false);
  useEffect(() => {
    initLanguage().finally(() => setLanguageReady(true));
  }, []);
  if ((!fontsLoaded && !fontError) || !languageReady) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, height: '100%' }}>
      <SafeAreaProvider style={{ flex: 1, height: '100%' }}>
        {/* Fabric and @react-three/fiber both write to Context._currentValue2; isolate the root container from bridged canvas renders on Fast Refresh. */}
        <NavigationIndependentTree>
        <NavigationContainer ref={navigationRef}>
          <Stack.Navigator
            initialRouteName={showHostPreview ? "HostPreview" : showMinotaurPreview ? "MinotaurPreview" : START_ON_DEV_GAME_SCREEN ? "GameScreen" : "Home"}
            screenOptions={{
              headerShown: false,
              cardStyle: { flex: 1, overflow: 'hidden' },
            }}
          >
          <Stack.Screen
            name="Home"
            component={ Home }
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="CreateGameScreen"
            component={ SelectionPages }
            options={{ headerShown: false }}
          />
          <Stack.Screen
              name="HostName"
              component={ HostName }
              options={{ headerShown: false }}
          />
          <Stack.Screen
            name="JoinGameScreen"
            component={ JoinGame }
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name='LobbyScreen'
            component={ Lobby }
            options={{ headerShown: false, gestureEnabled: false }}
          />
          <Stack.Screen
            name='GameScreen'
            component={ GameScreen }
            initialParams={START_ON_DEV_GAME_SCREEN ? DEV_GAME_ROUTE_PARAMS : undefined}
            options={{ headerShown: false }}

          />
          <Stack.Screen
            name='CharacterSelection'
            component={ CharacterSelection }
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name='AccountScreen'
            component={ Account }
            options={{ headerShown: false, gestureEnabled: false }}
          />
          <Stack.Screen
            name='SettingsScreen'
            component={ Settings }
            options={{ headerShown: false, gestureEnabled: false }}
          />
          {isDevPortalEnabled() ? <Stack.Screen name='MinotaurPreview' component={MinotaurPreview} /> : null}
          {isDevPortalEnabled() ? <Stack.Screen name='HostPreview' component={HostPreview} /> : null}
          <Stack.Screen name='Tv' component={ TvScreen } />
          <Stack.Screen
            name='RulesScreen'
            component={ Rules }
            options={{ headerShown: false }}
          />
          </Stack.Navigator>
        </NavigationContainer>
        </NavigationIndependentTree>
        <DevPortal />
        {TEST_ROOM ? <TestRoom /> : null}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
