import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { assetById } from '../content';
import { speak } from '../feedback';
import { color as c, radius } from '../theme';
import { AssetImage } from '../ui/AssetImage';
import { Icon, type IconName } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';

const HELP_MESSAGE = "I don't speak English. Please use pictures, or ask me yes or no questions.";

/** What a tile shows: a library picture, one of the app's own symbols, or a number. */
type Face = { asset: string } | { icon: IconName } | { digit: string };

/**
 * "I want to say" (a crutch feature outside the plan's "practice steps", M2 roadmap): the most
 * common things a learner needs to say to someone who only speaks English —
 * a stranger, a nurse, a bus driver. Tap one, it's read aloud; inside an
 * active session `onSay` also shows it as a banner on the lesson screen.
 *
 * The picture is the button and the English is the caption, because the
 * person choosing is the one who cannot read it. ✓, ✗ and "didn't understand"
 * keep the exact symbols they have everywhere else in the app.
 */
const PHRASES: { face: Face; text: string }[] = [
  { face: { asset: 'face-with-head-bandage' }, text: 'It hurts.' },
  { face: { asset: 'face-with-thermometer' }, text: 'I feel sick.' },
  { face: { asset: 'health-worker' }, text: 'I need a doctor.' },
  { face: { asset: 'sos-button' }, text: 'I need help.' },
  { face: { asset: 'toilet' }, text: 'Where is the toilet?' },
  { face: { asset: 'potable-water' }, text: 'I need water.' },
  { face: { asset: 'fork-and-knife-with-plate' }, text: 'I am hungry.' },
  { face: { asset: 'tired-face' }, text: 'I am tired.' },
  { face: { asset: 'ngsl-seat' }, text: 'I need to sit down.' },
  { face: { icon: 'yes' }, text: 'Yes.' },
  { face: { icon: 'no' }, text: 'No.' },
  { face: { icon: 'lost' }, text: "I don't understand." },
  { face: { asset: 'ear' }, text: 'Please say it again.' },
  { face: { asset: 'icons-turtle' }, text: 'Please speak slowly.' },
  { face: { asset: 'icons-person-shrugging' }, text: "I don't know." },
  { face: { asset: 'icons-raised-hand' }, text: 'Please wait.' },
  { face: { asset: 'icons-hourglass-not-done' }, text: 'I need more time.' },
  { face: { asset: 'alarm-clock' }, text: 'What time is it?' },
  { face: { asset: 'dollar-banknote' }, text: 'How much does it cost?' },
  { face: { asset: 'telephone-receiver' }, text: 'Can you call someone for me?' },
  { face: { asset: 'world-map' }, text: 'I am lost.' },
  { face: { asset: 'ngsl-fearful-face' }, text: 'I am scared.' },
  { face: { asset: 'ngsl-folded-hands' }, text: 'Thank you.' },
  { face: { asset: 'icons-pensive-face' }, text: 'Sorry.' },
  { face: { asset: 'handshake' }, text: 'Nice to meet you.' },
  { face: { asset: 'waving-hand' }, text: 'Goodbye.' },
  { face: { digit: '1' }, text: 'One.' },
  { face: { digit: '2' }, text: 'Two.' },
  { face: { digit: '3' }, text: 'Three.' },
];

const SYMBOL_COLOR: Partial<Record<IconName, string>> = { yes: c.yes, no: c.no, lost: c.lostInk };

function TileFace({ face }: { face: Face }) {
  if ('asset' in face) return <AssetImage asset={assetById(face.asset)} size={56} />;
  if ('icon' in face) return <Icon name={face.icon} size={52} color={SYMBOL_COLOR[face.icon] ?? c.ink} />;
  return <Text style={styles.digit}>{face.digit}</Text>;
}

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

      {/* Scrolls on purpose: the tiles never fit on one phone screen, and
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
            <TileFace face={p.face} />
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
  // Three to a row: 31% each plus two gaps.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, paddingBottom: 24 },
  chip: {
    width: '31%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 118,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.md,
    paddingHorizontal: 6,
    paddingVertical: 12,
  },
  chipText: { fontSize: 12, lineHeight: 15, color: c.muted, fontWeight: '600', textAlign: 'center' },
  digit: { fontSize: 46, lineHeight: 56, fontWeight: '800', color: c.ink },
});
