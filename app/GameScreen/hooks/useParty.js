import { useCallback, useEffect } from 'react';
import { ref, runTransaction } from 'firebase/database';
import { db } from '../../../firebaseConfig';
import { closeGift, finishIntro, placeBet, startCardTimer, stepParty } from '../party';

/** The host device is the single writer of party state; phones only bet and confirm gifts. */
export default function useParty({ enabled, gameID, gameplay, isHost, teamMembers }) {
  const write = useCallback((update) => (
    runTransaction(ref(db, `games/${gameID}/gameplay`), (current) => (current ? update(current) : current), { applyLocally: false })
      .catch((error) => console.log('Unable to update the party state', error))
  ), [gameID]);

  useEffect(() => {
    if (!enabled || !isHost || !stepParty(gameplay, teamMembers)) return;
    write((current) => stepParty(current, teamMembers));
  }, [enabled, gameplay, isHost, teamMembers, write]);

  return {
    bet: useCallback((bet) => write((current) => placeBet(current, bet)), [write]),
    endIntro: useCallback(() => write(finishIntro), [write]),
    startTimer: useCallback(() => write(startCardTimer), [write]),
    confirmGift: useCallback((number) => write((current) => closeGift(current, number)), [write]),
  };
}
