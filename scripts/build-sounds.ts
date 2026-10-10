// Generates the three response sounds (✓ ✗ Didn't get it) as small WAV files, so they
// sound the same on every phone and need no recorded or licensed audio.
//   ✓  bright, rising     ✗  short and low, not punishing     Didn't get it  soft questioning glide
// Run: npx tsx scripts/build-sounds.ts

import { mkdirSync, writeFileSync } from 'node:fs';

const RATE = 22050;

/** A tone that glides from f0 to f1 Hz, with soft attack and release. */
function tone(f0: number, f1: number, ms: number, gain: number): number[] {
  const n = Math.round((RATE * ms) / 1000);
  const out: number[] = [];
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    phase += (2 * Math.PI * (f0 + (f1 - f0) * t)) / RATE;
    const env = Math.min(1, i / (RATE * 0.008)) * Math.min(1, (n - i) / (RATE * 0.04));
    out.push(gain * env * (0.85 * Math.sin(phase) + 0.15 * Math.sin(2 * phase)));
  }
  return out;
}

const silence = (ms: number) => new Array<number>(Math.round((RATE * ms) / 1000)).fill(0);

function wav(samples: number[]): Buffer {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const sounds: Record<string, number[]> = {
  yes: [...tone(784, 784, 70, 0.5), ...silence(15), ...tone(1175, 1175, 120, 0.5)],
  no: tone(262, 233, 160, 0.45),
  lost: tone(440, 587, 260, 0.35),
};

const dir = new URL('../apps/mobile/assets/sounds/', import.meta.url);
mkdirSync(dir, { recursive: true });
for (const [name, samples] of Object.entries(sounds)) {
  writeFileSync(new URL(`${name}.wav`, dir), wav(samples));
  console.log(`${name}.wav  ${samples.length} samples`);
}
