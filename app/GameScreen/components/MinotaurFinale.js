import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { MAZE_ROUTE, MAZE_SYMBOLS, mazeConnected, finaleComplete } from '../minotaurFinale';
import MinotaurEscapeScene from './MinotaurEscapeScene';

const ROAR = require('../../../assets/audio/finale/minotaur.wav');
const SYMBOL_NAMES = ['Uil', 'Bliksem', 'Amfora'];
const SYMBOL_CELLS = [11, 8, 22];
const ignoreFeedbackError = () => {};

export default function MinotaurFinale({
  finale, pieces, teamId, canPlay, canStart, onSelectTeam, onAction,
  getNow = Date.now, hapticFeedback = true, testControls,
}) {
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const [now, setNow] = useState(getNow);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [animationFinished, setAnimationFinished] = useState(false);
  const pending = useRef(false);
  const scroll = useRef(null);
  const expiryAttempt = useRef(0);
  const latestAction = useRef(onAction);
  latestAction.current = onAction;
  const player = useAudioPlayer(ROAR);
  const shake = useRef(new Animated.Value(0)).current;
  const lastRoar = useRef(0);
  const lastMistakes = useRef(finale?.teams?.[teamId]?.mistakes || 0);
  const soundPhase = useRef('');
  const previousTeam = useRef(teamId);
  const elapsed = finale ? now - finale.startsAt : -1;
  const complete = finaleComplete(finale);
  const preview = elapsed >= 0 && elapsed < 8000 && !complete;
  const playing = elapsed >= 8000 && elapsed < 38000 && !complete;
  const team = finale?.teams?.[teamId];
  const piece = pieces.find((item) => item.id === teamId);
  const position = MAZE_ROUTE[team?.step || 0];
  const escaped = team?.step === MAZE_ROUTE.length - 1;
  const showEscape = complete || escaped;
  const escapedPieces = complete
    ? pieces.filter((item) => finale.teams[item.id]?.step === MAZE_ROUTE.length - 1)
    : pieces.filter((item) => item.id === teamId && escaped);
  const escapeKey = escapedPieces.map((item) => item.id).join('-');
  const hasStarted = Boolean(finale);
  const seconds = Math.max(0, Math.ceil((38000 - elapsed) / 1000));

  useEffect(() => {
    const timer = setInterval(() => setNow(getNow()), 100);
    return () => clearInterval(timer);
  }, [getNow]);

  const roar = useCallback((force = false) => {
    if ((!soundEnabled && !force) || Date.now() - lastRoar.current < 3800) return;
    lastRoar.current = Date.now();
    try {
      player.volume = .65;
      player.seekTo(0).catch(ignoreFeedbackError);
      // Keep play in the initiating gesture for browsers with autoplay restrictions.
      player.play();
    } catch { /* Audio availability never blocks a move. */ }
  }, [player, soundEnabled]);

  useEffect(() => {
    if (!soundEnabled) player.pause();
  }, [player, soundEnabled]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') player.pause();
    });
    return () => { subscription.remove(); player.pause(); };
  }, [player]);

  useEffect(() => {
    if (showEscape) player.pause();
  }, [player, showEscape]);

  const act = useCallback(async (action) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const accepted = await latestAction.current(action);
      setError(accepted === false ? 'Actie niet bevestigd. Controleer je verbinding en probeer opnieuw.' : '');
    } catch {
      setError('Verbinding onderbroken. Je voortgang blijft bewaard. Probeer opnieuw.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (finale && !complete && now >= finale.startsAt + 38000 && now - expiryAttempt.current >= 2000) {
      expiryAttempt.current = now;
      act({ type: 'expire' });
    }
  }, [act, complete, finale, now]);

  useEffect(() => {
    const phase = playing && !showEscape ? (seconds <= 10 ? 'danger' : 'running') : 'quiet';
    if (phase !== soundPhase.current && phase !== 'quiet') roar();
    soundPhase.current = phase;
  }, [playing, seconds, roar, showEscape]);

  useEffect(() => {
    if (previousTeam.current !== teamId) {
      previousTeam.current = teamId;
      lastMistakes.current = team?.mistakes || 0;
      return;
    }
    if ((team?.mistakes || 0) > lastMistakes.current) {
      roar();
      if (hapticFeedback) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(ignoreFeedbackError);
      const animation = Animated.sequence([8, -8, 5, -5, 0].map((value) => Animated.timing(shake, { toValue: value, duration: 55, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' })));
      animation.start();
    }
    lastMistakes.current = team?.mistakes || 0;
  }, [hapticFeedback, roar, shake, team?.mistakes, teamId]);

  useEffect(() => { setAnimationFinished(false); }, [showEscape, escapeKey]);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [hasStarted, preview, showEscape]);
  const title = complete ? 'Athene is van jullie.' : escaped ? 'Ontsnapt!' : 'Het labyrint\nvan de Minotaurus';
  const phaseLabel = !finale ? 'DE LAATSTE BEPROEVING' : complete ? 'DE FINALE IS GESPEELD' : elapsed < 0 ? 'DE POORTEN OPENEN' : preview ? 'ONTHOUD DE GOUDEN DRAAD' : escaped ? 'WACHT OP DE ANDERE TEAMS' : 'VIND DE UITGANG';

  return <Modal visible transparent animationType="fade" onRequestClose={() => {}}>
    <View style={styles.backdrop}>
      <ScrollView ref={scroll} style={styles.scroll} contentContainerStyle={styles.panel}>
        <View style={styles.topbar}>
          <Text style={styles.location}>GRIEKENLAND / ATHENE</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={soundEnabled ? 'Minotaurusgeluid uitzetten' : 'Minotaurusgeluid aanzetten'} onPress={() => {
            if (!soundEnabled) roar(true);
            setSoundEnabled((value) => !value);
          }} style={styles.soundButton}><Text style={styles.soundText}>{soundEnabled ? '◖ Geluid aan' : '◖ Geluid uit'}</Text></Pressable>
        </View>
        <View style={[styles.body, wide && styles.bodyWide]}>
          <View style={[styles.story, wide && styles.storyWide]}>
            <Text style={styles.eyebrow}>{phaseLabel}</Text>
            <Text style={[styles.title, wide && styles.titleWide]}>{title}</Text>
            {(!playing && !preview) || wide || showEscape ? <MinotaurEscapeScene key={escapeKey} escaped={showEscape} pieces={escapedPieces} onComplete={() => setAnimationFinished(true)} /> : null}
            {finale && elapsed < 0 && !complete ? <Text style={styles.countdown}>{Math.ceil(-elapsed / 1000)}</Text> : null}
            {showEscape ? <Text style={styles.copy}>{escaped ? 'Jullie voertuig breekt door de poort. De laatste punten zijn binnen.' : complete ? 'De jacht is voorbij. De punten en slokken zijn geteld.' : ''}</Text> : null}
            {wide && playing && !showEscape ? <Text style={styles.storyHint}>{'Het gebrul komt dichterbij.\nJullie kennen de weg naar buiten.'}</Text> : null}
          </View>
          <View style={[styles.playArea, wide && styles.playAreaWide]}>
            {!finale ? <>
              <Text style={styles.intro}>{'Drie symbolen. Eén uitweg.\nDertig seconden voor de eeuwige roem.'}</Text>
              <View style={styles.instructions}>
                <Text style={styles.instruction}><Text style={styles.gold}>8 seconden</Text> om de gouden route te onthouden.</Text>
                <Text style={styles.instruction}><Text style={styles.gold}>30 seconden</Text> om samen te ontsnappen. De teamleider tikt de volgende stap aan.</Text>
                <Text style={styles.instruction}><Text style={styles.gold}>20 punten</Text> te verdienen. Elk symbool geeft 5 punten, de uitgang nog eens 5.</Text>
              </View>
              <View style={styles.penalty}><Text style={styles.penaltyText}>Verkeerde afslag? De Minotaurus brult en je blijft op je laatste goede vak. Eén teamlid krijgt een slok, maximaal twee slokken voor het hele team.</Text></View>
              {canStart ? <Pressable accessibilityRole="button" disabled={busy} style={styles.button} onPress={() => {
                setSoundEnabled(true);
                roar(true);
                act({ type: 'start' });
              }}><Text style={styles.buttonText}>{busy ? 'Poorten openen…' : 'Open de poorten  →'}</Text></Pressable> : <Text style={styles.copy}>Iedereen is aangekomen. De host opent zo de poorten.</Text>}
            </> : <>
              {!complete && !escaped ? <View style={styles.timerRow}>
                <View><Text style={styles.teamName}>{piece?.label || piece?.name || 'Alle teams'}</Text><Text style={styles.timerLabel}>{preview ? 'Onthoud de route' : elapsed < 0 ? 'Maak je klaar' : 'Tijd tot de poort sluit'}</Text></View>
                <Text style={[styles.timer, playing && seconds <= 10 && styles.danger]}>{preview ? Math.ceil((8000 - elapsed) / 1000) : elapsed < 0 ? '30' : String(seconds).padStart(2, '0')}<Text style={styles.timerUnit}> s</Text></Text>
              </View> : null}
              {team && !team.finished ? <>
                <View style={styles.symbols}>{SYMBOL_CELLS.map((cell, index) => {
                  const collected = MAZE_ROUTE.indexOf(cell) <= team.step;
                  return <View key={cell} style={[styles.symbolBadge, collected && styles.collected]}><Text style={styles.badgeText}>{MAZE_SYMBOLS[cell]}  {SYMBOL_NAMES[index]} {collected ? '✓' : ''}</Text></View>;
                })}</View>
                <Animated.View style={[styles.mazeFrame, { transform: [{ translateX: shake }] }]}>
                  <View style={styles.maze}>{Array.from({ length: 25 }, (_, cell) => {
                    const neighbors = [cell - 5, cell + 1, cell + 5, cell - 1];
                    const lit = preview && MAZE_ROUTE.includes(cell);
                    const available = canPlay && playing && !busy && mazeConnected(position, cell);
                    return <Pressable key={cell} accessibilityRole="button" accessibilityLabel={`Vak ${cell + 1}${MAZE_SYMBOLS[cell] ? `, ${SYMBOL_NAMES[SYMBOL_CELLS.indexOf(cell)]}` : ''}${cell === 24 ? ', uitgang' : ''}`} accessibilityState={{ disabled: !available, selected: cell === position }} disabled={!available} onPress={() => act({ type: 'move', cell, revision: team.revision })} style={({ pressed }) => [styles.cell, {
                      borderTopWidth: mazeConnected(cell, neighbors[0]) ? 0 : 3,
                      borderRightWidth: mazeConnected(cell, neighbors[1]) ? 0 : 3,
                      borderBottomWidth: mazeConnected(cell, neighbors[2]) ? 0 : 3,
                      borderLeftWidth: mazeConnected(cell, neighbors[3]) ? 0 : 3,
                    }, lit && styles.lit, cell === position && styles.current, pressed && styles.pressed]}><Text style={styles.symbol}>{cell === position ? '🔥' : MAZE_SYMBOLS[cell] || (cell === 24 ? '↗' : lit ? '•' : '')}</Text></Pressable>;
                  })}</View>
                </Animated.View>
                <Text accessibilityLiveRegion="polite" style={[styles.hint, team.mistakes > 0 && styles.danger]}>{team.mistakes ? `De Minotaurus is dichtbij · ${Math.min(2, team.mistakes)}/2 teamslokken` : preview ? 'Volg de draad van het vuur naar de uitgang ↗' : canPlay ? 'Tik op een aangrenzend vak. Je team mag helpen.' : 'Kijk mee en help je teamleider de weg te vinden.'}</Text>
              </> : <Text style={styles.resultHeading}>{complete ? 'De buit van het labyrint' : escaped ? 'Jullie zijn veilig in Athene.' : team?.finished ? 'De tijd is op. Jullie gevonden symbolen tellen mee.' : 'De teams spelen. Volg hun voortgang hieronder.'}</Text>}
              {onSelectTeam ? <View style={styles.teamSelector}>{pieces.map((item) => <Pressable key={item.id} accessibilityRole="button" onPress={() => onSelectTeam(item.id)} style={[styles.teamTab, item.id === teamId && styles.teamTabActive]}><Text style={styles.badgeText}>{item.label || item.name || item.id}</Text></Pressable>)}</View> : null}
              <View style={styles.results}>{pieces.map((item) => {
                const result = finale.teams[item.id];
                const found = SYMBOL_CELLS.filter((cell) => MAZE_ROUTE.indexOf(cell) <= (result?.step || 0)).length;
                return <View key={item.id} style={styles.resultRow}><View style={[styles.teamDot, { backgroundColor: item.color || '#eac47b' }]} /><View style={styles.resultName}><Text style={styles.teamName}>{item.label || item.name || item.id}</Text><Text style={styles.resultStatus}>{result?.finished ? result.step === MAZE_ROUTE.length - 1 ? 'Ontsnapt' : 'Tijd verstreken' : `${found}/3 symbolen`}</Text></View><Text style={styles.points}>{result?.finished ? `+${result.points}` : `${found * 5}`}</Text><Text style={styles.sips}>{result?.finished ? `${result.sips} slok${result.sips === 1 ? '' : 'ken'}` : 'punten'}</Text></View>;
              })}</View>
              {complete && canStart ? <Pressable accessibilityRole="button" disabled={busy || !animationFinished} style={[styles.button, !animationFinished && styles.disabled]} onPress={() => act({ type: 'reveal' })}><Text style={styles.buttonText}>{animationFinished ? 'Onthul het podium  →' : 'Athene verwelkomt jullie…'}</Text></Pressable> : complete ? <Text style={styles.copy}>De host onthult zo het podium.</Text> : null}
            </>}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          </View>
        </View>
        {testControls}
      </ScrollView>
    </View>
  </Modal>;
}
const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#071019f5', alignItems: 'center', justifyContent: 'center', padding: 12 },
  scroll: { width: '100%', maxWidth: 1050, flexGrow: 0 },
  panel: { padding: 22, borderRadius: 24, backgroundColor: '#101f2a', borderWidth: 1, borderColor: '#7d6540' },
  topbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22, gap: 8 },
  location: { color: '#91aaa9', fontSize: 10, letterSpacing: 2, fontWeight: '700' },
  soundButton: { paddingVertical: 9, paddingHorizontal: 12, borderWidth: 1, borderColor: '#364956', borderRadius: 20 }, soundText: { color: '#c4cece', fontSize: 11 },
  body: { gap: 20 }, bodyWide: { flexDirection: 'row', gap: 36 }, story: { gap: 12 }, storyWide: { flex: 1, paddingTop: 18 },
  playArea: { gap: 12 }, playAreaWide: { width: 410 },
  eyebrow: { color: '#e9bd73', fontSize: 10, letterSpacing: 2, fontWeight: '700' },
  title: { color: '#fff2d6', fontSize: 30, lineHeight: 34, fontWeight: '900', letterSpacing: -.8 }, titleWide: { fontSize: 41, lineHeight: 46, marginBottom: 12 },
  intro: { color: '#f0e2c9', fontSize: 21, lineHeight: 29, fontWeight: '600' },
  copy: { color: '#b8c8cc', lineHeight: 22, marginTop: 8 }, storyHint: { color: '#92aeb3', fontSize: 15, lineHeight: 24, marginTop: 10 },
  instructions: { gap: 12, marginVertical: 8 }, instruction: { color: '#bac9cc', fontSize: 14, lineHeight: 22 }, gold: { color: '#f3cc86', fontWeight: '800' },
  penalty: { padding: 14, borderRadius: 12, backgroundColor: '#2c2926', borderLeftWidth: 3, borderLeftColor: '#cf975e' }, penaltyText: { color: '#d9c4a6', fontSize: 12, lineHeight: 19 },
  button: { backgroundColor: '#eac47b', borderRadius: 12, paddingVertical: 17, paddingHorizontal: 14, marginTop: 6, alignItems: 'center' }, buttonText: { color: '#15232c', fontSize: 15, fontWeight: '800' }, disabled: { opacity: .5 },
  countdown: { color: '#ffda91', fontSize: 60, fontWeight: '900', textAlign: 'center' },
  timerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, teamName: { color: '#ebdfc9', fontSize: 13, fontWeight: '700' }, timerLabel: { color: '#91a5ad', fontSize: 11, marginTop: 4 }, timer: { color: '#ffda91', fontSize: 39, fontWeight: '800', fontVariant: ['tabular-nums'] }, timerUnit: { fontSize: 14 },
  symbols: { flexDirection: 'row', gap: 6 }, symbolBadge: { flex: 1, paddingVertical: 9, alignItems: 'center', backgroundColor: '#1b2c37', borderRadius: 8, borderWidth: 1, borderColor: '#344650' }, collected: { backgroundColor: '#28473e', borderColor: '#6e9a76' }, badgeText: { color: '#d9d4c6', fontSize: 11, fontWeight: '600' },
  mazeFrame: { padding: 10, backgroundColor: '#0a151e', borderWidth: 1, borderColor: '#6f5c3c', borderRadius: 12 },
  maze: { width: '100%', aspectRatio: 1, flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#192d3b' },
  cell: { width: '20%', height: '20%', borderColor: '#9a8157', alignItems: 'center', justifyContent: 'center' }, lit: { backgroundColor: '#8b703f' }, current: { backgroundColor: '#426d71' }, pressed: { backgroundColor: '#5d7f79' }, symbol: { fontSize: 26, color: '#ffe2a1' },
  hint: { color: '#a2b7ba', textAlign: 'center', fontSize: 11, lineHeight: 17 }, danger: { color: '#f6ac91' },
  resultHeading: { color: '#f5d399', fontSize: 20, fontWeight: '700', marginVertical: 14 }, results: { gap: 2 }, resultRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#2c3b42' }, resultName: { flex: 1 }, resultStatus: { color: '#91a6ac', fontSize: 11, marginTop: 3 }, teamDot: { width: 6, height: 24, borderRadius: 3 }, points: { color: '#f8d48c', fontSize: 25, fontWeight: '800' }, sips: { color: '#a9b8bc', fontSize: 11, minWidth: 46 },
  teamSelector: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' }, teamTab: { padding: 10, borderWidth: 1, borderColor: '#334954', borderRadius: 8 }, teamTabActive: { backgroundColor: '#3e5355', borderColor: '#d1b073' },
  error: { color: '#ffb49a', fontSize: 12, lineHeight: 18, marginTop: 8 },
});
