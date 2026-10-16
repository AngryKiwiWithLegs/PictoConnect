import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { color as c } from '../theme';
import { Icon } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';

interface Props {
  onPhoto: (base64Jpeg: string) => void;
  onCancel: () => void;
  /** True while the photo is being labeled — the shutter is disabled, not hidden, so there's no dead tap. */
  busy: boolean;
}

/** Tutor's live photo: a plain camera screen with one button. The photo never leaves this phone except to the AI for labeling. */
export function SnapCamera({ onPhoto, onCancel, busy }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const ref = useRef<CameraView>(null);

  const capture = async () => {
    if (busy) return;
    const photo = await ref.current?.takePictureAsync({ base64: true, quality: 0.4 });
    if (photo?.base64) onPhoto(photo.base64);
  };

  if (!permission?.granted) {
    return (
      <View style={styles.center}>
        <Pressable
          onPress={requestPermission}
          style={({ pressed }) => [styles.allow, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel="allow camera"
        >
          <Icon name="snap" size={72} color={c.ink} />
        </Pressable>
        <IconButton icon="back" label="cancel" onPress={onCancel} size={48} style={styles.cancelWhenNoPermission} />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <CameraView ref={ref} style={StyleSheet.absoluteFill} facing="back" />
      <View style={styles.bar}>
        <IconButton icon="back" label="cancel" onPress={onCancel} size={48} bg="#fff" disabled={busy} testID="snap-cancel" />
        <IconButton icon="snap" label="take the photo" onPress={capture} size={76} bg="#fff" fg={c.ink} disabled={busy} testID="snap-shutter" />
        <View style={styles.spacer} />
      </View>
      {busy ? (
        <View style={styles.busy} testID="snap-busy">
          <Text style={styles.busyText}>Labeling…</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.ink },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, backgroundColor: c.bg },
  allow: { padding: 24, borderRadius: 999, backgroundColor: c.surface },
  cancelWhenNoPermission: {},
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingBottom: 40,
    paddingTop: 16,
  },
  spacer: { width: 48 },
  busy: { position: 'absolute', top: '50%', left: 0, right: 0, alignItems: 'center' },
  busyText: { color: '#fff', fontSize: 18, fontWeight: '700' },
});
