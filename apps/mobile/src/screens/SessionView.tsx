import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  bestAsset,
  currentFrame,
  newId,
  withAsset,
  type Box,
  type Lexicon,
  type Response,
  type Role,
  type TokenView,
} from '@pictoconnect/core';
import { assetById, index } from '../content';
import { buzz, playResponse, speak } from '../feedback';
import type { Connection } from '../net/useSession';
import { recognizeSketch } from '../net/sketch';
import { color as c, radius } from '../theme';
import { AssetImage } from '../ui/AssetImage';
import { Icon } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';
import { Picture } from '../ui/Picture';
import { ResponseBar } from '../ui/ResponseBar';
import { Sentence } from '../ui/Sentence';
import { SharedCanvas } from '../ui/SharedCanvas';

interface Props {
  conn: Connection;
  /** For picking a word's own picture on tap; the mastery states don't affect that lookup. */
  lexicon: Lexicon;
  onExit: () => void;
  /** Speaker-side controls, shown under the picture and at the bottom. */
  tutorBar?: ReactNode;
  tutorDock?: ReactNode;
  topRight?: ReactNode;
  circleMode?: boolean;
  onManualCircle?: (box: Box) => void;
  /** Opens "I want to say" — the learner's own way to say something back. */
  onSay?: () => void;
}

/**
 * The lesson screen, in three parts:
 *   top    = what was just said: picture, circle, English
 *   middle = ✓  Didn't get it  ✗
 *   bottom = the shared drawing board
 *
 * One phone, both sides. The two people pass it between them or hold it
 * between them, so every control is on this one screen: the speaker's mic,
 * swap, circle and camera, and the learner's ✓ ✗ Didn't get it, "?", and board.
 * The pen colour still says who drew — tap the pen to switch hands.
 */
