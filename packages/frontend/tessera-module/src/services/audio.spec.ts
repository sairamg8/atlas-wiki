// @vitest-environment happy-dom
// Tones that come from a file: the recorded melodies and the user's own file.
import type { ToneSettings } from '@tessera/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AudioEngine } from './audio';

let audio: FakeAudio;
let playable = true;

class FakeAudio extends EventTarget {
  loop = false;
  volume = 1;
  currentTime = 0;
  paused = true;
  onended: (() => void) | null = null;

  constructor(public src: string) {
    super();
    audio = this;
  }
  play() {
    if (!playable) return Promise.reject(new Error('no supported source'));
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  playTo(sec: number) {
    this.currentTime = sec;
    this.dispatchEvent(new Event('timeupdate'));
  }
}

const tones = (preset: ToneSettings['preset']): ToneSettings => ({
  preset,
  customName: '',
  customDataUrl: preset === 'custom' ? 'data:audio/ogg;base64,AAAA' : null,
  overtimeNudge15m: false,
  alarmVolume: 100,
});

beforeEach(() => {
  playable = true;
  vi.stubGlobal('Audio', FakeAudio);
});
afterEach(() => {
  AudioEngine.stopCompletionAlarm();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('repeats a melody while the alarm rings', () => {
  AudioEngine.startCompletionAlarm(tones('lightly'));
  expect(audio.src).toMatch(/lightly/);
  expect(audio.loop).toBe(true);
  expect(audio.paused).toBe(false);
  audio.playTo(20);
  expect(audio.paused).toBe(false);
  const rang = audio;
  AudioEngine.stopCompletionAlarm();
  expect(rang.paused).toBe(true);
});

it('rings the chime when the melody cannot be played', async () => {
  playable = false;
  const synth = vi
    .spyOn(AudioEngine, 'playTonePreset')
    .mockImplementation(() => {});
  AudioEngine.startCompletionAlarm(tones('gentle'));
  await vi.waitFor(() => expect(synth).toHaveBeenCalled());
  expect(synth.mock.calls[0]![0]).toBe('chime');
});

it('fades a melody out after 5 seconds when it is only a short signal', () => {
  AudioEngine.playCompletionTone(tones('miniature'));
  const full = audio.volume;
  audio.playTo(3.9);
  expect(audio.volume).toBe(full);
  audio.playTo(4.5);
  expect(audio.volume).toBeCloseTo(full / 2);
  expect(audio.paused).toBe(false);
  audio.playTo(5.1);
  expect(audio.paused).toBe(true);
});

it("plays the user's own file to its end", () => {
  AudioEngine.playCompletionTone(tones('custom'));
  audio.playTo(5.1);
  expect(audio.paused).toBe(false);
});
