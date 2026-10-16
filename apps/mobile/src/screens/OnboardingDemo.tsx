import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color as c, radius } from '../theme';
import { Icon } from '../ui/Icon';

/**
 * Wordless demo animation for first use (the plan: "first use has no text tutorial; the tutor walks through it once
 * plus a short wordless demo animation"): three silent, looping scenes showing the three
 * things every session needs — tap a picture to hear it, tap ✓ ✗ Didn't get it to
 * respond, draw on the shared board — meant to be watched with the tutor
 * sitting beside the learner, not read alone. No words anywhere on this
 * screen, on purpose. Tap anywhere to move on; tapping past the last scene
 * finishes it for good.
 */
const STEPS = 3;

export function OnboardingDemo({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);

  const advance = () => {
    if (step + 1 >= STEPS) onDone();
    else setStep(step + 1);
  };

  return (
    <SafeAreaView style={styles.screen}>
      <Pressable style={styles.stage} onPress={advance} testID="onboarding-stage">
        {step === 0 ? <TapPictureScene /> : step === 1 ? <RespondScene /> : <DrawScene />}
      </Pressable>
      <View style={styles.dots}>
        {Array.from({ length: STEPS }).map((_, i) => (
          <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
        ))}
      </View>
    </SafeAreaView>
  );
}

/** Scene 1: tap the picture, a sound pulses out. */
function TapPictureScene() {
  const finger = useLoop();
  const pulse = useLoop(600);
  return (
    <View style={styles.sceneCenter}>
      <View style={styles.pictureMock}>
        <Icon name="cards" size={56} color={c.faint} strokeWidth={1.6} />
        <Animated.View style={[styles.soundRing, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }] }]} />
        <Icon name="speaker" size={22} color={c.focus} />
      </View>
      <Animated.View
        style={[
          styles.fingerWrap,
          { transform: [{ translateY: finger.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }], opacity: finger.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 1] }) },
        ]}
      >
        <Icon name="point" size={40} color={c.ink} />
      </Animated.View>
    </View>
  );
}

/** Scene 2: tap ✓ ✗ Didn't get it, each one pulses as the finger visits it. */
function RespondScene() {
  const t = useLoop(1400);
  const fingerX = t.interpolate({ inputRange: [0, 0.33, 0.5, 0.83, 1], outputRange: [-90, -90, 0, 90, 90] });
  const yesPulse = t.interpolate({ inputRange: [0, 0.2, 0.4, 1], outputRange: [1, 1.25, 1, 1] });
  const lostPulse = t.interpolate({ inputRange: [0, 0.4, 0.6, 0.8, 1], outputRange: [1, 1, 1.25, 1, 1] });
  const noPulse = t.interpolate({ inputRange: [0, 0.7, 0.9, 1], outputRange: [1, 1, 1.25, 1] });
  return (
    <View style={styles.sceneCenter}>
      <View style={styles.respondRow}>
        <Animated.View style={[styles.respondBtn, { backgroundColor: c.yes, transform: [{ scale: yesPulse }] }]}>
          <Icon name="yes" size={30} color="#fff" />
        </Animated.View>
        <Animated.View style={[styles.respondBtn, { backgroundColor: c.lost, transform: [{ scale: lostPulse }] }]}>
          <Icon name="lost" size={30} color={c.lostInk} />
        </Animated.View>
        <Animated.View style={[styles.respondBtn, { backgroundColor: c.no, transform: [{ scale: noPulse }] }]}>
          <Icon name="no" size={30} color="#fff" />
        </Animated.View>
      </View>
      <Animated.View style={[styles.fingerWrap, styles.fingerOverlay, { transform: [{ translateX: fingerX }] }]}>
        <Icon name="point" size={40} color={c.ink} />
      </Animated.View>
    </View>
  );
}

/** Scene 3: a line draws itself across a board, finger trailing it. */
function DrawScene() {
  const t = useLoop(1600);
  const x = t.interpolate({ inputRange: [0, 1], outputRange: [-80, 80] });
  const width = t.interpolate({ inputRange: [0, 1], outputRange: [4, 160] });
  return (
    <View style={styles.sceneCenter}>
      <View style={styles.boardMock}>
        <Animated.View style={[styles.boardLine, { width }]} />
      </View>
      <Animated.View style={[styles.fingerWrap, styles.fingerOverlay, { top: 150, transform: [{ translateX: x }] }]}>
        <Icon name="point" size={40} color={c.ink} />
      </Animated.View>
    </View>
  );
}

function useLoop(durationMs = 1000) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    const anim = Animated.loop(Animated.timing(v, { toValue: 1, duration: durationMs, useNativeDriver: false }));
    anim.start();
    return () => anim.stop();
  }, [v, durationMs]);
  return v;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sceneCenter: { alignItems: 'center', justifyContent: 'center', gap: 28, width: '100%' },
  pictureMock: {
    width: 180,
    height: 180,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.line,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  soundRing: { position: 'absolute', width: 60, height: 60, borderRadius: 30, borderWidth: 3, borderColor: c.focus, top: '62%' },
  fingerWrap: { marginTop: 4 },
  fingerOverlay: { position: 'absolute' },
  respondRow: { flexDirection: 'row', gap: 20 },
  respondBtn: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  boardMock: { width: 220, height: 140, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  boardLine: { height: 5, borderRadius: 3, backgroundColor: c.focus },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingBottom: 32 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.line },
  dotActive: { backgroundColor: c.focus, width: 20 },
});
