import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  applySignal,
  buildChoices,
  buildQuestioned,
  nextPracticeItem,
  nextQuestionWordRound,
  nextReorderCard,
  optionsFor,
  scrambleWords,
  type Asset,
  type Card,
  type Lexicon,
} from '@pictoconnect/core';
import { index } from '../content';
import { buzz, playResponse, speak } from '../feedback';
import { recordPracticeOpen } from '../storage';
import { color as c, radius } from '../theme';
import { AssetImage } from '../ui/AssetImage';
import { Icon } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';

interface Props {
  lexicon: Lexicon;
  cards: Card[];
  onLexicon: (lexicon: Lexicon) => void;
  onBack: () => void;
  /** Escape hatch to the plain card gallery, since this screen opens by itself. */
  onCards: () => void;
}

type Phase = 'asking' | 'right' | 'wrong';

/**
 * Picks the next step on the ladder: a brand-new or due-for-review word
 * (the plan's "practice steps" #2) comes first; only once nothing needs matching does
 * it offer sentence building (#6) as a step up for words already learned.
 */
export function Practice({ lexicon, cards, onLexicon, onBack, onCards }: Props) {
  // Success metric "opens it at least 3 days a week without a reminder" (Gate 2) — one record per time this
  // screen opens, not per question answered.
  useEffect(() => {
    void recordPracticeOpen(Date.now());
  }, []);

  // Question words as symbols (the plan's "practice steps" #4): a fixed, closed set, so once the
  // learner has enough classroom exposure to have mastered a handful of
  // real words, some practice sessions open with a short recognition round
  // for the 8 symbols instead — never every time (that would feel like a
  // chore for a set this small), and never before there's been enough
  // classroom experience with questions to make the symbols familiar.
  const masteredCount = useMemo(() => Object.values(lexicon).filter((it) => it.state === 'mastered').length, [lexicon]);
  const [qwRoll] = useState(() => Math.random());
  const [qwDone, setQwDone] = useState(false);
  const showQuestionWords = masteredCount >= 5 && qwRoll < 0.3 && !qwDone;

  // Every hook above runs on every render regardless of which branch below
  // is chosen — only the JSX returned differs, never the hook call order.
  const matchItem = useMemo(() => nextPracticeItem(lexicon, index, Date.now()), [lexicon]);
  const reorderItem = useMemo(() => nextReorderCard(cards, lexicon, index), [cards, lexicon]);

  if (showQuestionWords) return <QuestionWordExercise onDone={() => setQwDone(true)} onBack={onBack} />;
  if (matchItem) return <MatchExercise lexicon={lexicon} onLexicon={onLexicon} onBack={onBack} onCards={onCards} />;
  if (reorderItem) return <ReorderExercise item={reorderItem} lexicon={lexicon} onLexicon={onLexicon} onBack={onBack} onCards={onCards} />;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <IconButton icon="back" label="back" onPress={onBack} size={48} />
      </View>
      <View style={styles.empty}>
        <Icon name="cards" size={72} color={c.faint} />
        <Text style={styles.emptyText}>Nothing to practice yet — have a lesson first.</Text>
      </View>
    </SafeAreaView>
  );
}

const QUESTION_WORD_ROUNDS = 3;

/**
 * Question words as symbols (the plan's "practice steps" #4): the 8 fixed question-word symbols,
 * plain multiple-choice, no mastery bookkeeping (see questionWords.ts) —
 * a few short rounds, then control returns to the caller.
 */
