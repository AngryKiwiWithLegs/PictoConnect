import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Card } from '@briladder/core';
import { assetById } from '../content';
import { speak } from '../feedback';
import { color as c, radius } from '../theme';
import { IconButton } from '../ui/IconButton';

/**
 * "我自己": the cards the sessions left behind, newest first. Tap to hear the
 * sentence, hold to hear it slowly. Exercises built from these come next.
 */
export function Cards({ cards, onBack }: { cards: Card[]; onBack: () => void }) {
  const { width } = useWindowDimensions();
  const cols = width > 600 ? 3 : 2;
  const cell = (Math.min(width, 900) - 16 * (cols + 1)) / cols;
  const sorted = [...cards].sort((a, b) => b.createdAt - a.createdAt);
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <IconButton icon="back" label="back" onPress={onBack} size={48} />
      </View>
      <FlatList
        data={sorted}
        key={cols}
        numColumns={cols}
        keyExtractor={(card) => card.id}
        contentContainerStyle={styles.list}
        columnWrapperStyle={cols > 1 ? styles.gap : undefined}
        renderItem={({ item }) => {
          const asset = assetById(item.assetId);
          return (
            <Pressable
              style={[styles.card, { width: cell }]}
              onPress={() => speak(item.sentence)}
              onLongPress={() => speak(item.sentence, true)}
              accessibilityLabel={item.sentence}
            >
              {asset?.svg ? <SvgXml xml={asset.svg} width={cell * 0.6} height={cell * 0.6} /> : null}
              <Text style={styles.word} numberOfLines={1}>
                {item.highlight[0] ?? asset?.label ?? ''}
              </Text>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  top: { padding: 16 },
  list: { padding: 16, gap: 16 },
  gap: { gap: 16 },
  card: { backgroundColor: c.surface, borderRadius: radius.lg, alignItems: 'center', paddingVertical: 16, gap: 8 },
  word: { fontSize: 22, fontWeight: '700', color: c.focus },
});
