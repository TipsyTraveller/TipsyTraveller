import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { NO_CAST } from './castChannel';

const TV_URL = 'https://tipsy-travellers.web.app/?tv=';

/**
 * Development only: Expo Go does not contain Google Cast, so this shows the same steps without it.
 * A browser that opens the TV address plays the part of the Chromecast.
 */
export default function useCastPreview({ connected, gameID }) {
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    if (connected) setIsStarting(false);
  }, [connected]);

  const choose = async () => {
    if (Platform.OS === 'web') {
      setIsStarting(true);
      return true;
    }
    Alert.alert(
      'Voorbeeld: kies een tv',
      `Hier toont Google straks je Chromecasts. Open nu op je laptop:\n\n${TV_URL}${gameID}`,
      [
        { text: 'Annuleren', style: 'cancel' },
        { text: 'Woonkamer-tv', onPress: () => setIsStarting(true) },
      ],
    );
    return true;
  };

  const stop = useCallback(async () => setIsStarting(false), []);

  return { ...NO_CAST, choose, isAvailable: true, isStarting, stop };
}
