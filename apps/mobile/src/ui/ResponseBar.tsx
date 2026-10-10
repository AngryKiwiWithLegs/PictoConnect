import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import type { Response, Role } from '@briladder/core';
import { color as c, radius } from '../theme';
import { Icon, type IconName } from './Icon';

interface Props {
  /** Questions light up ✓ ✗; statements make 没懂 stand out. */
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
        const strong = b.value === 'lost' ? !isQuestion : isQuestion;
        return <ResponseButton key={b.value} {...b} strong={strong} pulse={last?.value === b.value ? last : null} onPress={() => onPress(b.value)} />;
      })}
    </View>
  );
}

function ResponseButton({
  value, icon, bg, fg, label, strong, pulse, onPress,
}: (typeof BUTTONS)[number] & { strong: boolean; pulse: unknown; onPress: () => void }) {
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!pulse) return;
    scale.setValue(1.12);
    Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: false }).start();
  }, [pulse, scale]);

  return (
    <Animated.View style={[styles.slot, { transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        testID={`respond-${value}`}
        onPress={onPress}
        style={({ pressed }) => [
          styles.button,
          strong ? { backgroundColor: bg } : { backgroundColor: c.surface, borderColor: bg, borderWidth: 3 },
          pressed && { opacity: 0.75 },
        ]}
      >
        <Icon name={icon} size={value === 'lost' ? 44 : 38} color={strong ? fg : bg === c.lost ? c.lostInk : bg} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  slot: { flex: 1 },
  button: { height: 68, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
