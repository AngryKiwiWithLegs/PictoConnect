import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Ellipse, SvgXml } from 'react-native-svg';
import type { Asset, CircleTarget } from '@briladder/core';
import { color as c, radius } from '../theme';
import { Icon } from './Icon';

interface Props {
  asset: Asset | null;
  circle: CircleTarget | null;
  size: number;
  /** Changes whenever someone taps: the circle lights up on both phones. */
  flash: unknown;
  asked: boolean;
  paused: boolean;
  /** Nothing said yet (vs. said, but no picture fits). */
  waiting: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Small control in the bottom-right corner (the learner's "?"). */
  corner?: ReactNode;
}

export function Picture({ asset, circle, size, flash, asked, paused, waiting, onPress, onLongPress, corner }: Props) {
  const glow = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    glow.setValue(1);
    Animated.timing(glow, { toValue: 0, duration: 900, useNativeDriver: false }).start();
  }, [flash, glow]);

  // A new picture starts without glow. Without this, a glow interrupted by a
  // picture change (its view unmounts mid-animation) would stay frozen on.
  const assetId = asset?.id;
  useEffect(() => {
    glow.stopAnimation();
    glow.setValue(0);
  }, [assetId, glow]);

  const box = circle?.box;
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={asset ? `picture: ${asset.label}` : 'no picture'}
      onPress={onPress}
      onLongPress={onLongPress}
      style={[styles.frame, { width: size, height: size }]}
      testID="picture"
    >
      {asset?.svg ? (
        <SvgXml xml={asset.svg} width={size * 0.86} height={size * 0.86} />
      ) : (
        <Icon name={waiting ? 'speaker' : 'noPicture'} size={size * 0.32} color={c.faint} strokeWidth={1.6} />
      )}
      {asset && box ? (
        <Svg style={StyleSheet.absoluteFill} width={size} height={size} pointerEvents="none">
          <Ellipse
            cx={(box.x + box.w / 2) * size}
            cy={(box.y + box.h / 2) * size}
            rx={(box.w / 2) * size}
            ry={(box.h / 2) * size}
            stroke={c.focus}
            strokeWidth={4}
            fill="none"
            opacity={0.9}
          />
        </Svg>
      ) : null}
      {asset && box ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.glow,
            {
              left: box.x * size - 6,
              top: box.y * size - 6,
              width: box.w * size + 12,
              height: box.h * size + 12,
              borderRadius: (Math.max(box.w, box.h) * size) / 2 + 6,
              opacity: glow,
              transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }],
            },
          ]}
        />
      ) : null}
      {asked ? (
        <View style={styles.ask} testID="asked">
          <Icon name="ask" size={30} color="#fff" />
        </View>
      ) : null}
      {corner ? <View style={styles.corner}>{corner}</View> : null}
      {paused ? (
        <View style={styles.paused}>
          <Icon name="pause" size={44} color="#fff" />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: c.line,
    overflow: 'hidden',
  },
  glow: { position: 'absolute', borderWidth: 8, borderColor: c.focus, backgroundColor: 'rgba(123,63,228,0.10)' },
  ask: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: c.focus,
    alignItems: 'center',
    justifyContent: 'center',
  },
  corner: { position: 'absolute', right: 8, bottom: 8 },
  paused: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(29,33,37,0.45)', alignItems: 'center', justifyContent: 'center' },
});
