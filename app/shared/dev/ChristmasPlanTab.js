import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  CHRISTMAS_PLAYABLE_STOPS, CHRISTMAS_TEAM_IDS, createChristmasPlan, getChristmasAssignmentKey,
  getChristmasChallenges, getChristmasContentOptions,
} from '../../GameScreen/constants/christmasPlan';
import {
  QUIZ_CHALLENGE_TYPE, QUIZ_OPTION_COUNT, QUIZ_SIPS_PER_PLAYER, QUIZ_SUCCESS_POINTS,
} from '../../GameScreen/constants/quiz';
import { CHARADES, PARTY_ACTIVITY_TYPE } from '../../GameScreen/constants/partyActivities';
import { loadChristmasPlan, saveChristmasPlan } from '../christmas/christmasPlanStorage';

const teamLabel = (teamId) => `Team ${CHRISTMAS_TEAM_IDS.indexOf(teamId) + 1}`;
const displayTitle = (title) => title.replace(/\{targetPlayerName\}/g, 'de gekozen speler');
const matches = (label, query) => label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());

function Action({ label, onPress, disabled }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={[styles.action, disabled && styles.disabled]}>
      <Text style={styles.accent}>{label}</Text>
    </Pressable>
  );
}

function QuizEditor({ assignment, pending, onSave }) {
  const [prompt, setPrompt] = useState(assignment?.prompt || '');
  const [options, setOptions] = useState(assignment?.options || Array(QUIZ_OPTION_COUNT).fill(''));
  const [correctIndex, setCorrectIndex] = useState(assignment?.correctIndex ?? null);

  return (
    <>
      <Text style={styles.copy}>
        +{QUIZ_SUCCESS_POINTS} punten bij juist. {QUIZ_SIPS_PER_PLAYER} slokken per speler van het gekozen team of, bij fout, van het eigen team.
      </Text>
      <TextInput accessibilityLabel="Quizvraag" placeholder="Schrijf de vraag…" placeholderTextColor="#a9b8c4"
        style={styles.input} value={prompt} onChangeText={setPrompt} maxLength={240} multiline editable={!pending} />
      {options.map((option, index) => {
        const label = `Antwoord ${String.fromCharCode(65 + index)}`;
        const selected = index === correctIndex;
        return (
          <View key={index} style={styles.quizOption}>
            <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor="#a9b8c4"
              style={[styles.input, styles.quizInput]} value={option} maxLength={100} editable={!pending}
              onChangeText={(value) => setOptions((previous) => previous.map((entry, i) => i === index ? value : entry))} />
            <Pressable accessibilityRole="radio" accessibilityLabel={`${label} is juist`}
              accessibilityState={{ checked: selected, disabled: pending }} disabled={pending}
              onPress={() => setCorrectIndex(index)} style={[styles.action, styles.correctChoice, selected && styles.selected]}>
              <Text style={styles.accent}>{selected ? '✓ Juist' : 'Markeer juist'}</Text>
            </Pressable>
          </View>
        );
      })}
      <Action label="Sla quizvraag op" disabled={pending || !prompt.trim() || options.some((option) => !option.trim()) || correctIndex === null}
        onPress={() => onSave({ type: QUIZ_CHALLENGE_TYPE, prompt, options, correctIndex })} />
    </>
  );
}

