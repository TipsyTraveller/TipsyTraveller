import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MinotaurFinale from '../../GameScreen/components/MinotaurFinale';
import PodiumSign from '../../GameScreen/components/PodiumSign';
import {
  FINALE_COUNTDOWN_MS,
  FINALE_PREVIEW_MS,
  MAZES,
  finaleComplete,
  getMaze,
  mazeConnected,
  updateFinale,
} from '../../GameScreen/minotaurFinale';
import { getTeamScore } from '../../GameScreen/gameplayState';
import { getModelOption } from '../../GameScreen/constants/modelOptions';

const PIECES = [
  { id: 'team1', label: 'De Nachtbrakers', color: '#D6A146', model: getModelOption('sleigh_hotrod') },
  { id: 'team2', label: 'Team Ouzo', color: '#1BA39C', model: getModelOption('gluhwein_truck') },
  { id: 'team3', label: 'De Olympiërs', color: '#C85A4A', model: getModelOption('reindeer_quad') },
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
  { id: 'host', label: 'HOST & LEIDER' },
  { id: 'leader', label: 'ALLEEN LEIDER' },
  { id: 'tv', label: 'TV (KIJKEN)' },
];

const findWrongNeighbor = (maze, step) => {
  const pos = maze.route[step];
  const nextCorrect = maze.route[step + 1];
  for (let cell = 0; cell < maze.size * maze.size; cell += 1) {
    if (cell !== nextCorrect && mazeConnected(pos, cell, maze)) return cell;
  }
  return maze.route[Math.max(0, step - 1)];
};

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
  const [mazeIndex, setMazeIndex] = useState(0);
  const gameRef = useRef(game);
  gameRef.current = game;

  const isTv = role === 'tv';
  const activeTeamId = isTv ? null : teamId;
  const currentMaze = getMaze(game.minotaurFinale?.mazeIndex ?? mazeIndex);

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
        const maze = getMaze(current.minotaurFinale.mazeIndex);
        let next = current;
        const botTeams = isTv ? PIECES.map((p) => p.id) : PIECES.map((p) => p.id).filter((id) => id !== teamId);
        for (const id of botTeams) {
          const team = next.minotaurFinale?.teams[id];
          if (team && !team.finished) {
            next = updateFinale(
              next,
              { type: 'move', cell: maze.route[team.step + 1], revision: team.revision },
              id,
              Date.now(),
              TEAM_MEMBERS
            );
          }
        }
        return next;
      });
    }, 1150);
    return () => clearInterval(timer);
  }, [botsEnabled, isTv, teamId]);

  const cycleMaze = () => {
    const nextIndex = (mazeIndex + 1) % MAZES.length;
    setMazeIndex(nextIndex);
    const now = Date.now();
    const restarted = updateFinale(
      createPreview(),
      { type: 'start', mazeIndex: nextIndex },
      'team1',
      now - FINALE_COUNTDOWN_MS,
      TEAM_MEMBERS
    );
    setGame(restarted);
    setRun((value) => value + 1);
  };

  const jumpToPlaying = () => {
    const now = Date.now();
    const base = gameRef.current.minotaurFinale && !finaleComplete(gameRef.current.minotaurFinale)
      ? gameRef.current
      : updateFinale(createPreview(), { type: 'start', mazeIndex }, 'team1', now, TEAM_MEMBERS);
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
    const maze = getMaze(mazeIndex);
    const wrongCell = findWrongNeighbor(maze, 1);
    let next = updateFinale(
      createPreview(),
      { type: 'start', mazeIndex },
      'team1',
      now - (FINALE_COUNTDOWN_MS + 42000),
      TEAM_MEMBERS
    );
    if (escape) {
      for (const piece of PIECES) {
        if (piece.id === 'team2') {
          // One mistake on step 1 knocks Team Ouzo back to Start, then they complete the full route.
          next = updateFinale(next, { type: 'move', cell: maze.route[1], revision: 0 }, piece.id, now - 20000, TEAM_MEMBERS);
          next = updateFinale(next, { type: 'move', cell: wrongCell, revision: 1 }, piece.id, now - 19500, TEAM_MEMBERS);
          for (const cell of maze.route.slice(1)) {
            const revision = next.minotaurFinale.teams[piece.id].revision;
            next = updateFinale(next, { type: 'move', cell, revision }, piece.id, now - 19000, TEAM_MEMBERS);
          }
          continue;
        }
        for (const cell of maze.route.slice(1)) {
          const revision = next.minotaurFinale.teams[piece.id].revision;
          next = updateFinale(next, { type: 'move', cell, revision }, piece.id, now - 20000, TEAM_MEMBERS);
        }
      }
    } else {
      // Team 1 reaches checkpoint 1 (owl) then takes two wrong turns before timeout.
      const firstCheckpointIdx = maze.route.indexOf(maze.symbolCells[0]);
      for (const cell of maze.route.slice(1, firstCheckpointIdx + 1)) {
        const revision = next.minotaurFinale.teams.team1.revision;
        next = updateFinale(next, { type: 'move', cell, revision }, 'team1', now - 20000, TEAM_MEMBERS);
      }
      const wrongAtCp = findWrongNeighbor(maze, firstCheckpointIdx);
      let rev = next.minotaurFinale.teams.team1.revision;
      next = updateFinale(next, { type: 'move', cell: wrongAtCp, revision: rev }, 'team1', now - 19500, TEAM_MEMBERS);
      rev = next.minotaurFinale.teams.team1.revision;
      next = updateFinale(next, { type: 'move', cell: wrongAtCp, revision: rev }, 'team1', now - 19000, TEAM_MEMBERS);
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
    const enriched = action.type === 'start' ? { ...action, mazeIndex } : action;
    const next = updateFinale(current, enriched, activeTeamId, Date.now(), TEAM_MEMBERS);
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
              <Text allowFontScaling={false} style={styles.label}>
                {`SANDBOX · ${botsEnabled ? 'BOTS AAN' : 'BOTS UIT'} · DOOLHOF ${mazeIndex + 1}/${MAZES.length} (${currentMaze.name.toUpperCase()})`}
              </Text>
              <View style={styles.buttons}>
                {ROLES.map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => setRole(item.id)}
                    style={[styles.button, role === item.id && styles.activeButton]}
                  >
                    <Text allowFontScaling={false} style={[styles.text, role === item.id && styles.activeText]}>
                      {item.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.buttons}>
                {[
                  ['OPNIEUW', reset],
                  [`DOOLHOF (${mazeIndex + 1}/${MAZES.length})`, cycleMaze],
                  ['DIRECT SPELEN', jumpToPlaying],
                  [botsEnabled ? 'BOTS: AAN' : 'BOTS: UIT', () => setBotsEnabled((value) => !value)],
                  ['ONTSNAPPING', () => showOutcome(true)],
                  ['TIJD OP', () => showOutcome(false)],
                  ['SLUITEN', handleClose],
                ].map(([label, onPress]) => (
                  <Pressable key={label} accessibilityRole="button" onPress={onPress} style={styles.button}>
                    <Text allowFontScaling={false} style={styles.text}>{label}</Text>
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
  screen: { flex: 1, backgroundColor: '#223144' },
  controls: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#D8CCB2',
    gap: 6,
  },
  label: { fontFamily: 'dogicapixelbold', color: '#607285', fontSize: 6.5 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  button: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#D8CCB2',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 7,
  },
  activeButton: { backgroundColor: '#2C3E50', borderColor: '#2C3E50' },
  text: { fontFamily: 'dogicapixelbold', color: '#2C3E50', fontSize: 6.5 },
  activeText: { color: '#FFF1CD' },
});