export function SessionView({ conn, lexicon, onExit, tutorBar, tutorDock, topRight, circleMode, onManualCircle, onSay }: Props) {
  const { session } = conn;
  const frame = currentFrame(session);
  // A "snap" photo isn't in any content pack — both phones keep it in
  // session.snapAssets instead, checked first so it can shadow a real id.
  const asset = (frame?.assetId ? session.snapAssets[frame.assetId] : undefined) ?? assetById(frame?.assetId);
  // User feedback ("I like apples" should show more than just the apple): a
  // second concept's picture, shown as a small corner badge on top of the
  // main one (see match.ts's judgeByRules for how it's picked).
  const secondaryAssetId = frame?.secondaryAssetId ?? null;
  const secondaryAsset = (secondaryAssetId ? session.snapAssets[secondaryAssetId] : undefined) ?? assetById(secondaryAssetId);
  const [expanded, setExpanded] = useState(false);
  const [sketchCandidates, setSketchCandidates] = useState<string[] | null>(null);
  const [guessing, setGuessing] = useState(false);
  const { width, height } = useWindowDimensions();
  // One phone, so it always speaks.
  const speaker = true;
  // Which colour the next stroke uses — the board's way of saying who drew.
  const [pen, setPen] = useState<Role>('tutor');

  // A tap: the circle lights up, the phone vibrates and reads the word out.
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
  useEffect(() => {
    if (!lastResponse) return;
    playResponse(lastResponse.value);
    buzz(lastResponse.value);
    if (lastResponse.value === 'lost') {
      // Didn't get it: a slow full re-read. The sentence itself stays fully shown —
      // User feedback "the entire sentence should show up...and it should always
      // stay that way" — so this no longer trims it down first.
      const f = session.frames[lastResponse.utteranceId];
      if (speaker && f) speak(f.sentence, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastResponse]);

  // "I want to say": the learner picked something to say. It's read out on the
  // tutor's phone — the opposite direction from everything else here, since
  // this time it's the tutor who doesn't speak the learner's language.
  const lastSay = session.lastSay;
  const [sayBanner, setSayBanner] = useState<string | null>(null);
  useEffect(() => {
    if (!lastSay) return;
    buzz('tap');
    speak(lastSay.text);
    setSayBanner(lastSay.text);
    const t = setTimeout(() => setSayBanner(null), 6000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastSay]);

  // Tapping a word always reads it aloud (the existing tap-the-circle-to-hear behavior);
  // if that word has its own picture, the frame switches to it too, same as
  // "Swap picture" but picked by word instead of by cycling candidates.
  const tapWord = (t: TokenView, slow: boolean) => {
    if (!frame) return;
    const lemma = t.lemma ?? t.text.toLowerCase();
    conn.send({ type: 'tap', id: newId(), utteranceId: frame.utteranceId, lemma, slow });
    const wordAsset = t.lemma ? bestAsset(t.lemma, index) : null;
    if (wordAsset && wordAsset.id !== frame.assetId) {
      conn.send({ type: 'swap', id: newId(), frame: withAsset(frame, wordAsset.id, index, lexicon) });
    }
  };
  const tapPicture = (slow: boolean) => {
    if (!frame) return;
    conn.send({ type: 'tap', id: newId(), utteranceId: frame.utteranceId, lemma: frame.highlight[0] ?? frame.circle?.label ?? null, slow });
  };
  // Tapping the secondary badge brings IT up as the main picture — the same
  // swap tapWord already does, just entered from the badge instead of the word.
  const tapSecondary = () => {
    if (!frame || !secondaryAssetId) return;
    speak(secondaryAsset?.label ?? '');
    conn.send({ type: 'swap', id: newId(), frame: withAsset(frame, secondaryAssetId, index, lexicon) });
  };
  const respond = (value: Response) => {
    conn.send({ type: 'response', id: newId(), utteranceId: frame?.utteranceId ?? 'none', value });
  };

  // AI sketch recognition: Agnes only ever offers candidates — picking one is the same
  // "point at the word, picture switches to it" action tapWord already does,
  // never an automatic conclusion of its own.
  const guessSketch = async () => {
    if (!conn.room || session.strokes.length === 0 || guessing) return;
    setGuessing(true);
    const words = await recognizeSketch(conn.room, session.strokes);
    setGuessing(false);
    setSketchCandidates(words);
    // The whole point of asking is to surface the guess — say the top
    // candidate aloud too, so it's not easy to miss even if the on-screen
    // card goes unnoticed in a busy moment.
    if (words?.length) speak(words[0]!);
  };
  const confirmSketch = (word: string) => {
    setSketchCandidates(null);
    const wordAsset = bestAsset(word, index);
    if (frame && wordAsset && wordAsset.id !== frame.assetId) {
      conn.send({ type: 'swap', id: newId(), frame: withAsset(frame, wordAsset.id, index, lexicon) });
    }
    if (speaker) speak(word);
  };

  // Confirm by pointing (the plan: "confirm important information by pointing", mitigating "always answering yes when nervous or polite"):
  // the tutor can ask the learner to point at the right picture among 3,
  // instead of trusting a ✓ that might just be politeness. Correctness is
  // read straight from session.lastConfirmResult (judged in reduceSession
  // against the frame's real asset), never from what either phone claims.
  const confirmAsk = session.lastConfirmAsk;
  const confirmResult = session.lastConfirmResult;
  const confirmMatches = !!(confirmAsk && confirmResult && confirmResult.utteranceId === confirmAsk.utteranceId && confirmResult.seq > confirmAsk.seq);
  const [justAnswered, setJustAnswered] = useState(false);
  useEffect(() => {
    if (!confirmMatches) {
      setJustAnswered(false);
      return;
    }
    buzz(confirmResult!.correct ? 'yes' : 'no');
    playResponse(confirmResult!.correct ? 'yes' : 'no');
    setJustAnswered(true);
    const t = setTimeout(() => setJustAnswered(false), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmResult?.seq]);
  const confirmActive = !!(confirmAsk && frame && confirmAsk.utteranceId === frame.utteranceId && (!confirmMatches || justAnswered));
  const confirmChoices = confirmActive
    ? confirmAsk!.choices.map((id) => session.snapAssets[id] ?? assetById(id)).filter((a): a is NonNullable<typeof a> => !!a)
    : [];
  const pickConfirm = (assetId: string) => {
    if (!frame || confirmMatches) return;
    conn.send({ type: 'confirm_pick', id: newId(), utteranceId: frame.utteranceId, assetId });
  };

  // The picture fills whatever is left AFTER the sentence and the tutor's
  // button row have taken the height they actually need — measured, not
  // guessed from screen height. Guessing was overflowing the flex box on
  // real phones, which pushed the tutor's buttons underneath the ✓ ✗ bar
  // (later siblings paint on top in React Native), so they looked missing.
  const [slot, setSlot] = useState({ w: 0, h: 0 });
  const onSlotLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setSlot((prev) => (Math.abs(prev.w - w) < 1 && Math.abs(prev.h - h) < 1 ? prev : { w, h }));
  };
  const pictureSize = Math.max(64, Math.min(slot.w || width - 32, slot.h || height * 0.3));
  // Nothing to pair with any more, so the only status worth a dot is whether
  // the AI helpers can be reached. Offline is a normal working state here:
  // the pictures, the board and the buttons are all local.
  const online = conn.status === 'open';

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <View style={styles.topLeft}>
          <IconButton icon="home" label="end the lesson" onPress={onExit} size={40} testID="exit" />
          {onSay ? (
            <IconButton icon="say" label="I want to say something" onPress={onSay} size={40} bg={c.focusSoft} fg={c.focus} testID="say-board" />
          ) : null}
        </View>
        <View style={styles.presence} testID="presence">
          {/* A build with no relay is never "offline": there is nothing to reach. */}
          {conn.status === 'local' ? null : (
            <>
              <View style={[styles.dot, { backgroundColor: online ? c.online : c.offline }]} />
              <Icon name={online ? 'guess' : 'offline'} size={20} color={online ? c.focus : c.muted} />
            </>
          )}
          <Pressable
            onPress={() => setPen((p) => (p === 'tutor' ? 'learner' : 'tutor'))}
            accessibilityRole="button"
            accessibilityLabel="switch who is drawing"
            testID="pen-swap"
            style={({ pressed }) => [styles.pen, { backgroundColor: pen === 'tutor' ? c.tutorInk : c.learnerInk }, pressed && { opacity: 0.7 }]}
          />
        </View>
        <View style={styles.topRight}>{topRight}</View>
      </View>

      {sayBanner ? (
        <View style={styles.sayBanner} testID="say-banner">
          <Icon name="say" size={18} color={c.focus} />
          <Text style={styles.sayBannerText}>{sayBanner}</Text>
        </View>
      ) : null}

      {confirmActive ? (
        <View style={[styles.input, { flex: expanded ? 4 : 6 }]}>
          <Text style={styles.confirmLabel}>Point at the right picture</Text>
          <View style={styles.confirmRow} testID="confirm-row">
            {confirmChoices.map((choice) => {
              const isTarget = choice.id === frame?.assetId;
              const isPicked = confirmMatches && confirmResult?.pickedAssetId === choice.id;
              const showRight = confirmMatches && isTarget;
              const showWrong = confirmMatches && isPicked && !isTarget;
              return (
                <Pressable
                  key={choice.id}
                  onPress={() => pickConfirm(choice.id)}
                  disabled={confirmMatches}
                  accessibilityRole="button"
                  accessibilityLabel={choice.label}
                  testID={`confirm-choice-${choice.id}`}
                  style={({ pressed }) => [
                    styles.confirmTile,
                    showRight && styles.confirmTileRight,
                    showWrong && styles.confirmTileWrong,
                    pressed && !confirmMatches && { opacity: 0.8 },
                  ]}
                >
                  <AssetImage asset={choice} size="72%" />
                  {showRight ? (
                    <View style={styles.confirmBadge}>
                      <Icon name="yes" size={18} color="#fff" />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : (
        <View style={[styles.input, { flex: expanded ? 4 : 6 }]}>
          <View style={styles.pictureSlot} onLayout={onSlotLayout}>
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
              secondaryAsset={secondaryAsset}
              onSecondaryPress={tapSecondary}
              circleMode={circleMode}
              onManualCircle={onManualCircle}
              corner={
                frame ? (
                  <IconButton
                    icon="ask"
                    label="ask about this picture"
                    // Scales with the picture so it never runs into the "?" badge
                    // in the opposite corner when the picture is small.
                    size={Math.round(Math.max(28, Math.min(40, pictureSize * 0.22)))}
                    bg={c.focusSoft}
                    fg={c.focus}
                    onPress={() => conn.send({ type: 'ask', id: newId(), utteranceId: frame.utteranceId })}
                    testID="ask"
                  />
                ) : null
              }
            />
          </View>
          {frame ? <Sentence frame={frame} onWord={tapWord} /> : null}
        </View>
      )}

      {/* Outside the flex box on purpose: a natural-height sibling keeps its
          own space, so these buttons can never end up under the ✓ ✗ bar. */}
      {!confirmActive && tutorBar ? <View style={styles.tutorBarSlot}>{tutorBar}</View> : null}

      {!confirmActive ? (
        <ResponseBar
          isQuestion={!!frame?.isQuestion}
          last={lastResponse ? { value: lastResponse.value, from: lastResponse.from } : null}
          onPress={respond}
        />
      ) : null}

      {sketchCandidates && sketchCandidates.length > 0 ? (
        <View style={styles.guessCard} testID="sketch-candidates">
          <Text style={styles.guessTitle}>Is this what you drew?</Text>
          <View style={styles.guessChips}>
            {sketchCandidates.map((word) => (
              <Pressable
                key={word}
                onPress={() => confirmSketch(word)}
                style={({ pressed }) => [styles.guessChip, pressed && { opacity: 0.75 }]}
                testID={`sketch-candidate-${word}`}
              >
                <Text style={styles.guessChipText}>{word}</Text>
                <Icon name="yes" size={20} color="#fff" />
              </Pressable>
            ))}
          </View>
          <Pressable onPress={() => setSketchCandidates(null)} style={({ pressed }) => [styles.guessDismiss, pressed && { opacity: 0.7 }]} testID="sketch-dismiss">
            <Icon name="no" size={16} color={c.muted} />
            <Text style={styles.guessDismissText}>None of these</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={{ flex: expanded ? 6 : 3, minHeight: 120 }}>
        <SharedCanvas
          strokes={session.strokes}
          me={pen}
          onStroke={(points) => conn.send({ type: 'stroke', id: newId(), strokeId: newId('k'), points, by: pen })}
          onUndo={() => conn.send({ type: 'undo', id: newId() })}
          onClear={() => conn.send({ type: 'clear', id: newId() })}
          expanded={expanded}
          onToggle={() => setExpanded((e) => !e)}
          onGuess={conn.room ? () => void guessSketch() : undefined}
          guessing={guessing}
        />
      </View>
      {tutorDock}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 6, gap: 6 },
  // flexShrink so a narrow phone compresses this pill (and topRight) instead
  // of overflowing past the home button or off the right edge of the screen.
  presence: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.surface, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, flexShrink: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  // The drawing hand: colour says who is holding the pen right now.
  pen: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#fff' },
  room: { fontSize: 15, fontWeight: '700', color: c.muted, letterSpacing: 2, fontVariant: ['tabular-nums'] },
  topLeft: { flexDirection: 'row', gap: 6, flexShrink: 0 },
  topRight: { flexDirection: 'row', gap: 6, flexShrink: 0, justifyContent: 'flex-end' },
  sayBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: c.focusSoft,
  },
  sayBannerText: { flex: 1, color: c.ink, fontWeight: '700', fontSize: 15 },
  input: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16, minHeight: 0 },
  // flex:1 + minHeight:0 lets the picture give up space to the sentence and
  // the tutor row instead of overflowing on top of them.
  pictureSlot: { flex: 1, minHeight: 0, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  tutorBarSlot: { paddingHorizontal: 16, paddingBottom: 2 },
  guessCard: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: c.focusSoft,
    gap: 12,
    alignItems: 'center',
  },
  guessTitle: { fontSize: 17, color: c.ink, fontWeight: '800' },
  guessChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'center' },
  guessChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.focus,
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  guessChipText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  guessDismiss: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8 },
  guessDismissText: { color: c.muted, fontWeight: '600', fontSize: 14 },
  confirmLabel: { fontSize: 15, fontWeight: '700', color: c.ink },
  confirmRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap', justifyContent: 'center' },
  confirmTile: {
    width: 108,
    height: 108,
    borderRadius: radius.md,
    backgroundColor: c.surface,
    borderWidth: 2,
    borderColor: c.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmTileRight: { borderColor: c.yes, backgroundColor: c.focusSoft },
  confirmTileWrong: { borderColor: c.no },
  confirmBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: c.yes,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
