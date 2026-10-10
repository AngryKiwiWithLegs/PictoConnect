import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { speak } from '../feedback';
import { color as c, radius } from '../theme';
import { Icon } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';

const MESSAGE = "I don't speak English. Please use pictures, or ask me yes or no questions.";

/**
 * The most basic "我要说" card, shown to someone who speaks English
 * (a nurse, a bus driver). It is read aloud as soon as it opens.
 */
export function HelpCard({ onBack }: { onBack: () => void }) {
  useEffect(() => speak(MESSAGE), []);
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <IconButton icon="back" label="back" onPress={onBack} size={48} />
        <IconButton icon="speaker" label="read it aloud" onPress={() => speak(MESSAGE)} size={56} bg={c.focus} fg="#fff" />
      </View>
      <View style={styles.card} testID="help-card">
        <Text style={styles.big}>I don’t speak English.</Text>
        <Text style={styles.text}>Please use pictures,</Text>
        <Text style={styles.text}>or ask me yes / no questions.</Text>
        <View style={styles.icons}>
          <View style={[styles.chip, { backgroundColor: c.yes }]}>
            <Icon name="yes" size={36} color="#fff" />
            <Text style={styles.chipText}>yes</Text>
          </View>
          <View style={[styles.chip, { backgroundColor: c.no }]}>
            <Icon name="no" size={36} color="#fff" />
            <Text style={styles.chipText}>no</Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  card: { margin: 16, padding: 24, borderRadius: radius.lg, backgroundColor: c.surface, gap: 12 },
  big: { fontSize: 34, fontWeight: '800', color: c.ink },
  text: { fontSize: 26, color: c.ink },
  icons: { flexDirection: 'row', gap: 16, marginTop: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 10, borderRadius: radius.pill },
  chipText: { color: '#fff', fontSize: 22, fontWeight: '700' },
});
