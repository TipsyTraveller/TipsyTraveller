import {
  onDisconnect, onValue, ref, remove, serverTimestamp, set, update,
} from 'firebase/database';
import { db } from '../../firebaseConfig';

/** A waiting TV has no keyboard, so it shows a short number that a phone can pick. */
export const createTvCode = () => String(100 + Math.floor(Math.random() * 900));

/** Lists this screen under `tvs/{code}` until a phone sends it a room. */
export const announceTv = (code, { onError, onRoom }) => {
  const tvRef = ref(db, `tvs/${code}`);
  const stopConnected = onValue(ref(db, '.info/connected'), (snapshot) => {
    if (snapshot.val() !== true) return;
    onDisconnect(tvRef).remove().catch(() => {});
    set(tvRef, { openedAt: serverTimestamp() }).catch(onError);
  });
  const stopRoom = onValue(ref(db, `tvs/${code}/gameID`), (snapshot) => {
    if (snapshot.val()) onRoom(String(snapshot.val()));
  }, onError);

  return () => {
    stopConnected();
    stopRoom();
    onDisconnect(tvRef).cancel().catch(() => {});
    remove(tvRef).catch(() => {});
  };
};

/** Calls back with the codes of the TVs that wait for a room. */
export const watchTvs = (onChange, onError) => (
  onValue(ref(db, 'tvs'), (snapshot) => {
    const tvs = Object.entries(snapshot.val() || {});
    onChange(tvs.filter(([, tv]) => tv?.openedAt).map(([code]) => code).sort());
  }, onError)
);

export const castRoomToTv = (code, gameID) => update(ref(db, `tvs/${code}`), { gameID });

/** With a TV in the room, phones leave the rules, the route and gift names to that screen. */
export const setRoomTv = (gameID, connected) => set(ref(db, `games/${gameID}/tvHost`), connected || null);