function AssignmentEditor({ stop, assignments, teamId, pending, onSave }) {
  const current = assignments[teamId];
  const authoredQuiz = current.type === QUIZ_CHALLENGE_TYPE ? current : null;
  const [mode, setMode] = useState(current.challengeId ? 'catalogue' : authoredQuiz ? 'quiz' : 'text');
  const [challengeId, setChallengeId] = useState('');
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState(current.title || '');
  const [secretWord, setSecretWord] = useState(current.word || '');
  const authoredActivity = current.type === PARTY_ACTIVITY_TYPE;
  const [prompt, setPrompt] = useState(authoredQuiz ? '' : current.prompt || '');
  const taken = new Set(CHRISTMAS_TEAM_IDS.filter((id) => id !== teamId)
    .map((id) => getChristmasAssignmentKey(assignments[id])));
  const challenges = getChristmasChallenges(stop);
  const challenge = challenges.find(({ id }) => id === challengeId);
  const options = challenge ? getChristmasContentOptions(stop, challenge.id) : [];

  const showCatalogue = () => {
    setMode('catalogue');
    setChallengeId('');
    setQuery('');
  };

  return (
    <View style={styles.editor}>
      <Text style={styles.heading}>{teamLabel(teamId)} · {stop.name}</Text>
      <View style={styles.actions}>
        <Action label="Kies bestaande opdracht" onPress={showCatalogue} disabled={pending || (mode === 'catalogue' && !challenge)} />
        <Action label="Schrijf opdracht" onPress={() => setMode('text')} disabled={pending || mode === 'text'} />
        <Action label="Quizvraag" onPress={() => setMode('quiz')} disabled={pending || mode === 'quiz'} />
      </View>
      {mode === 'quiz' ? (
        <QuizEditor assignment={authoredQuiz} pending={pending} onSave={onSave} />
      ) : mode === 'text' ? (
        <>
          <TextInput accessibilityLabel="Titel" placeholder="Titel" placeholderTextColor="#a9b8c4"
            style={styles.input} value={title} onChangeText={setTitle} maxLength={100} editable={!pending} />
          <TextInput accessibilityLabel="Opdrachttekst" placeholder="Wat moet het team doen?" placeholderTextColor="#a9b8c4"
            style={[styles.input, styles.multiline]} value={prompt} onChangeText={setPrompt}
            multiline maxLength={1000} editable={!pending} />
          {authoredActivity && current.kind === CHARADES && (
            <TextInput accessibilityLabel="Geheim uitbeeldwoord" placeholder="Geheim uitbeeldwoord" placeholderTextColor="#a9b8c4"
              style={styles.input} value={secretWord} onChangeText={setSecretWord} maxLength={100} editable={!pending} />
          )}
          <Action label={authoredActivity ? 'Sla feestopdracht op' : 'Sla tekstopdracht op'}
            disabled={pending || !title.trim() || !prompt.trim() || (current.kind === CHARADES && !secretWord.trim())}
            onPress={() => onSave(authoredActivity
              ? { ...current, title, prompt, ...(current.kind === CHARADES ? { word: secretWord } : {}) }
              : { title, prompt })} />
        </>
      ) : (
        <>
          {challenge && <Text style={styles.copy}>{displayTitle(challenge.title)}</Text>}
          <TextInput accessibilityLabel={challenge ? 'Zoek inhoud' : 'Zoek opdracht'}
            placeholder={challenge ? 'Zoek inhoud…' : 'Zoek opdracht…'} placeholderTextColor="#a9b8c4"
            style={styles.input} value={query} onChangeText={setQuery} />
          {(challenge ? options : challenges).filter((option) => matches(option.label || option.title, query))
            .map((option) => {
              const assignment = challenge ? { challengeId, contentId: option.id } : { challengeId: option.id };
              const unavailable = taken.has(getChristmasAssignmentKey(assignment));
              const selected = getChristmasAssignmentKey(assignment) === getChristmasAssignmentKey(current);
              return (
                <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ disabled: unavailable || pending, selected }}
                  disabled={unavailable || pending} style={[styles.option, selected && styles.selected, unavailable && styles.disabled]}
                  onPress={() => {
                    if (!challenge && option.type && option.type !== 'ordinary') {
                      setChallengeId(option.id);
                      setQuery('');
                    } else {
                      onSave(assignment);
                    }
                  }}>
                  <Text style={styles.copy}>{displayTitle(option.label || option.title)}{unavailable ? ' · Al gekozen' : ''}</Text>
                  {option.prompt && <Text style={styles.muted}>{displayTitle(option.prompt)}</Text>}
                </Pressable>
              );
            })}
        </>
      )}
    </View>
  );
}

