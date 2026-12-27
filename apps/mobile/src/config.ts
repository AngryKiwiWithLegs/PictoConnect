import Constants from 'expo-constants';
import { Platform } from 'react-native';

const PORT = 8787;

/**
 * Where the relay lives. During development it runs on the same computer as
 * the Expo dev server, so the host is taken from Expo; set
 * EXPO_PUBLIC_SERVER_URL to point at a deployed relay instead.
 */
export function serverUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_SERVER_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.hostname}:${PORT}`;
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host || 'localhost'}:${PORT}`;
}

/**
 * Whether this build has a relay to talk to at all. The downloadable app is
 * built without one, so it never asks for internet consent, never tries to
 * connect, and hides the buttons that only work through the relay.
 */
export function hasServer(): boolean {
  return !!process.env.EXPO_PUBLIC_SERVER_URL || __DEV__;
}

export function socketUrl(): string {
  return serverUrl().replace(/^http/, 'ws') + '/ws';
}
