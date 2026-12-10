import { existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const RATE = 16_000;

/**
 * A second of steady, voice-pitched tone as a WAV file, for Chrome to play into its stand-in microphone.
 * Chrome's own stand-in is too quiet for LiveKit to count anyone as talking. Chrome loops the file.
 */
export function fakeVoiceFile(): string {
  const file = path.join(tmpdir(), 'meetsphere-fake-voice.wav');
  if (existsSync(file)) return file;
  const samples = RATE;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const t = i / RATE;
    const value = 0.55 * Math.sin(2 * Math.PI * 180 * t) + 0.25 * Math.sin(2 * Math.PI * 360 * t);
    wav.writeInt16LE(Math.round(value * 32_767), 44 + i * 2);
  }
  writeFileSync(file, wav);
  return file;
}
