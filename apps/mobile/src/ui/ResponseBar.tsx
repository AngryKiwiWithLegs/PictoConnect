import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import type { Response, Role } from '@pictoconnect/core';
import { color as c, radius } from '../theme';
import { Icon, type IconName } from './Icon';

interface Props {
  /** Questions emphasize ✓ ✗; statements emphasize Didn't get it — both styles stay clearly colored either way. */
  isQuestion: boolean;
  last: { value: Response; from: Role } | null;
  onPress: (value: Response) => void;
}

// ✓ and ✗ are opposites, so they sit at the two ends; Didn't get it sits in the middle.
const BUTTONS: { value: Response; icon: IconName; bg: string; fg: string; label: string }[] = [
  { value: 'yes', icon: 'yes', bg: c.yes, fg: '#fff', label: 'yes' },
  { value: 'lost', icon: 'lost', bg: c.lost, fg: c.lostInk, label: 'I do not understand' },
  { value: 'no', icon: 'no', bg: c.no, fg: '#fff', label: 'no' },
];

export function ResponseBar({ isQuestion, last, onPress }: Props) {
  return (
    <View style={styles.bar}>
      {BUTTONS.map((b) => {
        const emphasized = b.value === 'lost' ? !isQuestion : isQuestion;
        return (
          <ResponseButton key={b.value} {...b} emphasized={emphasized} pulse={last?.value === b.value ? last : null} onPress={() => onPress(b.value)} />
        );
      })}
    </View>
  );
}

function ResponseButton({
  value, icon, bg, fg, label, emphasized, pulse, onPress,
}: (typeof BUTTONS)[number] & { emphasized: boolean; pulse: unknown; onPress: () => void }) {
  // Always solid-colored (every button always clearly looks like "a green
  // button", "a red button" ...) — the old pale-outline-until-relevant look
  // read as broken/unresponsive. `emphasized` now only adds a white ring and
  // a bit of lift, never changes whether the button has real color.
  const scale = useRef(new Animated.Value(1)).current;
  const ring = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!pulse) return;
    scale.setValue(1.2);
    ring.setValue(1);
    Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: false }).start();
    Animated.timing(ring, { toValue: 0, duration: 550, useNativeDriver: false }).start();
  }, [pulse, scale, ring]);

  return (
    <View style={styles.slot}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.confirmRing,
          { opacity: ring, transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) }] },
        ]}
      />
      {/* Full width here too: without it the slot shrink-wraps this view and the
          button's own width: '100%' collapses to the size of its icon. */}
      <Animated.View style={{ width: '100%', transform: [{ scale }] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          testID={`respond-${value}`}
          onPress={onPress}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: bg },
            emphasized && styles.emphasized,
            pressed && styles.pressed,
          ]}
        >
          <Icon name={icon} size={value === 'lost' ? 42 : 36} color={fg} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  button: {
    width: '100%',
    height: 68,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'transparent',
  },
  emphasized: {
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  pressed: { opacity: 0.82, transform: [{ scale: 0.95 }] },
  confirmRing: { position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderRadius: radius.md + 4, borderWidth: 4, borderColor: '#fff' },
});
