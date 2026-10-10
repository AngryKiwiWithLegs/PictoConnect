import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  currentFrame,
  englishLevel,
  judgeByRules,
  learnerResponse,
  lexiconFromSnapshot,
  newId,
  newWords,
  nextCandidate,
  withAsset,
} from '@briladder/core';
import { index } from '../content';
import { aiAvailable, refineFrame } from '../net/judge';
import { useSession, type Target } from '../net/useSession';
import { color as c, radius } from '../theme';
import { Icon } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';
import { SessionView } from './SessionView';

interface Props {
  target: Extract<Target, { mode: 'create' } | { mode: 'local' }>;
  onExit: () => void;
}

export function TutorSession({ target, onExit }: Props) {
  const conn = useSession(target, 'tutor');
  const { session } = conn;
  const [started, setStarted] = useState(target.mode === 'local');
  const [ai, setAi] = useState(false);
  const [thinking, setThinking] = useState(0);
  const [text, setText] = useState('');

  const learnerHere = conn.peers.includes('learner');
  useEffect(() => {
    if (learnerHere) setStarted(true);
  }, [learnerHere]);
  useEffect(() => {
    if (target.mode !== 'local') void aiAvailable().then(setAi);
  }, [target.mode]);

  // The learner's word states, only for this session; never stored on this phone.
  const lexicon = useMemo(() => lexiconFromSnapshot(session.learnerStates ?? {}), [session.learnerStates]);
  const fresh = useMemo(() => (text.trim() ? newWords(text, index, lexicon) : []), [text, lexicon]);
  const frame = currentFrame(session);
  const response = frame ? learnerResponse(session, frame.utteranceId) : null;
  const known = Object.keys(session.learnerStates ?? {}).length;

  const submit = () => {
    const sentence = text.trim();
    if (!sentence || session.paused) return;
    setText('');
    const utteranceId = newId('u');
    const recent = session.utterances.slice(-3).map((u) => u.text);
    conn.send({ type: 'utterance', id: newId(), utteranceId, text: sentence });
    // Fast layer: a picture right away, computed on this phone.
    const rules = judgeByRules({ utteranceId, sentence, lexicon, index });
    conn.send({ type: 'frame', id: newId(), frame: rules });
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

  const swap = () => {
    if (!frame) return;
    const next = nextCandidate(frame);
    if (!next) return;
    conn.send({ type: 'swap', id: newId(), frame: withAsset(frame, next, index, lexicon) });
  };

  if (!started) {
    return <Lobby room={conn.room} status={conn.status} error={conn.error} onStart={() => setStarted(true)} onExit={onExit} />;
  }

  const canSwap = !!frame && frame.candidates.length > 1;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SessionView
        role="tutor"
        conn={conn}
        level={englishLevel(session.learnerStates ?? {})}
        onExit={onExit}
        topRight={
          <>
            <View style={styles.known} accessibilityLabel={`learner knows ${known} words`}>
              <Icon name="words" size={18} color={c.muted} />
              <Text style={styles.knownText}>{known}</Text>
            </View>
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
              <View style={styles.tutorRow}>
                {response ? <ResponseHint value={response} /> : null}
                {thinking > 0 ? <Text style={styles.ai}>AI…</Text> : frame.source === 'ai' ? <Text style={styles.ai}>AI ✓</Text> : null}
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
              </View>
            </View>
          ) : (
            <Text style={styles.heard}>Say a short sentence. A picture follows.</Text>
          )
        }
        tutorDock={
          <View style={styles.dock}>
            <TextInput
              value={text}
              onChangeText={setText}
              onSubmitEditing={submit}
              placeholder={session.paused ? 'Paused' : 'Type or dictate (keyboard mic)'}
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
      <Text style={[styles.hintText, { color: look.fg }]}>{look.text}</Text>
    </View>
  );
}

function Lobby({
  room, status, error, onStart, onExit,
}: { room: string | null; status: string; error: string | null; onStart: () => void; onExit: () => void }) {
  return (
    <SafeAreaView style={styles.lobby}>
      <View style={styles.lobbyTop}>
        <IconButton icon="back" label="back" onPress={onExit} size={44} />
      </View>
      <View style={styles.lobbyBody}>
        {error ? (
          <>
            <Icon name="offline" size={64} color={c.muted} />
            <Text style={styles.lobbyNote}>Cannot reach the relay. Check that the server is running and both phones are on the same Wi-Fi.</Text>
          </>
        ) : room ? (
          <>
            <View style={styles.qr}>
              <QRCode value={`briladder:${room}`} size={220} />
            </View>
            <Text style={styles.code} testID="room-code">
              {room}
            </Text>
            <Text style={styles.lobbyNote}>The learner scans this, or types the four digits.</Text>
          </>
        ) : (
          <Text style={styles.lobbyNote}>{status === 'reconnecting' ? 'Reconnecting…' : 'Opening a room…'}</Text>
        )}
      </View>
      <Pressable onPress={onStart} style={styles.alone} accessibilityRole="button" testID="start-alone">
        <Text style={styles.aloneText}>Start on this phone</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tutorBar: { alignSelf: 'stretch', gap: 6 },
  tutorRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  heard: { fontSize: 14, color: c.muted, textAlign: 'center' },
  ai: { fontSize: 13, color: c.focus, fontWeight: '700' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, marginRight: 'auto' },
  hintText: { fontSize: 14, fontWeight: '700' },
  known: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.surface, borderRadius: radius.pill, paddingHorizontal: 10, height: 40 },
  knownText: { fontSize: 15, fontWeight: '700', color: c.muted, fontVariant: ['tabular-nums'] },
  dock: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surface },
  input: { flex: 1, minWidth: 0, minHeight: 48, fontSize: 18, color: c.ink, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: c.bg },
  fresh: { backgroundColor: c.focus, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4 },
  freshText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  lobby: { flex: 1, backgroundColor: c.bg },
  lobbyTop: { padding: 16 },
  lobbyBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 24 },
  qr: { padding: 16, backgroundColor: '#fff', borderRadius: radius.lg },
  code: { fontSize: 48, fontWeight: '800', letterSpacing: 12, color: c.ink, fontVariant: ['tabular-nums'] },
  lobbyNote: { fontSize: 16, color: c.muted, textAlign: 'center' },
  alone: { margin: 24, paddingVertical: 16, borderRadius: radius.md, alignItems: 'center', borderWidth: 1, borderColor: c.line, backgroundColor: c.surface },
  aloneText: { fontSize: 16, fontWeight: '600', color: c.ink },
});
