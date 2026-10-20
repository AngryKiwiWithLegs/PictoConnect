import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { bestAsset, type Lexicon, type MasteryState } from '@pictoconnect/core';
import { index } from '../content';
import { speak } from '../feedback';
import { color as c, radius } from '../theme';
import { AssetImage } from '../ui/AssetImage';
import { IconButton } from '../ui/IconButton';

/**
 * Word bank: every word this phone has met, each with its picture.
 *
 * User feedback — deliberately NOT a quiz. Opening your own vocabulary and being
 * asked to pick between two options is a test, and a test is the one thing a
 * person who cannot read the question yet can fail. This is a reference: the
 * words you have used, the picture each one means, and the word read aloud
 * when you touch it. Practice still exists and is one tap away, but it is
 * something you choose, not a toll you pay to look at your own words.
 *
 * Mastery shows as a quiet bar under each word rather than a score, so
 * progress is visible without turning the page into a report card.
 */
const BAR: Record<MasteryState, { w: number; color: string }> = {
  unseen: { w: 0.15, color: c.muted },
  learning: { w: 0.55, color: c.focus },
  mastered: { w: 1, color: c.yes },
};

export function WordBank({
  lexicon,
  onBack,
  onPractice,
}: {
  lexicon: Lexicon;
  onBack: () => void;
  onPractice?: () => void;
}) {
  const { width } = useWindowDimensions();
  const cols = width > 600 ? 4 : 3;
  const cell = (Math.min(width, 900) - 16 * (cols + 1)) / cols;

  // Most recently met first: the words from today's lesson are the ones
  // someone is most likely to be looking for.
  const words = useMemo(
    () =>
      Object.values(lexicon)
        .filter((it) => it.state !== 'unseen' || it.seen > 0)
        .sort((a, b) => (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0))
        .map((it) => ({ item: it, asset: bestAsset(it.lemma, index) })),
    [lexicon],
  );

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <IconButton icon="back" label="back" onPress={onBack} size={48} />
        <Text style={styles.count}>{words.length}</Text>
        {onPractice ? (
          <IconButton
            icon="cards"
            label="practice these words"
            onPress={onPractice}
            size={48}
            bg={c.surface}
            fg={c.muted}
            testID="practice"
          />
        ) : null}
      </View>

      {words.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>Start a lesson — the words you use appear here.</Text>
        </View>
      ) : (
        <FlatList
          data={words}
          key={cols}
          numColumns={cols}
          keyExtractor={({ item }) => item.lemma}
          style={styles.listBox}
          contentContainerStyle={styles.list}
          columnWrapperStyle={cols > 1 ? styles.gap : undefined}
          renderItem={({ item: { item, asset } }) => {
            const bar = BAR[item.state];
            return (
              <Pressable
                style={({ pressed }) => [styles.card, { width: cell }, pressed && { opacity: 0.7 }]}
                onPress={() => speak(item.lemma)}
                onLongPress={() => speak(item.lemma, true)}
                accessibilityRole="button"
                accessibilityLabel={`${item.lemma}, ${item.state}`}
                testID={`word-${item.lemma}`}
              >
                {asset ? (
                  <AssetImage asset={asset} size={cell * 0.56} />
                ) : (
                  // No picture yet — say so plainly rather than showing a
                  // wrong one. These are what content/wordlists/*-gaps.json
                  // is for.
                  <View style={[styles.noPicture, { width: cell * 0.56, height: cell * 0.56 }]}>
                    <Text style={styles.noPictureMark}>?</Text>
                  </View>
                )}
                <Text style={styles.word} numberOfLines={1}>
                  {item.lemma}
                </Text>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { flex: bar.w, backgroundColor: bar.color }]} />
                  <View style={{ flex: 1 - bar.w }} />
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  count: { fontSize: 20, fontWeight: '700', color: c.muted },
  listBox: { flex: 1 },
  list: { padding: 16, gap: 16 },
  gap: { gap: 16 },
  card: { backgroundColor: c.surface, borderRadius: radius.lg, alignItems: 'center', paddingVertical: 14, gap: 8 },
  word: { fontSize: 19, fontWeight: '700', color: c.ink },
  barTrack: { flexDirection: 'row', height: 4, width: '62%', borderRadius: 2, backgroundColor: c.bg, overflow: 'hidden' },
  barFill: { borderRadius: 2 },
  noPicture: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.bg },
  noPictureMark: { fontSize: 30, fontWeight: '800', color: c.muted },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyText: { fontSize: 17, color: c.muted, textAlign: 'center' },
});
