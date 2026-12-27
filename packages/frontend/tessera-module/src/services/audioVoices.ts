import type { ToneNote } from './tonePresets';

/**
 * Raw Web Audio node work for SoundEngineBase: oscillator voices with their
 * envelopes, stopping a set of live voices, and the short UI "pop".
 */

/** Start one oscillator per note now; each gets its own envelope (attack, then exponential decay). */
export function scheduleVoices(
  ctx: AudioContext,
  notes: ToneNote[],
  peakGain: number,
  live: Set<OscillatorNode>
): void {
  const start = ctx.currentTime;
  notes.forEach(note => {
    const now = start + note.at;
    const peak = Math.max(0.002, peakGain * note.gain);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = note.type ?? 'sine';
    osc.frequency.setValueAtTime(note.freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + (note.attack ?? 0.015));
    gain.gain.exponentialRampToValueAtTime(0.001, now + note.dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    live.add(osc);
    osc.onended = () => {
      live.delete(osc);
    };
    osc.start(now);
    osc.stop(now + note.dur + 0.03);
  });
}

/** Stop and disconnect every voice in `live`, then forget them. */
export function stopVoices(live: Set<OscillatorNode>): void {
  if (live.size === 0) return;
  for (const osc of live) {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // Ignore oscillator stop errors
    }
  }
  live.clear();
}

/** A short rising sine blip for UI feedback. */
export function playPopVoice(
  ctx: AudioContext,
  freq: number,
  duration: number
): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.32, now + duration);
  gain.gain.setValueAtTime(0.055, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}
