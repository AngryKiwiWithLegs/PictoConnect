import { useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import {
  applySignal,
  buildChoices,
  cardFor,
  currentFrame,
  judgeByRules,
  learnerResponse,
  newId,
  newWords,
  nextCandidate,
  signalsFor,
  withAsset,
  type Box,
  type Card,
  type Lexicon,
} from '@pictoconnect/core';
import { assetById, index } from '../content';
import { buzz } from '../feedback';
import { aiAvailable, refineFrame } from '../net/judge';
import { generateScene, sceneGenAvailable } from '../net/scenegen';
import { snapAndLabel } from '../net/snap';
import { sttAvailable, transcribe } from '../net/transcribe';
import { useSession, type OnEnvelope } from '../net/useSession';
import { recordMiss, recordSessionSummary, recordSttLatency } from '../storage';
import { color as c, radius } from '../theme';
import { Icon } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';
import { SayBoard } from './SayBoard';
import { SessionView } from './SessionView';
import { SnapCamera } from './SnapCamera';

interface Props {
  /** The app has a server and the user agreed to use it. Otherwise nothing leaves this phone. */
  online: boolean;
  /** This phone's own word list — both sides of the lesson share it now. */
  lexicon: Lexicon;
  onLexicon: (lexicon: Lexicon) => void;
  onCard: (card: Card) => void;
  onCardGone: (cardId: string) => void;
  onExit: () => void;
}

// Groq's Whisper endpoint takes a finished file, not a live stream, so
// "no need to pause the mic" is faked by auto-segmenting on pauses in
// speech: each time the tutor stops talking for SILENCE_HOLD_MS, the
// current clip is cut, a new one starts immediately (so nothing is missed
// while the old one uploads), and the transcribed text becomes its own
// utterance — same as pressing send. MAX_SEGMENT_MS is a safety net for a
// tutor who never pauses, or a mic that never reads as silent.
// SILENCE_HOLD_MS=1500 (not the original 650) because normal speech dips in
// volume between words/breaths well below SILENCE_DB for a few hundred ms at
// a time — at 650ms those dips were themselves read as "done talking" and
// shredded a single sentence into several short, mostly-unusable clips.
const SILENCE_DB = -35;
const SILENCE_HOLD_MS = 1500;
const MIN_SEGMENT_MS = 400;
const MAX_SEGMENT_MS = 8000;
const RECORDING_OPTIONS = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true };

