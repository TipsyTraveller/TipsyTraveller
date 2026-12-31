import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MinotaurFinale from '../../GameScreen/components/MinotaurFinale';
import PodiumSign from '../../GameScreen/components/PodiumSign';
import {
  FINALE_COUNTDOWN_MS,
  FINALE_PREVIEW_MS,
  MAZE_ROUTE,
  finaleComplete,
  updateFinale,
} from '../../GameScreen/minotaurFinale';
import { getTeamScore } from '../../GameScreen/gameplayState';
import { getModelOption } from '../../GameScreen/constants/modelOptions';

const PIECES = [
  { id: 'team1', label: 'De Nachtbrakers', color: '#e9b86b', model: getModelOption('sleigh_hotrod') },
  { id: 'team2', label: 'Team Ouzo', color: '#78cfc3', model: getModelOption('gluhwein_truck') },
  { id: 'team3', label: 'De Olympiërs', color: '#db8e78', model: getModelOption('reindeer_quad') },
];

const TEAM_MEMBERS = {
  team1: {
    team1_p1: { name: 'Niels', isLeader: true },
    team1_p2: { name: 'Sofie', isLeader: false },
  },
  team2: {
    team2_p1: { name: 'Bram', isLeader: true },
    team2_p2: { name: 'Lotte', isLeader: false },
  },
  team3: {
    team3_p1: { name: 'Daan', isLeader: true },
    team3_p2: { name: 'Eva', isLeader: false },
  },
};

const ROLES = [
  { id: 'host', label: 'Host & Leider' },
  { id: 'leader', label: 'Alleen Leider' },
  { id: 'tv', label: 'TV (Toeschouwer)' },
];

const createPreview = () => ({
  phase: 'done',
  teamProgress: Object.fromEntries(PIECES.map((piece, index) => {
    const finishPosition = index + 1;
    const challengePoints = 30;
    const members = TEAM_MEMBERS[piece.id];
    return [piece.id, {
      isDone: true,
      currentLeg: 24,
      finishPosition,
      challengePoints,
      score: getTeamScore({ challengePoints, currentLeg: 24, finishPosition }),
      playerDrinks: Object.fromEntries(
        Object.entries(members).map(([playerId, member]) => [playerId, { name: member.name, drinks: 0 }])
      ),
    }];
  })),
});