export default function ChristmasPlanTab({ onPreview }) {
  const [plan, setPlan] = useState(null);
  const [query, setQuery] = useState('');
  const [stopId, setStopId] = useState('');
  const [teamId, setTeamId] = useState('');
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [confirmPreset, setConfirmPreset] = useState(false);
  const saving = useRef(false);

  useEffect(() => {
    let active = true;
    loadChristmasPlan().then((saved) => {
      if (active) setPlan(saved);
    }).catch((error) => {
      if (active) setFeedback({ error: true, text: `Kerstplan laden mislukt. ${error.message}` });
    });
    return () => { active = false; };
  }, []);

  const persist = async (nextPlan, message) => {
    if (saving.current) return false;
    saving.current = true;
    setPending(true);
    setFeedback(null);
    try {
      setPlan(await saveChristmasPlan(nextPlan));
      setTeamId('');
      setFeedback({ text: message });
      return true;
    } catch (error) {
      setFeedback({ error: true, text: error.message });
      return false;
    } finally {
      saving.current = false;
      setPending(false);
    }
  };

  const save = (assignment) => persist({
    ...plan,
    stops: { ...plan.stops, [stopId]: { ...plan.stops[stopId], [teamId]: assignment } },
  }, `${teamLabel(teamId)} · Opdracht opgeslagen`);

  const usePreset = async () => {
    if (await persist(createChristmasPlan(), 'Standaardindeling opgeslagen')) {
      setStopId('');
      setConfirmPreset(false);
    }
  };

  const download = () => {
    const file = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tipsytraveller-kerstplan.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const status = feedback && (
    <Text accessibilityLiveRegion="polite" style={feedback.error ? styles.error : styles.accent}>{feedback.text}</Text>
  );
  const visibleStops = CHRISTMAS_PLAYABLE_STOPS.filter((stop) => matches(stop.name, query));
  return (
    <View style={styles.panel}>
      <Text style={styles.heading}>Kerstplanner</Text>
      <Text style={styles.copy}>Kies per land wat elk team speelt als het daar landt. Wijzigingen worden lokaal opgeslagen.</Text>
      {!plan ? status || <Text style={styles.copy}>Kerstplan laden…</Text> : (
        <>
          <View style={styles.actions}>
            <Action label="Test op kerstbord" onPress={onPreview} disabled={pending} />
            {Platform.OS === 'web' && <Action label="Download kerstplan" onPress={download} disabled={pending} />}
            <Action label="Gebruik standaardindeling" onPress={() => setConfirmPreset(true)} disabled={pending || confirmPreset} />
          </View>
          {confirmPreset && (
            <View style={styles.editor}>
              <Text style={styles.copy}>Dit vervangt alle lokaal opgeslagen opdrachten door de standaardindeling.</Text>
              <View style={styles.actions}>
                <Action label="Vervang lokaal plan" onPress={usePreset} disabled={pending} />
                <Action label="Annuleren" onPress={() => setConfirmPreset(false)} disabled={pending} />
              </View>
            </View>
          )}
          {!stopId && status}
          <TextInput accessibilityLabel="Zoek land" placeholder="Zoek land…" placeholderTextColor="#a9b8c4"
            style={styles.input} value={query} onChangeText={setQuery} editable={!pending} />
          {!visibleStops.length && <Text style={styles.muted}>Geen landen gevonden.</Text>}
          {visibleStops.map((stop) => {
            const expanded = stop.id === stopId;
            const assignments = plan.stops[stop.id];
            return (
              <View key={stop.id} style={styles.stop}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded }} disabled={pending}
                  style={styles.stopButton} onPress={() => {
                    setStopId(expanded ? '' : stop.id);
                    setTeamId('');
                    setFeedback(null);
                  }}>
                  <Text style={styles.heading}>{stop.name}</Text>
                  <Text style={styles.accent}>{expanded ? '−' : '+'}</Text>
                </Pressable>
                {expanded && (
                  <View style={styles.teamList}>
                    {CHRISTMAS_TEAM_IDS.map((id) => {
                      const assignment = assignments[id];
                      const challenge = getChristmasChallenges(stop).find((item) => item.id === assignment.challengeId);
                      const content = assignment.contentId && getChristmasContentOptions(stop, assignment.challengeId)
                        .find((option) => option.id === assignment.contentId);
                      return (
                        <View key={id} style={styles.team}>
                          <Pressable accessibilityRole="button" accessibilityState={{ expanded: id === teamId }}
                            disabled={pending} style={[styles.option, id === teamId && styles.selected]}
                            onPress={() => { setTeamId(id === teamId ? '' : id); setFeedback(null); }}>
                            <Text style={styles.accent}>{teamLabel(id)}</Text>
                            <Text style={styles.copy}>
                              {assignment.type === QUIZ_CHALLENGE_TYPE
                                ? `Quizvraag · ${assignment.prompt}`
                                : displayTitle(challenge?.title || assignment.title)}
                            </Text>
                            {(content || assignment.word) && <Text style={styles.muted}>{content?.label || assignment.word}</Text>}
                          </Pressable>
                          {id === teamId && (
                            <AssignmentEditor stop={stop} teamId={id} assignments={assignments} pending={pending} onSave={save} />
                          )}
                        </View>
                      );
                    })}
                    {status}
                  </View>
                )}
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12 },
  heading: { color: '#fff1cd', fontSize: 16, fontWeight: '700' },
  copy: { color: '#f4f6fa', fontSize: 14, lineHeight: 20 },
  muted: { color: '#a9b8c4', fontSize: 13, lineHeight: 18 },
  accent: { color: '#f5cb6b', fontSize: 14, fontWeight: '600' },
  error: { color: '#ffacac', fontSize: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { backgroundColor: '#26394a', paddingHorizontal: 12, paddingVertical: 11, borderRadius: 8 },
  disabled: { opacity: 0.55 },
  input: { padding: 11, color: '#f4f6fa', backgroundColor: '#101b25', borderRadius: 8, borderWidth: 1, borderColor: '#446071' },
  quizOption: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  quizInput: { flex: 1, minWidth: 0 },
  correctChoice: { borderWidth: 1, borderColor: '#446071' },
  multiline: { minHeight: 92, textAlignVertical: 'top' },
  stop: { backgroundColor: '#182631', borderRadius: 9 },
  stopButton: { padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  teamList: { gap: 8, padding: 10, paddingTop: 0 },
  team: { gap: 6 },
  option: { gap: 3, backgroundColor: '#20323f', borderColor: '#314b5d', borderWidth: 1, borderRadius: 8, padding: 10 },
  selected: { borderColor: '#f5cb6b' },
  editor: { gap: 8, padding: 10, borderRadius: 8, backgroundColor: '#101b25' },
});
