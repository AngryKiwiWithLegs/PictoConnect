import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { evaluateGate2, lostTrendIsImproving, practiceDaysThisWeek, weekRetentionRate, type Lexicon } from '@pictoconnect/core';
import Constants from 'expo-constants';
import { hasServer } from '../config';
import { deleteAllLearnerData, exportAllLearnerData, loadPracticeOpens, loadSessionSummaries } from '../storage';
import { color as c, radius } from '../theme';
import { Icon, type IconName } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';

/**
 * Privacy (the plan: "the data belongs to him and can be exported and deleted") + success metrics (the plan's
 * "Success metrics (draft)"): this phone's own copy of the learner's progress,
 * handed to them as a file on request, or deleted outright on request —
 * never a server round-trip either way, because none of it was ever sent
 * to one.
 */
interface Props {
  lexicon: Lexicon;
  onBack: () => void;
  onDeleted: () => void;
  cloudConsent: boolean;
  onCloudConsent: (granted: boolean) => void;
}

export function MyData({ lexicon, onBack, onDeleted, cloudConsent, onCloudConsent }: Props) {
  const [loaded, setLoaded] = useState(false);
  const [sessions, setSessions] = useState<Awaited<ReturnType<typeof loadSessionSummaries>>>([]);
  const [opens, setOpens] = useState<number[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    void Promise.all([loadSessionSummaries(), loadPracticeOpens()]).then(([s, o]) => {
      setSessions(s);
      setOpens(o);
      setLoaded(true);
    });
  }, []);

  const now = Date.now();
  const known = Object.values(lexicon).filter((it) => it.state !== 'unseen').length;
  const mastered = Object.values(lexicon).filter((it) => it.state === 'mastered').length;
  const trend = lostTrendIsImproving(sessions);
  const retention = weekRetentionRate(lexicon, now);
  const daysThisWeek = practiceDaysThisWeek(opens, now);
  // Gate 2, the ladder is usable (roadmap.md "Two gates"): the same two numbers above,
  // checked against the document's own first-draft thresholds instead of
  // left for a developer to eyeball.
  const gate2 = evaluateGate2(daysThisWeek, retention);

  const doExport = async () => {
    const data = await exportAllLearnerData();
    await Share.share({ message: JSON.stringify(data, null, 2) });
  };

  const doDelete = async () => {
    await deleteAllLearnerData();
    setConfirmDelete(false);
    onDeleted();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <IconButton icon="back" label="back" onPress={onBack} size={48} />
        <Text style={styles.title}>My data</Text>
        <IconButton icon="send" label="export my data" onPress={() => void doExport()} size={48} testID="export-data" />
      </View>

      {/* Scrolls: the stat row plus four cards is taller than a small phone,
          which was pushing the delete and consent buttons off the bottom. */}
      <ScrollView style={styles.bodyScroll} contentContainerStyle={styles.body}>
        <View style={styles.statRow}>
          <Stat icon="words" value={known} label="words known" />
          <Stat icon="yes" value={mastered} label="mastered" />
          <Stat icon="cards" value={daysThisWeek} label="days practiced this week" />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Getting easier?</Text>
          <Text style={styles.cardBody}>
            {trend === null
              ? "Not enough lessons yet to tell — this needs at least 3."
              : trend
                ? "Yes — you're pressing \"I don't understand\" less than before."
                : "Not yet — recent lessons needed more help than earlier ones."}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Still remembered a week later?</Text>
          <Text style={styles.cardBody}>
            {retention === null
              ? 'Not enough history yet — check back after a word has been "mastered" for a week.'
              : `${Math.round(retention * 100)}% of words tested a week ago are still remembered.`}
          </Text>
        </View>

        <View style={styles.card} testID="gate2-status">
          <Text style={styles.cardTitle}>Ready for the next step? (Gate 2)</Text>
          {gate2.checks.map((check) => (
            <View key={check.label} style={styles.gateRow}>
              <Icon name={check.met ? 'yes' : 'no'} size={14} color={check.met ? c.yes : c.muted} />
              <Text style={styles.gateText}>
                {check.label} — {check.detail}
              </Text>
            </View>
          ))}
          <Text style={[styles.cardBody, gate2.met && { color: c.yes, fontWeight: '700' }]}>
            {gate2.met ? 'Both conditions are met.' : 'Not yet — see above.'}
          </Text>
        </View>

        {hasServer() ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Internet AI helpers</Text>
            <Text style={styles.cardBody}>
              {cloudConsent
                ? 'On — speech, photos and drawings may be sent to an AI service to help with this lesson.'
                : 'Off — everything stays on this phone; speech text, photo labeling, and drawing recognition are unavailable.'}
            </Text>
            <Pressable
              onPress={() => onCloudConsent(!cloudConsent)}
              style={({ pressed }) => [styles.toggleBtn, pressed && { opacity: 0.75 }]}
              testID="toggle-cloud-consent"
            >
              <Text style={styles.toggleBtnText}>{cloudConsent ? 'Turn off' : 'Turn on'}</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.card} testID="about">
          <Text style={styles.cardTitle}>PictoConnect {Constants.expoConfig?.version}</Text>
          <Text style={styles.cardBody}>
            Pictures: Microsoft Fluent Emoji, MIT License. Word list: New General Service List by Browne, Culligan & Phillips, CC BY-SA 4.0.
          </Text>
        </View>

        {!loaded ? <Text style={styles.loading}>Loading…</Text> : null}

        <View style={styles.spacer} />

        {confirmDelete ? (
          <View style={styles.confirm} testID="confirm-delete">
            <Text style={styles.confirmText}>Delete everything on this phone? This can't be undone.</Text>
            <View style={styles.confirmRow}>
              <Pressable
                onPress={() => setConfirmDelete(false)}
                style={({ pressed }) => [styles.confirmBtn, styles.confirmCancel, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.confirmCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void doDelete()}
                style={({ pressed }) => [styles.confirmBtn, styles.confirmYes, pressed && { opacity: 0.7 }]}
                testID="delete-confirm"
              >
                <Text style={styles.confirmYesText}>Delete everything</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable onPress={() => setConfirmDelete(true)} style={({ pressed }) => [styles.deleteLink, pressed && { opacity: 0.7 }]} testID="delete-data">
            <Icon name="clear" size={18} color={c.no} />
            <Text style={styles.deleteText}>Delete all my data from this phone</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ icon, value, label }: { icon: IconName; value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Icon name={icon} size={22} color={c.focus} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  title: { fontSize: 16, fontWeight: '700', color: c.ink },
  bodyScroll: { flex: 1 },
  body: { paddingHorizontal: 20, gap: 16, paddingBottom: 24 },
  statRow: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, backgroundColor: c.surface, borderRadius: radius.md, padding: 14, alignItems: 'center', gap: 4 },
  statValue: { fontSize: 24, fontWeight: '800', color: c.ink, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 12, color: c.muted, textAlign: 'center' },
  card: { backgroundColor: c.surface, borderRadius: radius.md, padding: 16, gap: 6 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: c.ink },
  cardBody: { fontSize: 14, color: c.muted, lineHeight: 20 },
  gateRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  gateText: { flex: 1, fontSize: 13, color: c.muted, lineHeight: 18 },
  toggleBtn: { alignSelf: 'flex-start', backgroundColor: c.bg, borderWidth: 1, borderColor: c.line, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8, marginTop: 4 },
  toggleBtnText: { color: c.ink, fontWeight: '700', fontSize: 13 },
  loading: { color: c.muted, textAlign: 'center' },
  // A plain gap, not flex: inside a scroll container flex:1 would collapse
  // to nothing and stop the content from scrolling at all.
  spacer: { height: 8 },
  deleteLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 18 },
  deleteText: { color: c.no, fontSize: 15, fontWeight: '600' },
  confirm: { backgroundColor: c.surface, borderRadius: radius.md, padding: 16, gap: 14, marginBottom: 16 },
  confirmText: { color: c.ink, fontSize: 15, textAlign: 'center' },
  confirmRow: { flexDirection: 'row', gap: 10 },
  confirmBtn: { flex: 1, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center' },
  confirmCancel: { backgroundColor: c.bg, borderWidth: 1, borderColor: c.line },
  confirmCancelText: { color: c.ink, fontWeight: '600' },
  confirmYes: { backgroundColor: c.no },
  confirmYesText: { color: '#fff', fontWeight: '700' },
});
