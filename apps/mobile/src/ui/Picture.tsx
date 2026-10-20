import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Ellipse } from 'react-native-svg';
import type { Asset, Box, CircleTarget } from '@pictoconnect/core';
import { color as c, radius } from '../theme';
import { AssetImage } from './AssetImage';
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
  /**
   * A second concept the sentence is also about (the plan: "I like apples" shouldn't
   * show only an apple) — shown as a small badge over the top-left corner. Tapping
   * it swaps the main picture to this one, same as tapping its word would.
   */
  secondaryAsset?: Asset | null;
  onSecondaryPress?: () => void;
  /**
   * Manual circling (the plan's "differences between the two sides": the tutor side can also do "manual circling"): while true, a
   * drag on the picture draws a new circle target instead of tapping it —
   * for when neither the AI nor "Swap picture" lands on the right object.
   * Tutor-only; the learner's Picture never gets this prop.
   */
  circleMode?: boolean;
  onManualCircle?: (box: Box) => void;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function Picture({
  asset,
  circle,
  size,
  flash,
  asked,
  paused,
  waiting,
  onPress,
  onLongPress,
  corner,
  secondaryAsset,
  onSecondaryPress,
  circleMode,
  onManualCircle,
}: Props) {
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
  // Corner badges scale with the picture: the picture shrinks to fit the
  // space left over (see SessionView), and fixed-size badges would collide
  // with each other — and swallow the picture — once it got small.
  const badge = Math.round(Math.max(24, Math.min(48, size * 0.26)));

  const dragRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [dragBox, setDragBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const finishDrag = () => {
    const d = dragRef.current;
    dragRef.current = null;
    setDragBox(null);
    if (!d) return;
    const x = clamp01(Math.min(d.x0, d.x1));
    const y = clamp01(Math.min(d.y0, d.y1));
    const w = Math.max(0.05, Math.min(1 - x, Math.abs(d.x1 - d.x0)));
    const h = Math.max(0.05, Math.min(1 - y, Math.abs(d.y1 - d.y0)));
    onManualCircle?.({ x, y, w, h });
  };
  const pan = useMemo(
    () =>
      circleMode
        ? PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: () => true,
            onPanResponderGrant: (e) => {
              const x = clamp01(e.nativeEvent.locationX / size);
              const y = clamp01(e.nativeEvent.locationY / size);
              dragRef.current = { x0: x, y0: y, x1: x, y1: y };
              setDragBox(dragRef.current);
            },
            onPanResponderMove: (e) => {
              const x = clamp01(e.nativeEvent.locationX / size);
              const y = clamp01(e.nativeEvent.locationY / size);
              if (dragRef.current) dragRef.current = { ...dragRef.current, x1: x, y1: y };
              setDragBox(dragRef.current);
            },
            onPanResponderRelease: finishDrag,
            onPanResponderTerminate: finishDrag,
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [circleMode, size],
  );

  if (circleMode) {
    const d = dragBox;
    const dx = d ? Math.min(d.x0, d.x1) * size : 0;
    const dy = d ? Math.min(d.y0, d.y1) * size : 0;
    const dw = d ? Math.abs(d.x1 - d.x0) * size : 0;
    const dh = d ? Math.abs(d.y1 - d.y0) * size : 0;
    return (
      <View style={[styles.frame, styles.circleModeFrame, { width: size, height: size }]} testID="picture" {...pan!.panHandlers}>
        {asset?.svg || asset?.uri ? <AssetImage asset={asset} size={size * 0.86} /> : <Icon name="noPicture" size={size * 0.32} color={c.faint} strokeWidth={1.6} />}
        {d ? (
          <View
            pointerEvents="none"
            style={[styles.dragBox, { left: dx, top: dy, width: dw, height: dh, borderRadius: Math.max(dw, dh) / 2 }]}
          />
        ) : null}
        <View style={styles.circleModeHint} pointerEvents="none">
          <Icon name="point" size={16} color={c.focus} />
        </View>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={asset ? `picture: ${asset.label}` : 'no picture'}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.frame, { width: size, height: size }, pressed && { opacity: 0.85 }]}
      testID="picture"
    >
      {asset?.svg || asset?.uri ? (
        <AssetImage asset={asset} size={size * 0.86} />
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
        <View style={[styles.ask, { width: badge, height: badge, borderRadius: badge / 2 }]} testID="asked">
          <Icon name="ask" size={badge * 0.62} color="#fff" />
        </View>
      ) : null}
      {secondaryAsset && size >= 130 ? (
        <Pressable
          onPress={onSecondaryPress}
          disabled={!onSecondaryPress}
          style={({ pressed }) => [
            styles.secondaryBadge,
            { width: badge, height: badge, borderRadius: badge / 2 },
            pressed && onSecondaryPress && { opacity: 0.8 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`also: ${secondaryAsset.label}`}
          testID="secondary-asset"
        >
          <AssetImage asset={secondaryAsset} size="78%" />
        </Pressable>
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
  // Width/height/radius come from the scaled `badge` value at render time.
  ask: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: c.focus,
    alignItems: 'center',
    justifyContent: 'center',
  },
  corner: { position: 'absolute', right: 8, bottom: 8 },
  secondaryBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: c.surface,
    borderWidth: 2,
    borderColor: c.focus,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paused: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(29,33,37,0.45)', alignItems: 'center', justifyContent: 'center' },
  circleModeFrame: { borderColor: c.focus, borderWidth: 2, borderStyle: 'dashed' },
  dragBox: { position: 'absolute', borderWidth: 3, borderColor: c.focus, backgroundColor: 'rgba(123,63,228,0.14)' },
  circleModeHint: { position: 'absolute', top: 8, left: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: c.focusSoft, alignItems: 'center', justifyContent: 'center' },
});
