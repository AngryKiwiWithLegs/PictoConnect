import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Role } from '@briladder/core';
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

/** First launch: who uses this phone. The person setting it up can read; labels are for them. */
export function RoleSelect({ onPick }: { onPick: (role: Role) => void }) {
  return (
    <SafeAreaView style={styles.screen}>
      <Text style={styles.brand}>Briladder</Text>
      <View style={styles.roles}>
        <Pressable style={styles.role} onPress={() => onPick('tutor')} testID="role-tutor" accessibilityRole="button">
          <Icon name="tutor" size={72} color={c.tutorInk} strokeWidth={1.8} />
          <Text style={styles.roleText}>Tutor</Text>
        </Pressable>
        <Pressable style={styles.role} onPress={() => onPick('learner')} testID="role-learner" accessibilityRole="button">
          <Icon name="learner" size={72} color={c.learnerInk} strokeWidth={1.8} />
          <Text style={styles.roleText}>Learner</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

export function TutorHome({ onStart, onLocal, onSwitch }: { onStart: () => void; onLocal: () => void; onSwitch: () => void }) {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.corner}>
        <IconButton icon="learner" label="switch to learner (hold)" onLongPress={onSwitch} size={40} fg={c.faint} testID="switch-role" />
      </View>
      <View style={styles.center}>
        <Tile icon="tutor" label="start a session" onPress={onStart} big tone={c.ink} fg="#fff" testID="start-session" />
        <Pressable onPress={onLocal} style={styles.link} accessibilityRole="button" testID="start-local">
          <Icon name="offline" size={20} color={c.muted} />
          <Text style={styles.linkText}>One phone, no network</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/** As few things as possible: join the tutor, "我要说", and "我自己" (my cards). No text. */
export function LearnerHome({ cards, onJoin, onSay, onCards, onSwitch }: {
  cards: number; onJoin: () => void; onSay: () => void; onCards: () => void; onSwitch: () => void;
}) {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.corner}>
        <IconButton icon="tutor" label="switch to tutor (hold)" onLongPress={onSwitch} size={40} fg={c.faint} testID="switch-role" />
      </View>
      <View style={styles.center}>
        <Tile icon="scan" label="join the tutor" onPress={onJoin} big tone={c.ink} fg="#fff" testID="join" />
        <View style={styles.row}>
          <Tile icon="say" label="I want to say" onPress={onSay} tone={c.focusSoft} fg={c.focus} testID="say" />
          <Tile icon="cards" label="my cards" onPress={onCards} badge={cards} testID="cards" />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  brand: { fontSize: 28, fontWeight: '800', color: c.ink, textAlign: 'center', marginTop: 48 },
  roles: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 },
  role: { flex: 1, maxWidth: 200, aspectRatio: 0.85, backgroundColor: c.surface, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: 12 },
  roleText: { fontSize: 20, fontWeight: '700', color: c.ink },
  corner: { alignItems: 'flex-end', padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 },
  row: { flexDirection: 'row', gap: 20 },
  tile: { width: 132, height: 132, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  tileBig: { width: 284, height: 200 },
  badge: { position: 'absolute', top: 10, right: 10, minWidth: 28, height: 28, borderRadius: 14, backgroundColor: c.focus, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  linkText: { fontSize: 15, color: c.muted },
});
