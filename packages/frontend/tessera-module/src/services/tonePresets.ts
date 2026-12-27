import type { TonePreset } from '@tessera/core';
import { MELODIES } from './melodies.ts';

/**
 * One oscillator voice of a synthesized tone. `at` and `dur` are seconds from
 * the tone's start; `gain` is relative to the preset's peak (1 = loudest).
 */
export interface ToneNote {
  freq: number;
  at: number;
  dur: number;
  gain: number;
  type?: OscillatorType;
  /** Seconds to reach full gain; a mallet is ~5 ms, a bowl ~20 ms. */
  attack?: number;
}

export interface SynthTone {
  label: string;
  /** Peak gain before the user's volume; tuned so every preset sounds equally loud. */
  peak: number;
  /** Gap between repeats while an alarm rings, in ms (longer than the tone). */
  cadenceMs: number;
  notes: ToneNote[];
}

/** A struck note: the fundamental plus a short, quieter overtone for the "knock". */
function struck(
  freq: number,
  at: number,
  dur: number,
  overtone: number,
  overtoneGain: number
): ToneNote[] {
  return [
    { freq, at, dur, gain: 1, attack: 0.005 },
    {
      freq: freq * overtone,
      at,
      dur: Math.min(0.18, dur),
      gain: overtoneGain,
      attack: 0.003,
    },
  ];
}

/**
 * Atlas: the extra built-in alarm tones (item 20). They are synthesized with
 * Web Audio; the recorded ones are in melodies.ts. The older
 * presets (chime, bell, sine, gong) keep their original code path in
 * audioBase.playTonePreset; custom audio files are unchanged.
 */
export const SYNTH_TONES: Partial<Record<TonePreset, SynthTone>> = {
  marimba: {
    label: 'Marimba',
    peak: 0.24,
    cadenceMs: 1800,
    notes: [
      ...struck(523.25, 0, 0.45, 4, 0.22),
      ...struck(659.25, 0.15, 0.45, 4, 0.22),
      ...struck(783.99, 0.3, 0.45, 4, 0.22),
      ...struck(1046.5, 0.6, 0.7, 4, 0.18),
    ],
  },
  kalimba: {
    label: 'Kalimba',
    peak: 0.22,
    cadenceMs: 2000,
    notes: [
      ...struck(587.33, 0, 0.9, 5.4, 0.16),
      ...struck(880, 0.18, 0.9, 5.4, 0.16),
      ...struck(739.99, 0.36, 0.9, 5.4, 0.16),
      ...struck(987.77, 0.62, 1.1, 5.4, 0.14),
    ],
  },
  bowl: {
    label: 'Singing Bowl',
    peak: 0.26,
    cadenceMs: 3600,
    notes: [
      { freq: 261.63, at: 0, dur: 3.2, gain: 1, attack: 0.02 },
      // Slightly detuned twin: the slow beating that makes a bowl "sing".
      { freq: 262.7, at: 0, dur: 3.2, gain: 0.6, attack: 0.02 },
      { freq: 261.63 * 2.76, at: 0, dur: 2.2, gain: 0.45, attack: 0.02 },
      { freq: 261.63 * 5.4, at: 0, dur: 1.2, gain: 0.2, attack: 0.02 },
    ],
  },
  sunrise: {
    label: 'Sunrise (gentle rise)',
    peak: 0.2,
    cadenceMs: 2600,
    notes: [392, 523.25, 659.25, 783.99, 1046.5].map((freq, idx) => ({
      freq,
      at: idx * 0.22,
      dur: 1.2,
      gain: 0.5 + idx * 0.125,
      type: 'triangle' as OscillatorType,
      attack: 0.04,
    })),
  },
  digital: {
    label: 'Digital Beep (urgent)',
    // Square waves are loud for their gain; keep the peak low.
    peak: 0.07,
    cadenceMs: 1500,
    notes: [0, 0.18, 0.36, 0.54].map(at => ({
      freq: 1000,
      at,
      dur: 0.1,
      gain: 1,
      type: 'square' as OscillatorType,
      attack: 0.004,
    })),
  },
};

/** Alarm repeat gap for any preset (the old presets keep their old cadence). */
export function toneCadenceMs(preset: TonePreset): number {
  const synth = SYNTH_TONES[preset];
  if (synth) return synth.cadenceMs;
  return preset === 'gong' ? 2400 : 1850;
}

/** Options for the tone pickers, in display order. */
export function builtInToneOptions(
  android: boolean
): Array<{ value: TonePreset; label: string }> {
  return [
    { value: 'chime', label: 'Warm Chime (Default)' },
    { value: 'bell', label: 'Crystal Bell' },
    { value: 'sine', label: '528 Hz Pure Sine' },
    { value: 'gong', label: 'Zen Gong' },
    ...Object.entries({ ...SYNTH_TONES, ...MELODIES }).map(([value, tone]) => ({
      value: value as TonePreset,
      label: tone!.label,
    })),
    ...(android
      ? [{ value: 'system' as TonePreset, label: 'Device Default Alarm' }]
      : []),
    { value: 'custom', label: 'Custom Audio File' },
  ];
}
