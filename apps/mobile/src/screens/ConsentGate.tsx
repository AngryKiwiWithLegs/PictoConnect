import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { speak, speakSequence } from '../feedback';
import { color as c, radius } from '../theme';
import { Icon, type IconName } from '../ui/Icon';

/**
 * Minors and consent (the plan: "anything that must be processed in the cloud... the learner and guardian must clearly know and
 * agree" + "informed consent: guardians may also not understand English or be unable to read, so consent relies on spoken
 * explanation plus pictures, with help from a community interpreter or native-language volunteer"): shown once, before anything
 * can reach the internet. PictoConnect cannot provide the interpreter the plan
 * calls for, but it can do the two things that are actually its job — a
 * picture next to every point, and a speaker on every point so whoever is
 * explaining this (a tutor, an interpreter, a literate family member) can
 * play each short piece aloud one at a time instead of reading a wall of
 * English text themselves. Choosing "Not now" still leaves the whole app
 * usable — the picture bridge, drawing board and practice all work from the
 * word rules already on the phone; only the AI helpers below switch off.
 */
const POINTS: { icon: IconName; text: string }[] = [
  { icon: 'mic', text: 'This app can turn speech into text using an internet service.' },
  { icon: 'snap', text: 'It can also look at a photo the tutor takes, and name what is in it.' },
  { icon: 'guess', text: 'It can look at a drawing on the shared board and guess what it shows.' },
  { icon: 'guess', text: 'And the tutor can ask it to draw a brand-new picture of a whole sentence, not just one word — that picture is made by the internet service, not taken from this phone.' },
  { icon: 'send', text: 'To do those things, it sends only a short audio clip, a photo, a drawing, or the sentence text — never the learner\'s saved word list.' },
  { icon: 'clear', text: 'Another company\'s service handles those. Before you agree, ask the person who set this app up which company it is, and whether it keeps what it receives or trains its AI on it.' },
  { icon: 'learner', text: 'If the learner is a minor, a parent or guardian should be the one to decide this, not the learner alone.' },
  { icon: 'words', text: 'Choosing "Not now" still gives full use of the app — only these internet AI helpers turn off, everything else works the same from this phone alone.' },
];

export function ConsentGate({ onChoice }: { onChoice: (granted: boolean) => void }) {
  const readAll = () => speakSequence(POINTS.map((p) => p.text), true);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        <Icon name="ask" size={48} color={c.focus} />
        <Text style={styles.title}>Before we connect to the internet</Text>
        <Pressable onPress={readAll} style={({ pressed }) => [styles.readAll, pressed && { opacity: 0.75 }]} testID="consent-read-all">
          <Icon name="speaker" size={20} color={c.focus} />
          <Text style={styles.readAllText}>Play all of this aloud</Text>
        </Pressable>

        {POINTS.map((p, i) => (
          <Pressable
            key={i}
            onPress={() => speak(p.text, true)}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={p.text}
            testID={`consent-point-${i}`}
          >
            <View style={styles.rowIcon}>
              <Icon name={p.icon} size={24} color={c.focus} />
            </View>
            <Text style={styles.rowText}>{p.text}</Text>
            <Icon name="speaker" size={16} color={c.faint} />
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.actions}>
        <Pressable onPress={() => onChoice(false)} style={({ pressed }) => [styles.btn, styles.decline, pressed && { opacity: 0.75 }]} testID="consent-decline">
          <Text style={styles.declineText}>Not now (local only)</Text>
        </Pressable>
        <Pressable onPress={() => onChoice(true)} style={({ pressed }) => [styles.btn, styles.allow, pressed && { opacity: 0.85 }]} testID="consent-allow">
          <Text style={styles.allowText}>Allow</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  body: { flex: 1 },
  bodyContent: { padding: 24, gap: 12, alignItems: 'center' },
  title: { fontSize: 19, fontWeight: '800', color: c.ink, textAlign: 'center', marginBottom: 4 },
  readAll: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.focusSoft, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 10, marginBottom: 6 },
  readAllText: { color: c.focus, fontWeight: '700', fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderRadius: radius.md, padding: 12, width: '100%' },
  rowIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.focusSoft, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, fontSize: 13.5, color: c.ink, lineHeight: 19 },
  actions: { flexDirection: 'row', gap: 12, padding: 20 },
  btn: { flex: 1, borderRadius: radius.md, paddingVertical: 16, alignItems: 'center' },
  decline: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line },
  declineText: { color: c.ink, fontWeight: '700', fontSize: 15 },
  allow: { backgroundColor: c.ink },
  allowText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
