import { useEffect, useState } from 'react';
import { FlatList, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { latencyPercentile } from '@pictoconnect/core';
import { assetById } from '../content';
import { clearMisses, loadMisses, loadSttLatencies, type Miss } from '../storage';
import { color as c, radius } from '../theme';
import { Icon } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';

/**
 * Swap and missing-picture log (M1 roadmap): every sentence that got no picture, or that
 * the tutor had to swap away from, kept only on this phone. "Export as a list"
 * means handing it to the native share sheet — save it, message it, whatever
 * gets it to whoever adds pictures next.
 */
export function Misses({ onBack }: { onBack: () => void }) {
  const [misses, setMisses] = useState<Miss[] | null>(null);
  const [latencies, setLatencies] = useState<number[]>([]);

  useEffect(() => {
    void loadMisses().then(setMisses);
    void loadSttLatencies().then(setLatencies);
  }, []);

  // Main classroom flow "the delay from the tutor finishing to the picture appearing must be measured": the real mic-to-picture
  // delay from this phone's own recent classes, not a synthetic benchmark.
  const p50 = latencyPercentile(latencies, 0.5);
  const p90 = latencyPercentile(latencies, 0.9);

  const exportList = () => {
    if (!misses?.length) return;
    const lines = misses.map((m) => {
      const when = new Date(m.at).toLocaleString();
      return m.kind === 'no_match'
        ? `[no picture] "${m.sentence}" — ${when}`
        : `[swapped to ${assetById(m.assetId)?.label ?? m.assetId}] "${m.sentence}" — ${when}`;
    });
    void Share.share({ message: `PictoConnect — pictures to add or fix (${misses.length})\n\n${lines.join('\n')}` });
  };

  const clear = () => {
    void clearMisses().then(() => setMisses([]));
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <IconButton icon="back" label="back" onPress={onBack} size={48} />
        <Text style={styles.title}>Pictures to add or fix</Text>
        <IconButton icon="send" label="export the list" onPress={exportList} size={48} disabled={!misses?.length} testID="export-misses" />
      </View>
      {p50 !== null ? (
        <View style={styles.latencyCard} testID="latency-stats">
          <Icon name="mic" size={18} color={c.focus} />
          <Text style={styles.latencyText}>
            Mic to picture: typically {Math.round(p50 / 100) / 10}s, worst case {Math.round((p90 ?? p50) / 100) / 10}s ({latencies.length} recent)
          </Text>
        </View>
      ) : null}
      {misses?.length ? (
        <FlatList
          data={misses}
          keyExtractor={(m, i) => `${m.at}-${i}`}
          // flex:1 so a long list scrolls inside its own box instead of
          // growing past the bottom and taking the clear button with it.
          style={styles.listBox}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Icon name={item.kind === 'no_match' ? 'noPicture' : 'swap'} size={20} color={c.muted} />
              <View style={styles.rowBody}>
                <Text style={styles.sentence}>{item.sentence}</Text>
                <Text style={styles.meta}>
                  {item.kind === 'no_match' ? 'no picture matched' : `swapped to "${assetById(item.assetId)?.label ?? item.assetId}"`}
                </Text>
              </View>
            </View>
          )}
        />
      ) : (
        <View style={styles.empty}>
          <Icon name="yes" size={56} color={c.faint} />
          <Text style={styles.emptyText}>{misses === null ? 'Loading…' : 'Nothing missed yet.'}</Text>
        </View>
      )}
      {misses?.length ? (
        <IconButton icon="clear" label="clear the list" onPress={clear} size={44} style={styles.clearBtn} testID="clear-misses" />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  title: { fontSize: 16, fontWeight: '700', color: c.ink },
  latencyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.focusSoft,
    borderRadius: radius.md,
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 12,
  },
  latencyText: { flex: 1, fontSize: 13, color: c.ink, fontWeight: '600' },
  listBox: { flex: 1 },
  list: { paddingHorizontal: 16, gap: 10, paddingBottom: 24 },
  row: { flexDirection: 'row', gap: 10, backgroundColor: c.surface, borderRadius: radius.md, padding: 12, alignItems: 'flex-start' },
  rowBody: { flex: 1, gap: 2 },
  sentence: { fontSize: 15, color: c.ink, fontWeight: '600' },
  meta: { fontSize: 13, color: c.muted },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyText: { color: c.muted, fontSize: 15 },
  clearBtn: { alignSelf: 'center', marginBottom: 16 },
});
