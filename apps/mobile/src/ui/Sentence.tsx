import { Pressable, StyleSheet, Text, View } from 'react-native';
import { visibleTokens, type EnglishLevel, type Frame, type TokenView } from '@briladder/core';
import { color as c, radius } from '../theme';
import { Icon } from './Icon';

interface Props {
  frame: Frame;
  level: EnglishLevel;
  onWord: (token: TokenView, slow: boolean) => void;
}

/** The English under the picture: highlighted word in the circle's color, question words as symbols. */
export function Sentence({ frame, level, onWord }: Props) {
  const shown = visibleTokens(frame, level);
  // Punctuation rides on the word before it ("late." not "late .").
  const items: { t: TokenView; i: number; tail: string }[] = [];
  frame.tokens.forEach((t, i) => {
    if (!shown.has(i)) return;
    const prev = items[items.length - 1];
    if (t.role === 'punct' && prev && prev.i === i - 1) prev.tail += t.text;
    else if (t.role !== 'punct') items.push({ t, i, tail: '' });
  });
  return (
    <View style={styles.row} testID="sentence">
      {items.map(({ t, i, tail }) => (
        <Pressable
          key={i}
          onPress={() => onWord(t, false)}
          onLongPress={() => onWord(t, true)}
          accessibilityRole="button"
          accessibilityLabel={`say ${t.text}`}
          style={[styles.chip, t.role === 'highlight' && styles.highlightChip, t.role === 'question' && styles.questionChip]}
        >
          {t.role === 'question' ? <Icon name="ask" size={18} color={c.focus} strokeWidth={2.6} /> : null}
          <Text>
            <Text
              style={[
                styles.word,
                t.role === 'highlight' && styles.highlight,
                t.role === 'hint' && styles.hint,
                t.role === 'dim' && styles.dim,
                t.role === 'question' && styles.question,
              ]}
            >
              {t.text}
            </Text>
            {tail ? <Text style={[styles.word, styles.dim]}>{tail}</Text> : null}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 2, borderRadius: radius.sm },
  highlightChip: { backgroundColor: c.focusSoft, paddingHorizontal: 10 },
  questionChip: { borderWidth: 2, borderColor: c.focus, paddingHorizontal: 8, gap: 2 },
  word: { fontSize: 28, lineHeight: 36, color: c.ink, fontWeight: '500' },
  highlight: { color: c.focus, fontWeight: '800', textDecorationLine: 'underline' },
  hint: { color: c.ink, fontWeight: '700', textDecorationLine: 'underline', textDecorationColor: c.focus },
  dim: { color: c.muted },
  question: { color: c.focus, fontWeight: '700' },
});
