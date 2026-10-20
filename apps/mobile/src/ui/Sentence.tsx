import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Frame, TokenView } from '@pictoconnect/core';
import { speak } from '../feedback';
import { color as c, radius } from '../theme';
import { Icon } from './Icon';

interface Props {
  frame: Frame;
  onWord: (token: TokenView, slow: boolean) => void;
}

/**
 * The English under the picture. User feedback ("the entire sentence should
 * show up as purple and every word should be clickable, and it should
 * always stay that way"): the whole sentence, every word, every time — no
 * progressive word/phrase/sentence reveal, no "Didn't get it" trim-down. A leading
 * speaker chip reads the WHOLE sentence at once (long-press for slow); each
 * word is independently tappable too.
 */
export function Sentence({ frame, onWord }: Props) {
  // Punctuation rides on the word before it ("late." not "late .").
  const items: { t: TokenView; i: number; tail: string }[] = [];
  frame.tokens.forEach((t, i) => {
    const prev = items[items.length - 1];
    if (t.role === 'punct' && prev && prev.i === i - 1) prev.tail += t.text;
    else if (t.role !== 'punct') items.push({ t, i, tail: '' });
  });
  return (
    <View style={styles.wrap} testID="sentence">
      <Pressable
        onPress={() => speak(frame.sentence, false)}
        onLongPress={() => speak(frame.sentence, true)}
        accessibilityRole="button"
        accessibilityLabel={`say the whole sentence: ${frame.sentence}`}
        testID="say-sentence"
        style={({ pressed }) => [styles.sayAll, pressed && styles.pressedChip]}
      >
        <Icon name="speaker" size={22} color={c.focus} />
      </Pressable>
      <View style={styles.row}>
        {items.map(({ t, i, tail }) => (
          <Pressable
            key={i}
            onPress={() => onWord(t, false)}
            onLongPress={() => onWord(t, true)}
            accessibilityRole="button"
            accessibilityLabel={`say ${t.text}`}
            style={({ pressed }) => [
              styles.chip,
              t.role === 'highlight' && styles.highlightChip,
              t.role === 'question' && styles.questionChip,
              pressed && styles.pressedChip,
            ]}
          >
            {t.role === 'question' ? <Icon name="ask" size={20} color={c.focus} strokeWidth={2.6} /> : null}
            <Text>
              <Text style={[styles.word, (t.role === 'highlight' || t.role === 'hint') && styles.emphasis]}>{t.text}</Text>
              {tail ? <Text style={styles.word}>{tail}</Text> : null}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 4 },
  sayAll: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.focusSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  row: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 4, borderRadius: radius.sm },
  highlightChip: { backgroundColor: c.focusSoft, paddingHorizontal: 12 },
  questionChip: { borderWidth: 2, borderColor: c.focus, paddingHorizontal: 10, gap: 3 },
  pressedChip: { backgroundColor: c.line },
  // User feedback "the entire sentence should show up as purple...and it should
  // always stay that way": every word is the same purple, permanently, not
  // just the highlighted one and not fading in/out with progress.
  word: { fontSize: 32, lineHeight: 40, color: c.focus, fontWeight: '600' },
  emphasis: { fontWeight: '800', textDecorationLine: 'underline' },
});
