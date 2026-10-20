import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import type { Response } from '@pictoconnect/core';

// Every action answers with sound, motion or vibration, never with text alone.

const SOURCES: Record<Response, number> = {
  yes: require('../assets/sounds/yes.wav'),
  no: require('../assets/sounds/no.wav'),
  lost: require('../assets/sounds/lost.wav'),
};
const players: Partial<Record<Response, AudioPlayer>> = {};

export function playResponse(kind: Response) {
  try {
    const player = (players[kind] ??= createAudioPlayer(SOURCES[kind]));
    void player.seekTo(0);
    player.play();
  } catch {
    // No audio output: vibration and color still carry the meaning.
  }
}

export function speak(text: string, slow = false) {
  if (!text.trim()) return;
  try {
    void Speech.stop();
    Speech.speak(text, { language: 'en-US', rate: slow ? 0.55 : 0.9 });
  } catch {
    // Text-to-speech unavailable on this device.
  }
}

/**
 * The informed-consent approach (the plan: "consent relies on spoken explanation plus pictures"): reads several short pieces
 * of text aloud one after another — e.g. ConsentGate's "play all" button —
 * so a tutor or interpreter without expo-speech's own queuing can still get
 * one continuous read-through instead of each piece cutting the last one
 * off (plain speak() stops whatever was already talking).
 */
export function speakSequence(texts: string[], slow = false) {
  const queue = texts.filter((t) => t.trim());
  if (!queue.length) return;
  try {
    void Speech.stop();
    const next = (i: number) => {
      if (i >= queue.length) return;
      Speech.speak(queue[i]!, { language: 'en-US', rate: slow ? 0.55 : 0.9, onDone: () => next(i + 1) });
    };
    next(0);
  } catch {
    // Text-to-speech unavailable on this device.
  }
}

export function buzz(kind: 'tap' | Response) {
  if (Platform.OS === 'web') return;
  const run =
    kind === 'tap'
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      : kind === 'yes'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        : kind === 'no'
          ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
          : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  run.catch(() => {});
}
