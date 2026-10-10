import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { color as c } from '../theme';
import { Icon, type IconName } from './Icon';

interface Props {
  icon: IconName;
  /** For screen readers and the tutor; learners never need to read it. */
  label: string;
  onPress?: () => void;
  onLongPress?: () => void;
  size?: number;
  bg?: string;
  fg?: string;
  disabled?: boolean;
  badge?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function IconButton({ icon, label, onPress, onLongPress, size = 44, bg = c.surface, fg = c.ink, disabled, badge, style, testID }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [
        styles.btn,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, opacity: disabled ? 0.35 : pressed ? 0.7 : 1 },
        style,
      ]}
    >
      <Icon name={icon} size={size * 0.56} color={fg} />
      {badge ? <View style={styles.badge}>{badge}</View> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -4 },
});
