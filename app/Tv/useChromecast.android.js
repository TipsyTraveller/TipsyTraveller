import { useEffect, useRef, useState } from 'react';
import { NativeModules, Platform } from 'react-native';
import { HAS_CAST_RECEIVER, NO_CAST, sendRoom } from './castChannel';
import useCastPreview from './useCastPreview';

// Expo Go does not contain the cast library, and a TV does not cast itself.
const googleCast = HAS_CAST_RECEIVER && NativeModules.RNGCCastContext && !Platform.isTV
  ? require('react-native-google-cast')
  : null;

const choose = () => googleCast.CastContext.showCastDialog();
const stop = () => googleCast.CastContext.getSessionManager().endCurrentSession(true);

/** Opens the game on a Chromecast through Google Cast and tells it which room to show. */
function useGoogleCast({ connected, gameID, onEnded, onFailed }) {
  const session = googleCast.useCastSession();
  const [isStarting, setIsStarting] = useState(false);
  const handlersRef = useRef(null);
  handlersRef.current = { onEnded, onFailed };

  useEffect(() => {
    const manager = googleCast.CastContext.getSessionManager();
    const subscriptions = [
      manager.onSessionStarting(() => setIsStarting(true)),
      manager.onSessionStartFailed(() => {
        setIsStarting(false);
        handlersRef.current.onFailed();
      }),
      manager.onSessionEnded((_session, error) => {
        setIsStarting(false);
        // After a lost connection the TV itself keeps showing the room.
        if (!error) handlersRef.current.onEnded();
      }),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  useEffect(() => {
    if (connected) setIsStarting(false);
  }, [connected]);

  useEffect(() => {
    if (!session) return undefined;
    let active = true;
    sendRoom(session, gameID).catch(() => {
      if (!active) return;
      setIsStarting(false);
      handlersRef.current.onFailed();
    });
    return () => { active = false; };
  }, [gameID, session]);

  return {
    // Google's chooser only opens while its own button is on screen.
    ChooserAnchor: googleCast.CastButton, choose, isAvailable: true, isStarting, stop,
  };
}

const useWithoutGoogleCast = __DEV__ && !Platform.isTV ? useCastPreview : () => NO_CAST;

export default googleCast ? useGoogleCast : useWithoutGoogleCast;
