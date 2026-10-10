import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color as c, radius } from '../theme';
import { Icon } from '../ui/Icon';
import { IconButton } from '../ui/IconButton';

interface Props {
  onJoin: (room: string) => void;
  onBack: () => void;
}

/** Join the tutor's room: scan the QR code, or tap the four digits. No words needed. */
export function Join({ onJoin, onBack }: Props) {
  const [digits, setDigits] = useState('');
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(Platform.OS !== 'web');

  const press = (d: string) => {
    const next = (digits + d).slice(0, 4);
    setDigits(next);
    if (next.length === 4) onJoin(next);
  };

  const canScan = Platform.OS !== 'web' && scanning;
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <IconButton icon="back" label="back" onPress={onBack} size={48} />
      </View>
      {canScan ? (
        <View style={styles.cameraBox}>
          {permission?.granted ? (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                const m = /^briladder:(\d{4})$/.exec(data);
                if (m) {
                  setScanning(false);
                  onJoin(m[1]!);
                }
              }}
            />
          ) : (
            <Pressable style={styles.allow} onPress={requestPermission} accessibilityLabel="allow camera">
              <Icon name="scan" size={72} color={c.ink} />
            </Pressable>
          )}
        </View>
      ) : null}
      <View style={styles.slots} testID="code-slots">
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.slot, digits[i] !== undefined && styles.slotFilled]}>
            <Text style={styles.slotText}>{digits[i] ?? ''}</Text>
          </View>
        ))}
      </View>
      <View style={styles.pad}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'].map((k, i) =>
          k === '' ? (
            <View key={i} style={styles.key} />
          ) : (
            <Pressable
              key={i}
              onPress={() => (k === '<' ? setDigits(digits.slice(0, -1)) : press(k))}
              style={({ pressed }) => [styles.key, styles.keyBtn, pressed && { opacity: 0.6 }]}
              accessibilityLabel={k === '<' ? 'delete' : k}
              testID={`key-${k === '<' ? 'del' : k}`}
            >
              {k === '<' ? <Icon name="back" size={28} /> : <Text style={styles.keyText}>{k}</Text>}
            </Pressable>
          ),
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  top: { padding: 16 },
  cameraBox: { height: 220, marginHorizontal: 24, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  allow: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  slots: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginVertical: 20 },
  slot: { width: 56, height: 68, borderRadius: radius.md, borderWidth: 2, borderColor: c.line, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  slotFilled: { borderColor: c.focus },
  slotText: { fontSize: 34, fontWeight: '800', color: c.ink },
  pad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', paddingHorizontal: 32, gap: 12, maxWidth: 380, alignSelf: 'center' },
  key: { width: 88, height: 64 },
  keyBtn: { borderRadius: radius.md, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 30, fontWeight: '600', color: c.ink },
});
