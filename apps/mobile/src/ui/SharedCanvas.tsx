import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import type { Role, Stroke } from '@pictoconnect/core';
import { color as c, radius } from '../theme';
import { IconButton } from './IconButton';

interface Props {
  strokes: Stroke[];
  me: Role;
  onStroke: (points: number[]) => void;
  onUndo: () => void;
  onClear: () => void;
  expanded: boolean;
  onToggle: () => void;
  /** AI sketch recognition: omitted entirely in local (no-network) mode, same as the snap-photo feature. */
  onGuess?: () => void;
  guessing?: boolean;
}

const inkOf = (role: Role) => (role === 'tutor' ? c.tutorInk : c.learnerInk);

/**
 * The shared drawing board. Both people can draw at the same time;
 * the color says who drew. Points are stored normalized (0..1) so the drawing
 * looks the same on phones of any size. Tools: pen, undo, clear. Nothing else.
 */
export function SharedCanvas({ strokes, me, onStroke, onUndo, onClear, expanded, onToggle, onGuess, guessing }: Props) {
  const [size, setSize] = useState({ w: 1, h: 1 });
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const [live, setLive] = useState<number[]>([]);
  const liveRef = useRef<number[]>([]);
  const onStrokeRef = useRef(onStroke);
  onStrokeRef.current = onStroke;

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const { w, h } = sizeRef.current;
          liveRef.current = [clamp(e.nativeEvent.locationX / w), clamp(e.nativeEvent.locationY / h)];
          setLive(liveRef.current);
        },
        onPanResponderMove: (e) => {
          const { w, h } = sizeRef.current;
          const x = clamp(e.nativeEvent.locationX / w);
          const y = clamp(e.nativeEvent.locationY / h);
          const pts = liveRef.current;
          const lx = pts[pts.length - 2] ?? x;
          const ly = pts[pts.length - 1] ?? y;
          if (Math.hypot(x - lx, y - ly) < 0.006) return;
          liveRef.current = [...pts, x, y];
          setLive(liveRef.current);
        },
        onPanResponderRelease: () => finish(),
        onPanResponderTerminate: () => finish(),
      }),
    [],
  );

  function finish() {
    const pts = liveRef.current;
    liveRef.current = [];
    setLive([]);
    if (pts.length >= 4) onStrokeRef.current(pts.map((v) => Math.round(v * 1000) / 1000));
    else if (pts.length === 2) onStrokeRef.current([pts[0]!, pts[1]!, pts[0]! + 0.004, pts[1]! + 0.004]);
  }

  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width || 1, h: e.nativeEvent.layout.height || 1 });
  const toPoints = (pts: number[]) => {
    const out: string[] = [];
    for (let i = 0; i + 1 < pts.length; i += 2) out.push(`${pts[i]! * size.w},${pts[i + 1]! * size.h}`);
    return out.join(' ');
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.board} onLayout={onLayout} {...pan.panHandlers} testID="canvas">
        <Svg width={size.w} height={size.h} pointerEvents="none">
          {strokes.map((s) => (
            <Polyline key={s.strokeId} points={toPoints(s.points)} stroke={inkOf(s.from)} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          ))}
          {live.length >= 2 ? (
            <Polyline points={toPoints(live)} stroke={inkOf(me)} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          ) : null}
        </Svg>
      </View>
      <View style={styles.tools}>
        <IconButton icon={expanded ? 'collapse' : 'expand'} label={expanded ? 'smaller board' : 'bigger board'} onPress={onToggle} size={40} />
        <IconButton icon="undo" label="undo the last line" onPress={onUndo} size={40} testID="canvas-undo" />
        <IconButton icon="clear" label="clear the board" onPress={onClear} size={40} testID="canvas-clear" />
        {onGuess ? (
          <IconButton
            icon="guess"
            label="what might this be?"
            onPress={onGuess}
            size={40}
            bg={c.focusSoft}
            fg={c.focus}
            disabled={guessing || strokes.length === 0}
            testID="canvas-guess"
          />
        ) : null}
      </View>
    </View>
  );
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

const styles = StyleSheet.create({
  wrap: { flex: 1, flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  board: { flex: 1, backgroundColor: c.surface, borderRadius: radius.md, borderWidth: 1, borderColor: c.line, overflow: 'hidden' },
  tools: { justifyContent: 'flex-start', gap: 8 },
});
