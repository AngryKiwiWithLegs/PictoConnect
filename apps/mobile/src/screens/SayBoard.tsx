import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { speak } from '../feedback';
import { color as c, radius } from '../theme';
import { Icon, type IconName } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';

const HELP_MESSAGE = "I don't speak English. Please use pictures, or ask me yes or no questions.";

/**
 * "I want to say" (a crutch feature outside the plan's "practice steps", M2 roadmap): 30+ of the most
 * common things a learner needs to say to someone who only speaks English —
 * a stranger, a nurse, a bus driver. Tap one, it's read aloud; inside an
 * active session `onSay` also pushes it to the tutor's phone, which reads it
 * too (the plan: "tap once in class to push it to the tutor's phone and read it aloud in English").
 */
const PHRASES: { icon: IconName; text: string }[] = [
  { icon: 'lost', text: "It hurts." },
  { icon: 'lost', text: "I feel sick." },
  { icon: 'ask', text: "I need a doctor." },
  { icon: 'ask', text: "Where is the toilet?" },
  { icon: 'say', text: "I need water." },
  { icon: 'say', text: "I am hungry." },
  { icon: 'ask', text: "I need help." },
  { icon: 'no', text: "I don't understand." },
  { icon: 'ask', text: "Please say it again." },
  { icon: 'speaker', text: "Please speak slowly." },
  { icon: 'lost', text: "I need to sit down." },
  { icon: 'lost', text: "I am tired." },
  { icon: 'yes', text: "Yes." },
  { icon: 'no', text: "No." },
  { icon: 'lost', text: "I don't know." },
  { icon: 'say', text: "Thank you." },
  { icon: 'say', text: "Sorry." },
  { icon: 'ask', text: "Please wait." },
  { icon: 'ask', text: "One moment, please." },
  { icon: 'ask', text: "What time is it?" },
  { icon: 'ask', text: "I need more time." },
  { icon: 'ask', text: "How much does it cost?" },
  { icon: 'words', text: "One." },
  { icon: 'words', text: "Two." },
  { icon: 'words', text: "Three." },
  { icon: 'ask', text: "Can you call someone for me?" },
  { icon: 'ask', text: "I am lost." },
  { icon: 'say', text: "Nice to meet you." },
  { icon: 'say', text: "Goodbye." },
  { icon: 'lost', text: "I am scared." },
];

export function SayBoard({ onBack, onSay }: { onBack: () => void; onSay?: (text: string) => void }) {
  const say = (text: string) => {
    speak(text);
    onSay?.(text);
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <IconButton icon="back" label="back" onPress={onBack} size={48} />
        <IconButton icon="speaker" label="read the main message aloud" onPress={() => say(HELP_MESSAGE)} size={48} bg={c.focus} fg="#fff" />
      </View>

      <Pressable style={styles.helpCard} onPress={() => say(HELP_MESSAGE)} accessibilityRole="button" testID="help-card">
        <Text style={styles.helpText}>I don’t speak English. Please use pictures, or ask yes / no questions.</Text>
      </Pressable>

      {/* Scrolls on purpose: 30 phrases never fit on one phone screen, and
          without this the ones past the fold could not be reached at all. */}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.grid}>
        {PHRASES.map((p) => (
          <Pressable
            key={p.text}
            onPress={() => say(p.text)}
            style={({ pressed }) => [styles.chip, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={p.text}
            testID={`say-${p.text}`}
          >
            <Icon name={p.icon} size={20} color={c.focus} />
            <Text style={styles.chipText}>{p.text}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  helpCard: { marginHorizontal: 16, marginBottom: 12, padding: 16, borderRadius: radius.lg, backgroundColor: c.focusSoft },
  helpText: { fontSize: 16, color: c.ink, fontWeight: '600' },
  // flex:1 bounds the scroll area; without it the list sizes to its content
  // and the chips past the bottom of the screen stay unreachable.
  scroll: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, paddingBottom: 24 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  chipText: { fontSize: 15, color: c.ink, fontWeight: '600' },
});
