import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { onValue, ref } from 'firebase/database';
import { db } from '../../../firebaseConfig';
import { isDevPortalEnabled } from './devConfig';
import { getOpenGameID, navigationRef } from './devNavigation';
import DevPortalButton from './DevPortalButton';
import DevPortalModal from './DevPortalModal';

/** In a room only the host gets the portal. Outside a room, or in a local test game, everyone does. */
const useIsHostScreen = () => {
  const [gameID, setGameID] = useState(null);
  const [room, setRoom] = useState(null);

  useEffect(() => {
    const readGameID = () => setGameID(getOpenGameID());
    readGameID();
    return navigationRef.addListener('state', readGameID);
  }, []);

  useEffect(() => {
    if (!gameID) return undefined;
    let active = true;
    const stop = onValue(ref(db, `games/${gameID}/hostDeviceID`), async (snapshot) => {
      const hostDeviceID = snapshot.val();
      const deviceID = await AsyncStorage.getItem('deviceID');
      if (active) setRoom({ gameID, isHost: !hostDeviceID || hostDeviceID === deviceID });
    }, (error) => console.warn('[DevPortal] Unable to read the host of the room', error));
    return () => { active = false; stop(); };
  }, [gameID]);

  return !gameID || (room?.gameID === gameID && room.isHost);
};

function HostDevPortal() {
  const [isOpen, setIsOpen] = useState(false);
  const isHostScreen = useIsHostScreen();

  if (!isHostScreen) return null;

  return (
    <>
      <DevPortalButton onPress={() => setIsOpen(true)} />
      {isOpen && (
        <DevPortalModal
          visible={isOpen}
          onClose={() => setIsOpen(false)}
        />
      )}
    </>
  );
}

export default function DevPortal() {
  return isDevPortalEnabled() ? <HostDevPortal /> : null;
}