function QuestionWordExercise({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<Phase>('asking');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const { target, choices } = useMemo(() => nextQuestionWordRound(3), [round]);

  const answer = (choice: Asset) => {
    if (phase !== 'asking') return;
    setPickedId(choice.id);
    const correct = choice.id === target.id;
    setPhase(correct ? 'right' : 'wrong');
    buzz(correct ? 'yes' : 'no');
    playResponse(correct ? 'yes' : 'no');
    if (correct) speak(target.label);
    const t = setTimeout(
      () => {
        setPhase('asking');
        setPickedId(null);
        if (round + 1 >= QUESTION_WORD_ROUNDS) onDone();
        else setRound((r) => r + 1);
      },
      correct ? 900 : 1800,
    );
    timers.current.push(t);
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <IconButton icon="back" label="back" onPress={onBack} size={48} />
        <View style={styles.reviewBadge}>
          <Icon name="ask" size={16} color={c.focus} />
          <Text style={styles.reviewText}>question words</Text>
        </View>
      </View>

      <Pressable style={styles.prompt} onPress={() => speak(target.label)} accessibilityRole="button" testID="qw-word">
        <Icon name="speaker" size={28} color={c.focus} />
        <Text style={styles.word}>{target.label}</Text>
      </Pressable>

      <View style={styles.grid}>
        {choices.map((choice) => {
          const isTarget = choice.id === target.id;
          const isPicked = choice.id === pickedId;
          const showRight = phase !== 'asking' && isTarget;
          const showWrong = phase === 'wrong' && isPicked && !isTarget;
          return (
            <Pressable
              key={choice.id}
              onPress={() => answer(choice)}
              disabled={phase !== 'asking'}
              accessibilityRole="button"
              accessibilityLabel={choice.label}
              testID={`qw-choice-${choice.id}`}
              style={({ pressed }) => [
                styles.tile,
                { width: 150, height: 150 },
                showRight && styles.tileRight,
                showWrong && styles.tileWrong,
                pressed && phase === 'asking' && { opacity: 0.8 },
              ]}
            >
              <AssetImage asset={choice} size="78%" />
              {showRight ? (
                <View style={styles.badge}>
                  <Icon name="yes" size={22} color="#fff" />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

/** Word-picture matching (the plan's "practice steps" #2): hear/see a word, pick its picture from a few choices. */
function MatchExercise({ lexicon, onLexicon, onBack, onCards }: Omit<Props, 'cards'>) {
  const [round, setRound] = useState(0); // bumps to pull a fresh question
  const [phase, setPhase] = useState<Phase>('asking');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const item = useMemo(() => nextPracticeItem(lexicon, index, Date.now()), [lexicon, round]);
  const prior = item ? (lexicon[item.lemma]?.correct ?? 0) : 0;
  // Nouns with a question mark (the plan's "practice steps" #3): once a word has been matched
  // correctly at least once, some rounds ask it a different way instead of
  // another picture grid — "the same word... appears again and again in different question types" — a
  // deterministic one-in-three so it's not jarringly frequent.
  const useQuestioned = item?.mode === 'learn' && prior >= 1 && round % 3 === 1;
  const questioned = useMemo(
    () => (item && useQuestioned ? buildQuestioned(item.lemma, item.asset, [...index.byId.values()]) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item?.lemma, round, useQuestioned],
  );
  const choices = useMemo(
    () => (item && !useQuestioned ? buildChoices(item.asset, optionsFor(prior), [...index.byId.values()]) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item?.lemma, round, useQuestioned],
  );

  const advance = () => {
    setPhase('asking');
    setPickedId(null);
    setRound((r) => r + 1);
  };

  const answer = (choice: Asset) => {
    if (!item || phase !== 'asking') return;
    setPickedId(choice.id);
    const correct = choice.id === item.asset.id;
    setPhase(correct ? 'right' : 'wrong');
    buzz(correct ? 'yes' : 'no');
    playResponse(correct ? 'yes' : 'no');
    if (correct) speak(item.lemma);
    onLexicon(
      applySignal(lexicon, {
        kind: 'ladder',
        lemma: item.lemma,
        correct,
        options: choices.length,
        context: `match:${item.asset.id}`,
        at: Date.now(),
      }),
    );
    // The lexicon update above can make the parent swap this component out
    // (e.g. for ReorderExercise, once nothing is left to match) before this
    // fires; advance() would then set state on an unmounted component.
    const t = setTimeout(advance, correct ? 900 : 2200);
    timers.current.push(t);
  };

  const answerQuestioned = (saidYes: boolean) => {
    if (!item || !questioned || phase !== 'asking') return;
    const correct = saidYes === questioned.isMatch;
    setPhase(correct ? 'right' : 'wrong');
    buzz(correct ? 'yes' : 'no');
    playResponse(correct ? 'yes' : 'no');
    if (correct) speak(item.lemma);
    onLexicon(
      applySignal(lexicon, {
        kind: 'ladder',
        lemma: item.lemma,
        correct,
        // Two options (yes/no) — lexicon.ts's minOptions guard already keeps
        // a coin-flip question from ever counting toward mastery on its own.
        options: 2,
        context: `questioned:${questioned.shown.id}`,
        at: Date.now(),
      }),
    );
    const t = setTimeout(advance, correct ? 900 : 2200);
    timers.current.push(t);
  };

  const dontKnow = () => {
    if (!item) return;
    buzz('tap');
    onLexicon(applySignal(lexicon, { kind: 'unknown', lemma: item.lemma, at: Date.now() }));
    advance();
  };

  if (!item) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.top}>
          <IconButton icon="back" label="back" onPress={onBack} size={48} />
        </View>
        <View style={styles.empty}>
          <Icon name="cards" size={72} color={c.faint} />
          <Text style={styles.emptyText}>Nothing to practice yet — have a lesson first.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const cols = choices.length > 2 ? 2 : 1;
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <IconButton icon="back" label="back" onPress={onBack} size={48} />
        {item.mode === 'review' ? (
          <View style={styles.reviewBadge}>
            <Icon name="words" size={16} color={c.focus} />
            <Text style={styles.reviewText}>review</Text>
          </View>
        ) : null}
        <IconButton icon="cards" label="my cards" onPress={onCards} size={48} testID="see-cards" />
      </View>

      {questioned ? (
        <>
          <Pressable style={styles.prompt} onPress={() => speak(`${item.lemma}?`, true)} accessibilityRole="button" testID="practice-word">
            <Icon name="speaker" size={28} color={c.focus} />
            <Text style={styles.word}>{item.lemma}?</Text>
          </Pressable>

          <View style={[styles.tile, styles.questionedTile, phase !== 'asking' && (questioned.isMatch ? styles.tileRight : styles.tileWrong)]} testID="questioned-picture">
            {questioned.shown.svg || questioned.shown.uri ? (
              <AssetImage asset={questioned.shown} size="78%" />
            ) : (
              <Icon name="noPicture" size={48} color={c.faint} />
            )}
          </View>

          <View style={styles.questionedRow}>
            <Pressable
              onPress={() => answerQuestioned(true)}
              disabled={phase !== 'asking'}
              style={({ pressed }) => [styles.questionedBtn, { backgroundColor: c.yes }, pressed && phase === 'asking' && { opacity: 0.8 }]}
              accessibilityRole="button"
              testID="questioned-yes"
            >
              <Icon name="yes" size={32} color="#fff" />
            </Pressable>
            <Pressable
              onPress={() => answerQuestioned(false)}
              disabled={phase !== 'asking'}
              style={({ pressed }) => [styles.questionedBtn, { backgroundColor: c.no }, pressed && phase === 'asking' && { opacity: 0.8 }]}
              accessibilityRole="button"
              testID="questioned-no"
            >
              <Icon name="no" size={32} color="#fff" />
            </Pressable>
          </View>
        </>
      ) : (
        <>
          <Pressable style={styles.prompt} onPress={() => speak(item.lemma)} accessibilityRole="button" testID="practice-word">
            <Icon name="speaker" size={28} color={c.focus} />
            <Text style={styles.word}>{item.lemma}</Text>
          </Pressable>

          <View style={[styles.grid, cols === 1 && styles.gridSingle]}>
            {choices.map((choice) => {
              const isTarget = choice.id === item.asset.id;
              const isPicked = choice.id === pickedId;
              const showRight = phase !== 'asking' && isTarget;
              const showWrong = phase === 'wrong' && isPicked && !isTarget;
              return (
                <Pressable
                  key={choice.id}
                  onPress={() => answer(choice)}
                  disabled={phase !== 'asking'}
                  accessibilityRole="button"
                  accessibilityLabel={choice.label}
                  testID={`choice-${choice.id}`}
                  style={({ pressed }) => [
                    styles.tile,
                    { width: cols === 1 ? 220 : 150, height: cols === 1 ? 220 : 150 },
                    showRight && styles.tileRight,
                    showWrong && styles.tileWrong,
                    pressed && phase === 'asking' && { opacity: 0.8 },
                  ]}
                >
                  {choice.svg || choice.uri ? (
                    <AssetImage asset={choice} size="78%" />
                  ) : (
                    <Icon name="noPicture" size={48} color={c.faint} />
                  )}
                  {showRight ? (
                    <View style={styles.badge}>
                      <Icon name="yes" size={22} color="#fff" />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      <Pressable onPress={dontKnow} style={({ pressed }) => [styles.unknown, pressed && { opacity: 0.7 }]} testID="dont-know">
        <Icon name="lost" size={22} color={c.muted} />
        <Text style={styles.unknownText}>I don't know</Text>
      </Pressable>
    </SafeAreaView>
  );
}

interface ReorderProps extends Omit<Props, 'cards'> {
  item: ReturnType<typeof nextReorderCard>;
}

/**
 * Sentence building (the plan's "practice steps" #6): tap the scrambled words back into the
 * sentence's real order. Only offered once every word in it is already at
 * least 'learning' (see nextReorderCard) — this tests order, not vocabulary.
 */
function ReorderExercise({ item, lexicon, onLexicon, onBack, onCards }: ReorderProps) {
  const target = item!.words;
  const [pool, setPool] = useState<{ key: number; word: string }[]>([]);
  const [chosen, setChosen] = useState<{ key: number; word: string }[]>([]);
  const [phase, setPhase] = useState<Phase>('asking');

  useEffect(() => {
    setPool(scrambleWords(target).map((word, key) => ({ key, word })));
    setChosen([]);
    setPhase('asking');
    // Re-scramble whenever a *different* card comes up, not on every lexicon tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item!.card.id]);

  const pick = (slot: { key: number; word: string }) => {
    if (phase !== 'asking') return;
    const nextChosen = [...chosen, slot];
    setChosen(nextChosen);
    setPool(pool.filter((p) => p.key !== slot.key));
    if (nextChosen.length < target.length) return;

    const said = nextChosen.map((s) => s.word.toLowerCase());
    const correct = said.join(' ') === target.map((w) => w.toLowerCase()).join(' ');
    setPhase(correct ? 'right' : 'wrong');
    buzz(correct ? 'yes' : 'no');
    playResponse(correct ? 'yes' : 'no');
    if (correct) {
      speak(item!.card.sentence);
      for (const w of new Set(target.map((t) => t.toLowerCase()))) {
        onLexicon(
          applySignal(lexicon, {
            kind: 'ladder',
            lemma: w,
            correct: true,
            options: Math.max(3, target.length),
            context: `reorder:${item!.card.id}`,
            at: Date.now(),
          }),
        );
      }
    }
  };

  const reveal = () => {
    if (phase !== 'asking') return;
    setPhase('wrong');
    buzz('tap');
  };

  const tryAgain = () => {
    setPool(scrambleWords(target).map((word, key) => ({ key, word })));
    setChosen([]);
    setPhase('asking');
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <IconButton icon="back" label="back" onPress={onBack} size={48} />
        <View style={styles.reviewBadge}>
          <Icon name="words" size={16} color={c.focus} />
          <Text style={styles.reviewText}>put it in order</Text>
        </View>
        <IconButton icon="cards" label="my cards" onPress={onCards} size={48} testID="see-cards" />
      </View>

      <View style={styles.sentenceRow} testID="reorder-sentence">
        {Array.from({ length: target.length }).map((_, i) => (
          <View key={i} style={[styles.slot, chosen[i] && styles.slotFilled]}>
            <Text style={styles.slotText}>{chosen[i]?.word ?? ''}</Text>
          </View>
        ))}
      </View>

      {phase === 'wrong' ? (
        <View style={styles.correctRow} testID="reorder-correct">
          <Text style={styles.correctText}>{target.join(' ')}</Text>
        </View>
      ) : null}

      <View style={styles.pool}>
        {pool.map((p) => (
          <Pressable
            key={p.key}
            onPress={() => pick(p)}
            disabled={phase !== 'asking'}
            style={({ pressed }) => [styles.poolChip, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            testID={`word-${p.word}`}
          >
            <Text style={styles.poolText}>{p.word}</Text>
          </Pressable>
        ))}
      </View>

      {phase === 'asking' ? (
        <Pressable onPress={reveal} style={({ pressed }) => [styles.unknown, pressed && { opacity: 0.7 }]} testID="dont-know">
          <Icon name="lost" size={22} color={c.muted} />
          <Text style={styles.unknownText}>I don't know</Text>
        </Pressable>
      ) : phase === 'wrong' ? (
        <Pressable onPress={tryAgain} style={({ pressed }) => [styles.unknown, pressed && { opacity: 0.7 }]} testID="try-again">
          <Icon name="swap" size={22} color={c.muted} />
          <Text style={styles.unknownText}>Try again</Text>
        </Pressable>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  reviewBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.focusSoft, paddingHorizontal: 10, height: 32, borderRadius: radius.pill },
  reviewText: { color: c.focus, fontWeight: '700', fontSize: 13 },
  prompt: { alignItems: 'center', gap: 6, marginBottom: 12 },
  word: { fontSize: 34, fontWeight: '800', color: c.ink },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 16 },
  gridSingle: { flexDirection: 'column' },
  tile: {
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: c.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileRight: { borderColor: c.yes, backgroundColor: '#EAF9EF' },
  tileWrong: { borderColor: c.no, backgroundColor: '#FDEDEC' },
  questionedTile: { width: 220, height: 220, alignSelf: 'center', marginBottom: 20 },
  questionedRow: { flexDirection: 'row', justifyContent: 'center', gap: 28 },
  questionedBtn: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 8, right: 8, width: 32, height: 32, borderRadius: 16, backgroundColor: c.yes, alignItems: 'center', justifyContent: 'center' },
  unknown: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 18 },
  unknownText: { color: c.muted, fontSize: 16, fontWeight: '600' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 40 },
  emptyText: { color: c.muted, fontSize: 16, textAlign: 'center' },
  sentenceRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, paddingHorizontal: 20, marginTop: 24 },
  slot: { minWidth: 64, height: 48, borderRadius: radius.md, borderWidth: 2, borderColor: c.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  slotFilled: { borderColor: c.focus, backgroundColor: c.focusSoft },
  slotText: { fontSize: 20, fontWeight: '700', color: c.ink },
  correctRow: { alignItems: 'center', marginTop: 16 },
  correctText: { fontSize: 20, fontWeight: '700', color: c.yes },
  pool: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 20, marginTop: 28 },
  poolChip: { backgroundColor: c.surface, borderWidth: 2, borderColor: c.line, borderRadius: radius.md, paddingHorizontal: 18, paddingVertical: 12 },
  poolText: { fontSize: 20, fontWeight: '700', color: c.ink },
});
