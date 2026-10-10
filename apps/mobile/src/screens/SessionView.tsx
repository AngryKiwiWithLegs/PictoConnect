import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  currentFrame,
  newId,
  type EnglishLevel,
  type Response,
  type Role,
  type TokenView,
} from '@briladder/core';
import { assetById } from '../content';
import { buzz, playResponse, speak } from '../feedback';
import type { Connection } from '../net/useSession';
import { color as c, radius } from '../theme';
import { Icon } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';
import { Picture } from '../ui/Picture';
import { ResponseBar } from '../ui/ResponseBar';
import { Sentence } from '../ui/Sentence';
import { SharedCanvas } from '../ui/SharedCanvas';

interface Props {
  role: Role;
  conn: Connection;
  level: EnglishLevel;
  onExit: () => void;
  /** Tutor-only controls, shown under the picture and at the bottom. */
  tutorBar?: ReactNode;
  tutorDock?: ReactNode;
  topRight?: ReactNode;
}

/**
 * The shared session screen, in three parts:
 *   top    = what the tutor said: picture, circle, English
 *   middle = ✓  Didn't get it  ✗
 *   bottom = the shared drawing board
 * Both phones render the same session state, so they always match.
 */
export function SessionView({ role, conn, level, onExit, tutorBar, tutorDock, topRight }: Props) {
  const { session } = conn;
  const frame = currentFrame(session);
  const asset = assetById(frame?.assetId);
  const [expanded, setExpanded] = useState(false);
  const { width, height } = useWindowDimensions();
  // Sound comes out of the learner's phone (or the only phone), never both at once.
  const speaker = role === 'learner' || conn.status === 'local';

  // A tap from either phone: circle lights up, the phone vibrates, the learner's phone speaks.
  const lastTap = session.lastTap;
  useEffect(() => {
    if (!lastTap) return;
    buzz('tap');
    if (speaker) {
      const f = session.frames[lastTap.utteranceId];
      speak(lastTap.lemma ?? f?.highlight[0] ?? f?.circle?.label ?? f?.sentence ?? '', lastTap.slow);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastTap]);

  // ✓ ✗ Didn't get it from either phone: sound + vibration on both.
  const lastResponse = session.lastResponse;
  const [focusOn, setFocusOn] = useState<string | null>(null);
  useEffect(() => {
    if (!lastResponse) return;
    playResponse(lastResponse.value);
    buzz(lastResponse.value);
    if (lastResponse.value === 'lost' && lastResponse.from === 'learner') {
      // 没懂: fewer words on screen and a slow re-read.
      setFocusOn(lastResponse.utteranceId);
      const f = session.frames[lastResponse.utteranceId];
      if (speaker && f) speak(f.sentence, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastResponse]);

  const tapWord = (t: TokenView, slow: boolean) => {
    if (!frame) return;
    conn.send({ type: 'tap', id: newId(), utteranceId: frame.utteranceId, lemma: t.lemma ?? t.text.toLowerCase(), slow });
  };
  const tapPicture = (slow: boolean) => {
    if (!frame) return;
    conn.send({ type: 'tap', id: newId(), utteranceId: frame.utteranceId, lemma: frame.highlight[0] ?? frame.circle?.label ?? null, slow });
  };
  const respond = (value: Response) => {
    conn.send({ type: 'response', id: newId(), utteranceId: frame?.utteranceId ?? 'none', value });
  };

  const pictureSize = Math.max(140, Math.min(width - 32, height * (expanded ? 0.24 : 0.33)));
  const shownLevel: EnglishLevel = frame && focusOn === frame.utteranceId ? 1 : level;
  const peerHere = conn.peers.includes(role === 'tutor' ? 'learner' : 'tutor');
  const online = conn.status === 'open' || conn.status === 'local';

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <IconButton icon="home" label="leave session" onPress={onExit} size={40} testID="exit" />
        <View style={styles.presence} testID="presence">
          {conn.status === 'local' ? (
            <Icon name="offline" size={22} color={c.muted} />
          ) : (
            <>
              <View style={[styles.dot, { backgroundColor: online ? c.online : c.offline }]} />
              <Icon name={role === 'tutor' ? 'learner' : 'tutor'} size={22} color={peerHere ? c.ink : c.faint} />
            </>
          )}
          {conn.room && role === 'tutor' ? <Text style={styles.room}>{conn.room}</Text> : null}
        </View>
        <View style={styles.topRight}>{topRight}</View>
      </View>

      <View style={[styles.input, { flex: expanded ? 4 : 6 }]}>
        <Picture
          asset={asset}
          circle={frame?.circle ?? null}
          size={pictureSize}
          flash={lastTap}
          asked={!!(frame && session.asks[frame.utteranceId])}
          paused={session.paused}
          waiting={!frame}
          onPress={() => tapPicture(false)}
          onLongPress={() => tapPicture(true)}
          corner={
            role === 'learner' && frame ? (
              <IconButton
                icon="ask"
                label="ask about this picture"
                size={40}
                bg={c.focusSoft}
                fg={c.focus}
                onPress={() => conn.send({ type: 'ask', id: newId(), utteranceId: frame.utteranceId })}
                testID="ask"
              />
            ) : null
          }
        />
        {frame ? <Sentence frame={frame} level={shownLevel} onWord={tapWord} /> : null}
        {tutorBar}
      </View>

      <ResponseBar
        isQuestion={!!frame?.isQuestion}
        last={lastResponse ? { value: lastResponse.value, from: lastResponse.from } : null}
        onPress={respond}
      />

      <View style={{ flex: expanded ? 6 : 3, minHeight: 120 }}>
        <SharedCanvas
          strokes={session.strokes}
          me={role}
          onStroke={(points) => conn.send({ type: 'stroke', id: newId(), strokeId: newId('k'), points })}
          onUndo={() => conn.send({ type: 'undo', id: newId() })}
          onClear={() => conn.send({ type: 'clear', id: newId() })}
          expanded={expanded}
          onToggle={() => setExpanded((e) => !e)}
        />
      </View>
      {tutorDock}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 6 },
  presence: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.surface, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  dot: { width: 10, height: 10, borderRadius: 5 },
  room: { fontSize: 15, fontWeight: '700', color: c.muted, letterSpacing: 2, fontVariant: ['tabular-nums'] },
  topRight: { flexDirection: 'row', gap: 8, minWidth: 40, justifyContent: 'flex-end' },
  input: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16 },
});
