import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioPlayer, useAudioRecorder } from 'expo-audio';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Card } from '@pictoconnect/core';
import { assetById } from '../content';
import { buzz, speak } from '../feedback';
import { deleteRecording } from '../storage';
import { color as c, radius } from '../theme';
import { AssetImage } from '../ui/AssetImage';
import { IconButton } from '../ui/IconButton';

// The default folder is a cache that the phone may empty when it runs low on space.
const NOTE_OPTIONS = { ...RecordingPresets.HIGH_QUALITY, directory: 'document' as const };

/**
 * "Me": the cards the sessions left behind, newest first. Tap to hear the
 * sentence, hold to hear it slowly.
 *
 * Native-language recording (the plan: "each card reserves a "native-language recording" field", M3 roadmap): the small mic in
 * the corner lets the learner record their own note in their own language —
 * never uploaded, never read by anyone else, their own private bridge
 * between what the picture means and the word for it at home.
 */
export function Cards({ cards, onCard, onBack }: { cards: Card[]; onCard: (card: Card) => void; onBack: () => void }) {
  const { width } = useWindowDimensions();
  const cols = width > 600 ? 3 : 2;
  const cell = (Math.min(width, 900) - 16 * (cols + 1)) / cols;
  const sorted = [...cards].sort((a, b) => b.createdAt - a.createdAt);

  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const recorder = useAudioRecorder(NOTE_OPTIONS);
  const player = useAudioPlayer();

  const toggleRecord = async (card: Card) => {
    if (recordingId === card.id) {
      setRecordingId(null);
      await recorder.stop();
      if (recorder.uri) {
        onCard({ ...card, nativeAudioUri: recorder.uri });
        if (card.nativeAudioUri && card.nativeAudioUri !== recorder.uri) deleteRecording(card.nativeAudioUri);
      }
      return;
    }
    if (recordingId) return; // one at a time
    const { granted } = await requestRecordingPermissionsAsync();
    if (!granted) return;
    buzz('tap');
    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecordingId(card.id);
  };

  const playNative = (card: Card) => {
    if (!card.nativeAudioUri) return;
    player.replace(card.nativeAudioUri);
    player.play();
    setPlayingId(card.id);
    setTimeout(() => setPlayingId((id) => (id === card.id ? null : id)), 4000);
  };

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
        style={styles.listBox}
        contentContainerStyle={styles.list}
        columnWrapperStyle={cols > 1 ? styles.gap : undefined}
        renderItem={({ item }) => {
          const asset = assetById(item.assetId);
          const recordingThis = recordingId === item.id;
          return (
            <View style={[styles.card, { width: cell }]}>
              <Pressable
                style={({ pressed }) => [styles.tap, pressed && { opacity: 0.7 }]}
                onPress={() => speak(item.sentence)}
                onLongPress={() => speak(item.sentence, true)}
                accessibilityRole="button"
                accessibilityLabel={item.sentence}
              >
                <AssetImage asset={asset} size={cell * 0.6} />
                <Text style={styles.word} numberOfLines={1}>
                  {item.highlight[0] ?? asset?.label ?? ''}
                </Text>
              </Pressable>
              <View style={styles.cardTools}>
                <IconButton
                  icon={recordingThis ? 'stop' : 'mic'}
                  label={recordingThis ? 'stop recording my note' : 'record a note in my own language'}
                  size={32}
                  bg={recordingThis ? c.no : c.surface}
                  fg={recordingThis ? '#fff' : c.muted}
                  disabled={!!recordingId && !recordingThis}
                  onPress={() => void toggleRecord(item)}
                  testID={`record-${item.id}`}
                />
                {item.nativeAudioUri ? (
                  <IconButton
                    icon="speaker"
                    label="play my note"
                    size={32}
                    bg={playingId === item.id ? c.focusSoft : c.surface}
                    fg={c.focus}
                    onPress={() => playNative(item)}
                    testID={`play-native-${item.id}`}
                  />
                ) : null}
              </View>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  top: { padding: 16 },
  listBox: { flex: 1 },
  list: { padding: 16, gap: 16 },
  gap: { gap: 16 },
  card: { backgroundColor: c.surface, borderRadius: radius.lg, alignItems: 'center', paddingVertical: 16, gap: 8 },
  tap: { alignItems: 'center', gap: 8 },
  word: { fontSize: 22, fontWeight: '700', color: c.focus },
  cardTools: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
