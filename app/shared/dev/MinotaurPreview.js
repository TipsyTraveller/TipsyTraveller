import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MinotaurFinale from '../../GameScreen/components/MinotaurFinale';
import PodiumSign from '../../GameScreen/components/PodiumSign';
import { MAZE_ROUTE, updateFinale } from '../../GameScreen/minotaurFinale';
import { getModelOption } from '../../GameScreen/constants/modelOptions';

const PIECES = [
  { id: 'team1', label: 'De Nachtbrakers', color: '#e9b86b', model: getModelOption('sleigh_hotrod') },
  { id: 'team2', label: 'Team Ouzo', color: '#78cfc3', model: getModelOption('gluhwein_truck') },
  { id: 'team3', label: 'De Olympiërs', color: '#db8e78', model: getModelOption('reindeer_quad') },
];
const createPreview = () => ({ phase: 'done', teamProgress: Object.fromEntries(PIECES.map((piece, index) => [piece.id, {
  isDone: true, currentLeg: 24, finishPosition: index + 1, challengePoints: 30, score: 300 - index * 10,
  playerDrinks: { driver: { name: 'Chauffeur', drinks: 0 }, navigator: { name: 'Navigator', drinks: 0 } },
}])) });

/** Exercises the production UI and reducer locally without a room or database writes. */
export default function MinotaurPreview({ navigation }) {
  const [game, setGame] = useState(createPreview);
  const [run, setRun] = useState(0);
  const [teamId, setTeamId] = useState('team1');
  const reset = () => { setGame(createPreview()); setTeamId('team1'); setRun((value) => value + 1); };
  useEffect(() => {
    const timer = setInterval(() => setGame((current) => {
      let next = current;
      for (const id of ['team2', 'team3']) {
        const team = next.minotaurFinale?.teams[id];
        if (team && !team.finished) next = updateFinale(next, { type: 'move', cell: MAZE_ROUTE[team.step + 1], revision: team.revision }, id, Date.now());
      }
      return next;
    }), 1650);
    return () => clearInterval(timer);
  }, []);
  const showOutcome = (escape) => {
    const now = Date.now();
    let next = updateFinale(createPreview(), { type: 'start' }, 'team1', now - 42000);
    if (escape) {
      for (const piece of PIECES) {
        for (const cell of MAZE_ROUTE.slice(1)) {
          const revision = next.minotaurFinale.teams[piece.id].revision;
          next = updateFinale(next, { type: 'move', cell, revision }, piece.id, now - 20000);
        }
      }
    } else {
      next = updateFinale(next, { type: 'expire' }, 'team1', now);
    }
    setGame(next);
    setRun((value) => value + 1);
  };
  if (game.minotaurFinale?.revealed) return <PodiumSign canRematch gamePieces={PIECES} teamProgress={game.teamProgress} rankByPoints onRematch={reset} onLeaveGame={() => navigation.navigate('Home')} />;
  return <MinotaurFinale key={run} finale={game.minotaurFinale} pieces={PIECES} teamId={teamId} canPlay canStart onSelectTeam={setTeamId}
    onAction={(action) => setGame((current) => updateFinale(current, action, teamId, Date.now()))}
    testControls={<View style={styles.controls}>
      <Text style={styles.label}>LOKALE TEST · TWEE TEAMS SPELEN AUTOMATISCH</Text>
      <View style={styles.buttons}>{[
        ['Opnieuw', reset], ['Toon ontsnapping', () => showOutcome(true)], ['Tijd verlopen', () => showOutcome(false)], ['Sluiten', () => navigation.navigate('Home')],
      ].map(([label, onPress]) => <Pressable key={label} accessibilityRole="button" onPress={onPress} style={styles.button}><Text style={styles.text}>{label}</Text></Pressable>)}</View>
    </View>}
  />;
}
const styles = StyleSheet.create({
  controls: { marginTop: 24, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#364956', gap: 12 },
  label: { color: '#819ba4', fontSize: 10, letterSpacing: 1 }, buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { borderWidth: 1, borderColor: '#465c66', paddingVertical: 10, paddingHorizontal: 13, borderRadius: 8 }, text: { color: '#c6d5d9', fontSize: 12 },
});