export function Session({ online, lexicon, onLexicon, onCard, onCardGone, onExit }: Props) {
  const sessionId = useRef(newId('s')).current;
  const lexRef = useRef(lexicon);
  lexRef.current = lexicon;
  const [sayOpen, setSayOpen] = useState(false);
  // Success metrics (the plan): tallied locally, saved once on exit; no sentence text.
  const utteranceCount = useRef(0);
  const lostCount = useRef(0);
  const swapCount = useRef(0);

  // One phone now holds both sides of the lesson, so what used to arrive from
  // the learner's phone is just applied here: every real reaction to a
  // highlighted word updates this phone's own word list, and every pictured
  // sentence becomes a practice card.
  const onEnvelope: OnEnvelope = (before, env, after) => {
    const signals = signalsFor(before, env);
    if (signals.length) {
      lexRef.current = signals.reduce((lex, s) => applySignal(lex, s), lexRef.current);
      onLexicon(lexRef.current);
    }
    const e = env.event;
    if (e.type === 'utterance') utteranceCount.current += 1;
    if (e.type === 'swap') swapCount.current += 1;
    if (e.type === 'response' && e.value === 'lost') lostCount.current += 1;
    if (e.type === 'frame' || e.type === 'swap') {
      const card = cardFor(after, e.frame.utteranceId, sessionId, Date.now());
      // If the AI takes a picture back (it would teach a wrong meaning), its card goes too.
      if (card) onCard(card);
      else onCardGone(`${sessionId}:${e.frame.utteranceId}`);
      buzz('tap');
    }
  };

  // Still a relay session even though nobody else joins it: the AI helpers
  // (speech-to-text, the judge, photo labelling, scene drawing) are served
  // only to a live room, so this is what authorises them. No code, no QR,
  // no waiting. Without a server, or if the user said no to the internet
  // helpers, the session never connects. With no network it simply falls back to the local
  // rules layer, which is the whole bridge minus the AI polish.
  const conn = useSession({ mode: online ? 'create' : 'local' }, 'tutor', onEnvelope);
  const { session } = conn;
  const [ai, setAi] = useState(false);
  const [stt, setStt] = useState(false);
  const [thinking, setThinking] = useState(0);
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(0);
  const [snapOpen, setSnapOpen] = useState(false);
  const [labeling, setLabeling] = useState(false);
  const [sceneGenOn, setSceneGenOn] = useState(false);
  const [generatingScene, setGeneratingScene] = useState(false);
  const recorder = useAudioRecorder(RECORDING_OPTIONS);
  const recState = useAudioRecorderState(recorder, 200);
  const roomRef = useRef<string | null>(null);
  roomRef.current = conn.room;
  const silentForRef = useRef(0);
  const lastTickRef = useRef<number | null>(null);
  const rotatingRef = useRef(false);
  // Wall-clock time of the current segment's start, not expo-audio's own
  // durationMillis — that field briefly reports the *previous* segment's
  // value right after a restart, which was firing MAX_SEGMENT_MS immediately
  // and flooding the server with near-empty clips.
  const segmentStartRef = useRef(0);
  // Whether real speech (not just the segment's own leading quiet moment,
  // e.g. the tutor pausing a beat before talking after pressing the mic) has
  // been seen yet this segment. Silence only ends a segment *after* speech —
  // otherwise a normal hesitation right after pressing the mic looked
  // identical to "done talking" and rotated the segment away before the
  // tutor had said anything.
  const hasSpokenRef = useRef(false);

  useEffect(() => {
    void aiAvailable().then(setAi);
    void sttAvailable().then(setStt);
    void sceneGenAvailable().then(setSceneGenOn);
  }, []);

  const fresh = text.trim() ? newWords(text, index, lexicon) : [];
  const frame = currentFrame(session);
  const response = frame ? learnerResponse(session, frame.utteranceId) : null;
  const known = Object.values(lexicon).filter((it) => it.state !== 'unseen').length;

  const leaveSession = () => {
    if (utteranceCount.current > 0) {
      void recordSessionSummary({
        at: Date.now(),
        utterances: utteranceCount.current,
        lostCount: lostCount.current,
        swaps: swapCount.current,
      });
    }
    onExit();
  };

  const goBack = useRef(leaveSession);
  goBack.current = () => {
    if (snapOpen) setSnapOpen(false);
    else if (sayOpen) setSayOpen(false);
    else leaveSession();
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const submitSentence = (sentence: string) => {
    const trimmed = sentence.trim();
    if (!trimmed || session.paused) return;
    const utteranceId = newId('u');
    const recent = session.utterances.slice(-3).map((u) => u.text);
    conn.send({ type: 'utterance', id: newId(), utteranceId, text: trimmed });
    // Fast layer: a picture right away, computed on this phone.
    const rules = judgeByRules({ utteranceId, sentence: trimmed, lexicon, index });
    conn.send({ type: 'frame', id: newId(), frame: rules });
    // Swap and missing-picture log (M1): every no_match, so no-picture sentences become a
    // concrete to-do list for whoever adds pictures next.
    if (rules.fallback === 'no_match') void recordMiss({ sentence: trimmed, kind: 'no_match', assetId: null });
    // Slow layer: the AI may refine it a moment later.
    if (ai && conn.room) {
      setThinking((n) => n + 1);
      void refineFrame(conn.room, rules, recent, lexicon)
        .then((better) => {
          if (better) conn.send({ type: 'frame', id: newId(), frame: better });
        })
        .finally(() => setThinking((n) => n - 1));
    }
  };

  const submit = () => {
    submitSentence(text);
    setText('');
  };

  // Cuts the current clip, immediately starts the next one so speech right
  // after the pause isn't lost, then sends the finished clip off to be
  // transcribed in the background.
  const rotateSegment = async () => {
    if (rotatingRef.current) return;
    rotatingRef.current = true;
    try {
      // Main classroom flow "the delay from the tutor finishing to the picture appearing must be measured": the tutor finished
      // talking right now — everything from here to the picture appearing
      // counts.
      const stoppedAt = Date.now();
      await recorder.stop();
      const uri = recorder.uri;
      // stop() resolving doesn't seem to guarantee the .m4a container is
      // fully flushed yet — without this gap, Groq kept rejecting freshly
      // rotated clips as "not a valid media file". A manual stop (not a
      // rotation) doesn't hit this path and was always fine, which pointed
      // at "restarting too soon after stopping", not the recording itself.
      await new Promise((r) => setTimeout(r, 200));
      await recorder.prepareToRecordAsync();
      recorder.record();
      segmentStartRef.current = Date.now();
      hasSpokenRef.current = false;
      const room = roomRef.current;
      if (uri && room) {
        setBusy((n) => n + 1);
        try {
          const heard = await transcribe(room, uri);
          if (heard) {
            submitSentence(heard);
            void recordSttLatency(Date.now() - stoppedAt);
          }
        } finally {
          setBusy((n) => n - 1);
        }
      }
    } catch (err) {
      console.warn('mic segment failed', err);
      setListening(false);
    } finally {
      rotatingRef.current = false;
    }
  };

  // Ticks on every metering update (useAudioRecorderState polls every
  // 200ms) to notice pauses and force-rotate if nobody pauses at all.
  useEffect(() => {
    if (!listening) {
      silentForRef.current = 0;
      lastTickRef.current = null;
      segmentStartRef.current = 0;
      hasSpokenRef.current = false;
      return;
    }
    const now = Date.now();
    const dt = lastTickRef.current ? now - lastTickRef.current : 0;
    lastTickRef.current = now;
    // Between stop() and the next record() the recorder briefly reports
    // isRecording=false / metering=-160 — that gap was being misread as the
    // tutor going quiet, pre-loading the silence timer so almost every new
    // segment rotated again within one or two ticks. Only count silence
    // while actually recording.
    if (!recState.isRecording) return;
    const quiet = (recState.metering ?? -160) < SILENCE_DB;
    if (!quiet) hasSpokenRef.current = true;
    silentForRef.current = quiet ? silentForRef.current + dt : 0;
    const elapsed = segmentStartRef.current ? now - segmentStartRef.current : 0;
    const longEnough = elapsed >= MIN_SEGMENT_MS;
    const pausedAfterSpeech = hasSpokenRef.current && silentForRef.current >= SILENCE_HOLD_MS;
    if (longEnough && (pausedAfterSpeech || elapsed >= MAX_SEGMENT_MS)) {
      console.log(`[mic] AUTO-rotate: elapsed=${elapsed} silentFor=${silentForRef.current} hasSpoken=${hasSpokenRef.current} viaMax=${elapsed >= MAX_SEGMENT_MS}`);
      silentForRef.current = 0;
      hasSpokenRef.current = false;
      void rotateSegment();
    }
    // durationMillis is kept as a dep (even though elapsed is tracked ourselves
    // above) just so a tick isn't skipped if metering reads bit-identical twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recState.metering, recState.durationMillis, listening]);

  const toggleListening = async () => {
    try {
      if (listening) {
        const elapsed = segmentStartRef.current ? Date.now() - segmentStartRef.current : -1;
        console.log(`[mic] MANUAL-stop: elapsed=${elapsed}`);
        setListening(false);
        const stoppedAt = Date.now();
        await recorder.stop();
        const uri = recorder.uri;
        const room = roomRef.current;
        if (uri && room) {
          setBusy((n) => n + 1);
          const heard = await transcribe(room, uri);
          setBusy((n) => n - 1);
          if (heard) {
            submitSentence(heard);
            void recordSttLatency(Date.now() - stoppedAt);
          }
        }
        return;
      }
      console.log('[mic] MANUAL-start');
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) return;
      await recorder.prepareToRecordAsync();
      recorder.record();
      segmentStartRef.current = Date.now();
      hasSpokenRef.current = false;
      setListening(true);
    } catch (err) {
      console.warn('mic failed', err);
      setListening(false);
    }
  };

  const swap = () => {
    if (!frame) return;
    const next = nextCandidate(frame);
    if (!next) return;
    conn.send({ type: 'swap', id: newId(), frame: withAsset(frame, next, index, lexicon) });
    // The rule-based pick wasn't right, or the tutor just prefers another
    // candidate — either way it's a data point for improving the fast layer.
    void recordMiss({ sentence: frame.sentence, kind: 'swap', assetId: next });
  };

  // Confirm by pointing (the plan: "confirm important information by pointing"): for something worth double-
  // checking, ask the learner to point at the right picture among 3 instead
  // of trusting a ✓ that might just be politeness or anxiety.
  const askConfirm = () => {
    if (!frame?.assetId) return;
    const target = session.snapAssets[frame.assetId] ?? assetById(frame.assetId);
    if (!target) return;
    const allAssets = [...index.byId.values(), ...Object.values(session.snapAssets)];
    const choices = buildChoices(target, 3, allAssets);
    if (choices.length < 2) return; // not enough pictures in the library to make this meaningful
    conn.send({ type: 'confirm_ask', id: newId(), utteranceId: frame.utteranceId, choices: choices.map((a) => a.id) });
  };
  const canConfirm = !!frame?.assetId && !session.paused;

  // Manual circling (the plan's "differences between the two sides": the tutor side can also do "manual circling"): for when neither
  // the AI nor "Swap picture" lands on the right object in the picture — the tutor
  // drags a new circle directly onto it.
  const [circleMode, setCircleMode] = useState(false);
  const manualCircle = (box: Box) => {
    setCircleMode(false);
    if (!frame) return;
    const label = frame.highlight[0] ?? frame.circle?.label ?? frame.sentence;
    conn.send({ type: 'swap', id: newId(), frame: { ...frame, circle: { label, box } } });
  };

  // Tutor's live photo: the photo is labeled on the spot and never leaves this phone
  // except to the AI judge — it does not go in the content pack, and the
  // other phone only ever sees it through the "snap" event (the plan's "tutor's live photo":
  // used only in this session and on this learner's phone, never added to the public picture library).
  const snapPhoto = async (base64Jpeg: string) => {
    setLabeling(true);
    const result = conn.room ? await snapAndLabel(conn.room, base64Jpeg) : null;
    setLabeling(false);
    setSnapOpen(false);
    if (!result || session.paused) return;
    const assetId = newId('snap');
    conn.send({
      type: 'snap',
      id: newId(),
      asset: {
        id: assetId,
        kind: 'image',
        label: result.label,
        words: result.words,
        concept: result.concept,
        scenes: [],
        targets: result.circle ? [{ label: result.label, box: result.circle }] : [],
        source: { origin: 'camera', license: 'n/a — session-only, never added to the content pack' },
        styleVersion: 'snap-v1',
        review: 'pending',
        uri: `data:image/jpeg;base64,${base64Jpeg}`,
      },
    });
    const utteranceId = newId('u');
    conn.send({ type: 'utterance', id: newId(), utteranceId, text: result.label });
    conn.send({
      type: 'frame',
      id: newId(),
      frame: {
        utteranceId,
        sentence: result.label,
        tokens: [{ text: result.label, lemma: result.label, role: 'highlight' }],
        assetId,
        candidates: [assetId],
        circle: result.circle ? { label: result.label, box: result.circle } : null,
        highlight: [result.label],
        isQuestion: false,
        confidence: 0.6,
        fallback: 'none',
        source: 'tutor',
      },
    });
  };

  // AI whole-sentence scene picture (user feedback "I want the picture to show the entire
  // sentence"): replaces the CURRENT frame's picture with a custom scene for
  // the whole sentence — not a new utterance, the same one just gets a
  // richer picture. Session-local like the tutor's live photo: never enters the content
  // pack, and "Swap picture" can still cycle back to the original icon since it
  // stays first in candidates.
  const genScenePicture = async () => {
    if (!frame || !conn.room || generatingScene) return;
    setGeneratingScene(true);
    const url = await generateScene(conn.room, frame.sentence);
    setGeneratingScene(false);
    if (!url || session.paused) return;
    const assetId = newId('scene');
    conn.send({
      type: 'snap',
      id: newId(),
      asset: {
        id: assetId,
        kind: 'image',
        label: frame.sentence,
        words: frame.highlight,
        concept: 'other',
        scenes: [],
        targets: [],
        source: { origin: 'AI-generated (Agnes agnes-image-2.5-flash)', license: 'n/a — session-only, never added to the content pack' },
        styleVersion: 'ai-scene-v1',
        review: 'pending',
        uri: url,
      },
    });
    conn.send({
      type: 'swap',
      id: newId(),
      frame: {
        ...frame,
        assetId,
        circle: null,
        candidates: frame.candidates.includes(assetId) ? frame.candidates : [assetId, ...frame.candidates],
        fallback: 'none',
        source: 'tutor',
      },
    });
  };

  if (snapOpen) {
    return <SnapCamera onPhoto={(b64) => void snapPhoto(b64)} onCancel={() => setSnapOpen(false)} busy={labeling} />;
  }

  // "I want to say": the learner's own way to say something back, now a panel on
  // the same phone rather than a thing that travels between two.
  if (sayOpen) {
    return <SayBoard onBack={() => setSayOpen(false)} onSay={(t) => conn.send({ type: 'say', id: newId(), assetId: null, text: t })} />;
  }

  const canSwap = !!frame && frame.candidates.length > 1;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SessionView
        conn={conn}
        lexicon={lexicon}
        onExit={leaveSession}
        circleMode={circleMode}
        onManualCircle={manualCircle}
        onSay={() => setSayOpen(true)}
        topRight={
          <>
            <View style={styles.known} accessibilityLabel={`learner knows ${known} words`}>
              <Icon name="words" size={18} color={c.muted} />
              <Text style={styles.knownText}>{known}</Text>
            </View>
            {/* A photo is only useful once the AI has named what is in it. */}
            {ai ? <IconButton icon="snap" label="snap a photo" size={40} onPress={() => setSnapOpen(true)} testID="snap-open" /> : null}
            <IconButton
              icon={session.paused ? 'play' : 'pause'}
              label={session.paused ? 'resume' : 'pause'}
              size={40}
              onPress={() => conn.send({ type: 'pause', id: newId(), paused: !session.paused })}
            />
          </>
        }
        tutorBar={
          frame ? (
            <View style={styles.tutorBar}>
              <Text style={styles.heard} numberOfLines={1}>
                “{frame.sentence}”
              </Text>
              {response || busy > 0 || thinking > 0 || frame.source === 'ai' || generatingScene ? (
                <View style={styles.statusRow}>
                  {response ? <ResponseHint value={response} /> : null}
                  {busy > 0 ? <Text style={styles.ai}>Transcribing…</Text> : null}
                  {thinking > 0 ? <Text style={styles.ai}>AI…</Text> : frame.source === 'ai' ? <Text style={styles.ai}>AI ✓</Text> : null}
                  {generatingScene ? <Text style={styles.ai}>Drawing a scene…</Text> : null}
                </View>
              ) : null}
              <View style={styles.tutorRow}>
                <IconButton
                  icon="point"
                  label="ask the learner to point at the right picture"
                  onPress={askConfirm}
                  disabled={!canConfirm}
                  size={44}
                  testID="ask-confirm"
                />
                <IconButton
                  icon="scan"
                  label={circleMode ? 'cancel drawing a circle' : 'manually circle the right object'}
                  onPress={() => setCircleMode((v) => !v)}
                  disabled={!frame}
                  size={44}
                  bg={circleMode ? c.focus : c.surface}
                  fg={circleMode ? '#fff' : c.ink}
                  testID="manual-circle"
                />
                <IconButton
                  icon="swap"
                  label="another picture"
                  onPress={swap}
                  disabled={!canSwap}
                  size={44}
                  bg={response === 'no' ? c.no : c.surface}
                  fg={response === 'no' ? '#fff' : c.ink}
                  testID="swap"
                />
                {sceneGenOn ? (
                  <IconButton
                    icon="guess"
                    label={generatingScene ? 'drawing a scene for this sentence…' : 'draw a picture of the whole sentence (AI, ~10s)'}
                    onPress={() => void genScenePicture()}
                    disabled={!frame || generatingScene}
                    size={44}
                    bg={c.focusSoft}
                    fg={c.focus}
                    testID="generate-scene"
                  />
                ) : null}
              </View>
            </View>
          ) : (
            <Text style={styles.heard}>
              {stt
                ? listening
                  ? 'Listening — pictures appear as you pause between sentences.'
                  : 'Tap the mic and talk, or type a short sentence.'
                : 'Type a short sentence, or use the microphone on your keyboard.'}
            </Text>
          )
        }
        tutorDock={
          <View style={styles.dock}>
            {/* Without speech-to-text this button would record and then show nothing. */}
            {stt ? (
              <IconButton
                icon={listening ? 'stop' : 'mic'}
                label={listening ? 'stop listening' : 'start listening (microphone)'}
                onPress={toggleListening}
                disabled={session.paused}
                size={48}
                bg={listening ? c.no : c.surface}
                fg={listening ? '#fff' : c.ink}
                testID="mic"
              />
            ) : null}
            <TextInput
              value={text}
              onChangeText={setText}
              onSubmitEditing={submit}
              placeholder={session.paused ? 'Paused' : listening ? 'Listening…' : stt ? 'Type, or tap the mic' : 'Type a sentence'}
              placeholderTextColor={c.faint}
              editable={!session.paused}
              returnKeyType="send"
              autoCorrect
              style={styles.input}
              testID="sentence-input"
            />
            {fresh.length > 0 ? (
              <View style={[styles.fresh, fresh.length > 1 && { backgroundColor: c.lost }]} accessibilityLabel={`${fresh.length} new words`}>
                <Text style={styles.freshText}>{fresh.length} new</Text>
              </View>
            ) : null}
            <IconButton icon="send" label="show it" onPress={submit} bg={c.ink} fg="#fff" size={48} testID="send" />
          </View>
        }
      />
    </KeyboardAvoidingView>
  );
}

function ResponseHint({ value }: { value: 'yes' | 'no' | 'lost' }) {
  const look = {
    yes: { bg: c.yes, fg: '#fff', icon: 'yes' as const, text: 'Go on' },
    no: { bg: c.no, fg: '#fff', icon: 'no' as const, text: 'Not this: swap or rephrase' },
    lost: { bg: c.lost, fg: c.lostInk, icon: 'lost' as const, text: 'Slower, simpler' },
  }[value];
  return (
    <View style={[styles.hint, { backgroundColor: look.bg }]} testID={`hint-${value}`}>
      <Icon name={look.icon} size={18} color={look.fg} />
      <Text style={[styles.hintText, { color: look.fg }]} numberOfLines={1}>
        {look.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tutorBar: { alignSelf: 'stretch', gap: 8 },
  // Two separate rows on purpose: variable-length status text and the fixed
  // icon buttons used to share one row with no wrap/shrink, which overflowed
  // on narrower phones and pushed buttons off-screen or under one another.
  statusRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  tutorRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 10 },
  heard: { fontSize: 14, color: c.muted, textAlign: 'center' },
  ai: { fontSize: 13, color: c.focus, fontWeight: '700' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, flexShrink: 1, maxWidth: '100%' },
  hintText: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  known: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.surface, borderRadius: radius.pill, paddingHorizontal: 10, height: 40 },
  knownText: { fontSize: 15, fontWeight: '700', color: c.muted, fontVariant: ['tabular-nums'] },
  dock: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surface },
  input: { flex: 1, minWidth: 0, minHeight: 48, fontSize: 18, color: c.ink, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: c.bg },
  fresh: { backgroundColor: c.focus, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4 },
  freshText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});
