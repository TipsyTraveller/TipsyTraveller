import React, { useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ButlerOverlay from '../../GameScreen/components/ButlerOverlay';
import ChallengePopup from '../../GameScreen/components/ChallengePopup';
import GiftMoment from '../../GameScreen/components/GiftMoment';
import IntroDeck from '../../GameScreen/components/IntroDeck';
import PodiumSign from '../../GameScreen/components/PodiumSign';
import ResultSign from '../../GameScreen/components/ResultSign';
import RoadblockOverlay from '../../GameScreen/components/RoadblockOverlay';
import StarterRollOverlay from '../../GameScreen/components/StarterRollOverlay';
import TurnSign from '../../GameScreen/components/TurnSign';
import { buildChristmasRoute } from '../../GameScreen/constants/christmasEvent';
import { getModelOption } from '../../GameScreen/constants/modelOptions';
import { ROADBLOCK_CHALLENGES } from '../../GameScreen/constants/roadblocks';
import { createRouteModel } from '../../GameScreen/constants/route';
import { createStarterRoll } from '../../GameScreen/starterRoll';
import FIXTURES from './hostPreviewFixtures.json';

const PIECES = [
  { id: 'team1', label: 'Rendieren', color: '#e9b86b', model: getModelOption('sleigh_hotrod') },
  { id: 'team2', label: 'Elfen', color: '#78cfc3', model: getModelOption('gluhwein_truck') },
  { id: 'team3', label: 'Kerstballen', color: '#db8e78', model: getModelOption('reindeer_quad') },
];
const NAMES = ['Sam', 'Niels', 'Lotte', 'Jef', 'Emma', 'Wout', 'Fien', 'Bram', 'Noor'];
const param = (name) => new URLSearchParams(window.location.search).get(name);

/** Shows one host-screen popup with fixed data, without a room: /?preview=host&show=charades-playing */
export default function HostPreview() {
  const show = param('show') || 'word-explain';
  const asPhone = param('as') === 'phone';
  const routeModel = useMemo(() => createRouteModel(buildChristmasRoute()), []);
  const mountedAt = useRef(Date.now()).current;
  const fixture = FIXTURES[show];
  const members = (fixture || FIXTURES.quiz).members;
  const named = useMemo(() => Object.fromEntries(Object.entries(members).map(([teamId, players], team) => [
    teamId,
    Object.fromEntries(Object.entries(players).map(([id, player], index) => [id, { ...player, name: NAMES[team * 3 + index] }])),
  ])), [members]);
  const activePiece = PIECES.find((piece) => piece.id === (fixture?.teamId || 'team1'));

  let body = null;
  if (fixture) {
    const getNow = () => fixture.now + (Date.now() - mountedAt);
    const rename = (value) => (typeof value === 'string'
      ? value.replace(/team(\d) player (\d)/g, (_, team, index) => NAMES[(team - 1) * 3 + Number(index)])
      : value);
    const challenge = JSON.parse(JSON.stringify(fixture.challenge), (_, value) => rename(value));
    body = (
      <ChallengePopup
        activeTeamId={fixture.teamId}
        canComplete={asPhone}
        challenge={challenge}
        difficulty="medium"
        gamePieces={PIECES}
        getNow={getNow}
        isHost={!asPhone}
        isHostScreen={!asPhone}
        isTeamLeader={asPhone}
        localPlayerId={asPhone ? `${fixture.teamId}-p0` : null}
        localTeamId={asPhone ? fixture.teamId : null}
        multiplayerEnabled
        onChallengeAction={async () => true}
        onComplete={() => {}}
        party={{ large: !asPhone, onShowResultSign: null, onStartTimer: () => {}, timerStarted: true, turnNumber: 1 }}
        pieceRefs={{}}
        routeModel={routeModel}
        teamLabel={activePiece.label}
        teamMembers={named}
        teamPlayers={Object.entries(named[fixture.teamId]).map(([id, player]) => ({ id, ...player }))}
        visible
      />
    );
  } else if (show === 'gift') {
    body = (
      <GiftMoment
        canConfirm={param('confirm') === '1'}
        gift={{ number: 2, playerId: 'team2-p1', playerName: 'Emma', teamId: 'team2', title: 'Grootste dorst', copy: 'De meeste slokken tot nu toe' }}
        large={!asPhone}
        names={NAMES}
        onDone={() => {}}
        showName={!asPhone}
        teamColor={PIECES[1].color}
        teamLabel={PIECES[1].label}
      />
    );
  } else if (show === 'result') {
    body = (
      <ResultSign
        detail="Het juiste antwoord was Brussel"
        drinks={[
          { name: 'Sam', sips: 2, reason: 'Fout antwoord' },
          { name: 'Niels', sips: 2, reason: 'Fout antwoord' },
          { name: 'Elfen', sips: 1, reason: 'Gok verloren' },
        ]}
        eyebrow="RENDIEREN · +0 PUNTEN"
        getNow={Date.now}
        large={!asPhone}
        success={false}
        vehicleImage={PIECES[0].model.image}
        verdict="MISLUKT"
      />
    );
  } else if (show === 'starter') {
    const starterRoll = { ...createStarterRoll({ teamIds: PIECES.map(({ id }) => id), now: Date.now() }), rolls: { team1: 4, team2: 6 } };
    body = (
      <StarterRollOverlay
        gamePieces={PIECES}
        isHost
        large={!asPhone}
        onAdvance={() => {}}
        onRoll={() => {}}
        starterRoll={starterRoll}
        teamMembers={named}
      />
    );
  } else if (show === 'turn') {
    body = <TurnSign signShowing teamColor={PIECES[0].color} teamLabel={PIECES[0].label} vehicleImage={PIECES[0].model.image} />;
  } else if (show === 'intro') {
    body = <IntroDeck canSkip onDone={() => {}} onRouteSlide={() => {}} stopCount={25} />;
  } else if (show === 'podium') {
    body = (
      <PodiumSign
        gamePieces={PIECES}
        isTv={!asPhone}
        rankByPoints
        teamMembers={named}
        teamProgress={Object.fromEntries(PIECES.map((piece, index) => [piece.id, {
          isDone: true, currentLeg: 24, finishPosition: index + 1, challengePoints: 120 - index * 25, score: 300 - index * 10,
        }]))}
      />
    );
  } else if (show === 'butler') {
    body = (
      <ButlerOverlay
        activeTeamId="team1"
        gamePieces={PIECES}
        large={!asPhone}
        pendingTask={{ butlerPlayerId: 'team2-p1', butlerName: 'Emma' }}
        tasks={{ team3: { butlerName: 'Wout' } }}
      />
    );
  } else if (show === 'roadblock') {
    body = (
      <RoadblockOverlay
        canChoose={asPhone}
        event={{ status: param('status') || 'choice', challenge: ROADBLOCK_CHALLENGES[0], detourStops: [{ name: 'Romania' }, { name: 'Bulgaria' }] }}
        getNow={Date.now}
        large={!asPhone}
        onAction={() => {}}
        teamLabel={PIECES[0].label}
        visible
      />
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.tag}>{`host preview · ${show}${asPhone ? ' · phone' : ''}`}</Text>
      {body || <Text style={styles.list}>{['gift', 'butler', 'result', 'starter', 'turn', 'intro', 'podium', 'roadblock', ...Object.keys(FIXTURES)].join('\n')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#3E6B8C' },
  tag: { position: 'absolute', left: 8, bottom: 6, fontSize: 11, color: 'rgba(255,255,255,0.6)' },
  list: { margin: 24, fontSize: 16, lineHeight: 26, color: '#FFFFFF' },
});
