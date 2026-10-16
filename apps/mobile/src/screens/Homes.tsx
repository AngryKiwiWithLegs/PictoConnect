import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color as c, radius } from '../theme';
import { Icon, type IconName } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';

function Tile({ icon, onPress, label, tone = c.surface, fg = c.ink, big, badge, testID }: {
  icon: IconName; onPress: () => void; label: string; tone?: string; fg?: string; big?: boolean; badge?: number; testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [styles.tile, big && styles.tileBig, { backgroundColor: tone, opacity: pressed ? 0.8 : 1 }]}
    >
      <Icon name={icon} size={big ? 84 : 56} color={fg} strokeWidth={1.9} />
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * The only home screen. One phone holds the whole thing now, so there is no
 * role to pick and nothing to pair with: the big tile opens the lesson, and
 * the two smaller ones are the learner's own corner — "I want to say" and the word
 * bank the lessons filled. The plan's "the fewer things on the home screen the better" still applies.
 */
export function Home({ words, onStart, onSay, onCards, onMisses, onMyData }: {
  words: number;
  onStart: () => void;
  onSay: () => void;
  onCards: () => void;
  onMisses: () => void;
  onMyData: () => void;
}) {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.corner}>
        <IconButton icon="words" label="my data" onPress={onMyData} size={48} bg={c.surface} fg={c.muted} style={styles.cornerBtn} testID="my-data" />
        <IconButton icon="cards" label="missing pictures list" onPress={onMisses} size={48} bg={c.surface} fg={c.muted} style={styles.cornerBtn} testID="misses" />
      </View>
      <View style={styles.center}>
        <Tile icon="say" label="start a lesson" onPress={onStart} big tone={c.ink} fg="#fff" testID="start-session" />
        <View style={styles.row}>
          <Tile icon="speaker" label="I want to say" onPress={onSay} tone={c.focusSoft} fg={c.focus} testID="say" />
          <Tile icon="cards" label="my words" onPress={onCards} badge={words} testID="cards" />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  corner: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 16 },
  cornerBtn: {
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 },
  row: { flexDirection: 'row', gap: 20 },
  tile: { width: 132, height: 132, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  tileBig: { width: 284, height: 200 },
  badge: { position: 'absolute', top: 10, right: 10, minWidth: 28, height: 28, borderRadius: 14, backgroundColor: c.focus, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: '#fff', fontWeight: '800', fontSize: 14 },
});