/** Exercises the production UI and reducer locally without a room or database writes. */
export default function MinotaurPreview({ navigation }) {
  const [game, setGame] = useState(createPreview);
  const [run, setRun] = useState(0);
  const [teamId, setTeamId] = useState('team1');
  const [role, setRole] = useState('host');
  const [botsEnabled, setBotsEnabled] = useState(true);
  const gameRef = useRef(game);
  gameRef.current = game;

  const isTv = role === 'tv';
  const activeTeamId = isTv ? null : teamId;

  const reset = () => {
    setGame(createPreview());
    setTeamId('team1');
    setRun((value) => value + 1);
  };

  useEffect(() => {
    if (!botsEnabled) return undefined;
    const timer = setInterval(() => {
      setGame((current) => {
        if (!current.minotaurFinale) return current;
        let next = current;
        const botTeams = isTv ? PIECES.map((p) => p.id) : PIECES.map((p) => p.id).filter((id) => id !== teamId);
        for (const id of botTeams) {
          const team = next.minotaurFinale?.teams[id];
          if (team && !team.finished) {
            next = updateFinale(
              next,
              { type: 'move', cell: MAZE_ROUTE[team.step + 1], revision: team.revision },
              id,
              Date.now(),
              TEAM_MEMBERS
            );
          }
        }
        return next;
      });
    }, 1650);
    return () => clearInterval(timer);
  }, [botsEnabled, isTv, teamId]);

  const jumpToPlaying = () => {
    const now = Date.now();
    const base = gameRef.current.minotaurFinale && !finaleComplete(gameRef.current.minotaurFinale)
      ? gameRef.current
      : updateFinale(createPreview(), { type: 'start' }, 'team1', now, TEAM_MEMBERS);
    if (!base.minotaurFinale) return;
    setGame({
      ...base,
      minotaurFinale: {
        ...base.minotaurFinale,
        startsAt: now - FINALE_PREVIEW_MS - 100,
      },
    });
  };

  const showOutcome = (escape) => {
    const now = Date.now();
    let next = updateFinale(createPreview(), { type: 'start' }, 'team1', now - (FINALE_COUNTDOWN_MS + 42000), TEAM_MEMBERS);
    if (escape) {
      for (const piece of PIECES) {
        if (piece.id === 'team2') {
          // Give Team Ouzo one mistake so sip settlement and recipient names are exercised too.
          next = updateFinale(next, { type: 'move', cell: 1, revision: 0 }, piece.id, now - 20000, TEAM_MEMBERS);
          next = updateFinale(next, { type: 'move', cell: 2, revision: 1 }, piece.id, now - 19500, TEAM_MEMBERS);
          for (const cell of MAZE_ROUTE.slice(2)) {
            const revision = next.minotaurFinale.teams[piece.id].revision;
            next = updateFinale(next, { type: 'move', cell, revision }, piece.id, now - 19000, TEAM_MEMBERS);
          }
          continue;
        }
        for (const cell of MAZE_ROUTE.slice(1)) {
          const revision = next.minotaurFinale.teams[piece.id].revision;
          next = updateFinale(next, { type: 'move', cell, revision }, piece.id, now - 20000, TEAM_MEMBERS);
        }
      }
    } else {
      // Simulate partial progress + two mistakes for Team 1 before timeout.
      next = updateFinale(next, { type: 'move', cell: 1, revision: 0 }, 'team1', now - 20000, TEAM_MEMBERS);
      next = updateFinale(next, { type: 'move', cell: 2, revision: 1 }, 'team1', now - 19500, TEAM_MEMBERS);
      next = updateFinale(next, { type: 'move', cell: 2, revision: 2 }, 'team1', now - 19000, TEAM_MEMBERS);
      next = updateFinale(next, { type: 'expire' }, 'team1', now, TEAM_MEMBERS);
    }
    setGame(next);
    setRun((value) => value + 1);
  };

  const handleClose = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Home');
  };

  const handleAction = (action) => {
    const current = gameRef.current;
    const next = updateFinale(current, action, activeTeamId, Date.now(), TEAM_MEMBERS);
    if (next === current) return false;
    setGame(next);
    return true;
  };

  return (
    <View style={styles.screen}>
      {game.minotaurFinale?.revealed ? (
        <PodiumSign
          canRematch
          gamePieces={PIECES}
          isTv={isTv}
          teamMembers={TEAM_MEMBERS}
          teamProgress={game.teamProgress}
          rankByPoints
          onRematch={reset}
          onLeaveGame={handleClose}
        />
      ) : (
        <MinotaurFinale
          key={run}
          finale={game.minotaurFinale}
          pieces={PIECES}
          teamId={activeTeamId}
          canPlay={!isTv}
          canStart={role === 'host'}
          onSelectTeam={isTv ? null : setTeamId}
          onAction={handleAction}
          testControls={(
            <View style={styles.controls}>
              <Text style={styles.label}>
                {`LOKALE SANDBOX · ${botsEnabled ? 'ANDERE TEAMS SPELEN AUTOMATISCH' : 'BOTS GEPAUZEERD'}`}
              </Text>
              <View style={styles.buttons}>
                {ROLES.map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => setRole(item.id)}
                    style={[styles.button, role === item.id && styles.activeButton]}
                  >
                    <Text style={[styles.text, role === item.id && styles.activeText]}>{item.label}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.buttons}>
                {[
                  ['Opnieuw', reset],
                  ['Direct spelen (sla 8s over)', jumpToPlaying],
                  [botsEnabled ? 'Bots: AAN' : 'Bots: UIT', () => setBotsEnabled((value) => !value)],
                  ['Toon ontsnapping', () => showOutcome(true)],
                  ['Tijd verlopen', () => showOutcome(false)],
                  ['Sluiten', handleClose],
                ].map(([label, onPress]) => (
                  <Pressable key={label} accessibilityRole="button" onPress={onPress} style={styles.button}>
                    <Text style={styles.text}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#071019' },
  controls: { marginTop: 18, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#364956', gap: 10 },
  label: { color: '#819ba4', fontSize: 10, letterSpacing: 1 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { borderWidth: 1, borderColor: '#465c66', paddingVertical: 8, paddingHorizontal: 11, borderRadius: 8 },
  activeButton: { backgroundColor: '#3e5355', borderColor: '#d1b073' },
  text: { color: '#c6d5d9', fontSize: 12 },
  activeText: { color: '#fff2d6', fontWeight: '700' },
});
