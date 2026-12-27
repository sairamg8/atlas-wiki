import type { TonePreset, ToneSettings } from '@tessera/core';
import { playPopVoice, scheduleVoices, stopVoices } from './audioVoices';
import { fadeOutAfter, toneFile } from './melodies';
import { SYNTH_TONES, type ToneNote } from './tonePresets';

export interface AlarmStateSnapshot {
  ringing: boolean;
  remainingSec: number;
}

export class SoundEngineBase {
  protected ctx: AudioContext | null = null;
  protected ambientNodes: {
    noise: AudioBufferSourceNode;
    filter: BiquadFilterNode;
    gain: GainNode;
    drone: OscillatorNode;
    droneGain: GainNode;
  } | null = null;
  protected unlockBound = false;
  protected alarmLoopTimer: number | null = null;
  protected alarmCountdownTimer: number | null = null;
  protected alarmCustomAudio: HTMLAudioElement | null = null;
  protected previewAudio: HTMLAudioElement | null = null;
  protected previewOscillators = new Set<OscillatorNode>();
  protected alarmOscillators = new Set<OscillatorNode>();
  protected previewGen = 0;
  protected alarmGen = 0;
  protected alarmRinging = false;
  protected alarmEndsAtMs = 0;
  protected activeAlarmVolume = 0.85;
  protected alarmListeners = new Set<(state: AlarmStateSnapshot) => void>();
  sfxEnabled = true;
  ambientEnabled = false;

  constructor() {
    if (typeof window !== 'undefined' && !this.unlockBound) {
      this.unlockBound = true;
      const unlock = () => {
        const ctx = this.ensureCtx();
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }
  }

  protected ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  stopPreview(): void {
    this.previewGen += 1;
    if (this.previewAudio) {
      try {
        this.previewAudio.pause();
        this.previewAudio.currentTime = 0;
        this.previewAudio.src = '';
      } catch {
        // Ignore preview stop errors
      }
      this.previewAudio = null;
    }
    stopVoices(this.previewOscillators);
  }

  protected playToneSequence(
    type: OscillatorType,
    freqs: number[],
    duration: number,
    peakGain: number,
    stepSec: number,
    isAlarm = false,
    expectedGen?: number
  ): void {
    const notes = freqs.map((freq, idx) => ({
      freq,
      at: idx * stepSec,
      dur: duration,
      gain: 1,
      type,
    }));
    this.playNotes(notes, peakGain, isAlarm, expectedGen);
  }

  /** Schedules oscillator voices (audioVoices.ts) while this sound is still wanted. */
  protected playNotes(
    notes: ToneNote[],
    peakGain: number,
    isAlarm = false,
    expectedGen?: number
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const targetGen =
      expectedGen ?? (isAlarm ? this.alarmGen : this.previewGen);
    const isStillValid = () =>
      isAlarm
        ? this.alarmRinging && this.alarmGen === targetGen
        : this.previewGen === targetGen;

    const queuedAt = Date.now();
    const trigger = () => {
      if (!isStillValid() || ctx.state !== 'running') return;
      if (!isAlarm && Date.now() - queuedAt > 1500) return;
      scheduleVoices(
        ctx,
        notes,
        peakGain,
        isAlarm ? this.alarmOscillators : this.previewOscillators
      );
    };
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(trigger)
        .catch(() => {});
    } else {
      trigger();
    }
  }

  protected notifyAlarmListeners(): void {
    const snapshot = this.getAlarmState();
    this.alarmListeners.forEach(listener => {
      try {
        listener(snapshot);
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  isAlarmRinging(): boolean {
    return this.alarmRinging;
  }

  getAlarmState(): AlarmStateSnapshot {
    if (!this.alarmRinging) return { ringing: false, remainingSec: 0 };
    const remainingSec = Math.max(
      0,
      Math.ceil((this.alarmEndsAtMs - Date.now()) / 1000)
    );
    return { ringing: remainingSec > 0, remainingSec };
  }

  subscribeAlarmState(
    listener: (state: AlarmStateSnapshot) => void
  ): () => void {
    this.alarmListeners.add(listener);
    listener(this.getAlarmState());
    return () => {
      this.alarmListeners.delete(listener);
    };
  }

  playPop(freq = 540, duration = 0.06): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running') return;
    playPopVoice(ctx, freq, duration);
  }

  protected resolveAlarmVolume(settings?: ToneSettings): number {
    const raw = settings?.alarmVolume;
    const pct =
      typeof raw === 'number' && Number.isFinite(raw)
        ? Math.max(0, Math.min(100, raw))
        : 85;
    return pct / 100;
  }

  playChime(gainScale = 1, isAlarm = false, expectedGen?: number): void {
    if (!this.sfxEnabled || gainScale <= 0) return;
    this.playToneSequence(
      'triangle',
      [523.25, 659.25, 783.99, 1046.5],
      0.42,
      Math.max(0.002, 0.14 * gainScale),
      0.085,
      isAlarm,
      expectedGen
    );
  }

  playTonePreset(
    preset: TonePreset = 'chime',
    customDataUrl: string | null = null,
    gainScale = 1,
    volume = 0.85,
    isAlarm = false,
    expectedGen?: number
  ): void {
    if (!this.sfxEnabled) return;
    const safeVol = Math.max(
      0,
      Math.min(1, Number.isFinite(volume) ? volume : 0.85)
    );
    if (safeVol <= 0) return;
    const scaledGain = gainScale * safeVol;

    if (!isAlarm) {
      this.stopPreview();
    }
    const gen = expectedGen ?? (isAlarm ? this.alarmGen : this.previewGen);

    const file = toneFile(preset, customDataUrl);
    if (file) {
      try {
        const audio = new Audio(file);
        audio.volume = Math.max(0, Math.min(1, 0.95 * safeVol));
        if (!isAlarm) {
          this.previewAudio = audio;
          if (preset !== 'custom') fadeOutAfter(audio, 5);
          audio.onended = () => {
            if (this.previewAudio === audio) this.previewAudio = null;
          };
        }
        audio.play().catch(() => {
          if (!isAlarm && this.previewAudio === audio) {
            this.previewAudio = null;
          }
          if (
            (isAlarm && this.alarmRinging && this.alarmGen === gen) ||
            (!isAlarm && this.previewGen === gen)
          ) {
            this.playChime(scaledGain, isAlarm, gen);
          }
        });
        return;
      } catch {
        this.playChime(scaledGain, isAlarm, gen);
        return;
      }
    }
    const synth = SYNTH_TONES[preset];
    if (synth) {
      this.playNotes(synth.notes, synth.peak * scaledGain, isAlarm, gen);
      return;
    }
    if (preset === 'bell')
      this.playToneSequence(
        'sine',
        [880, 1318.5, 1760],
        0.65,
        Math.max(0.002, 0.18 * scaledGain),
        0.07,
        isAlarm,
        gen
      );
    else if (preset === 'sine')
      this.playToneSequence(
        'sine',
        [528, 660],
        0.75,
        Math.max(0.002, 0.2 * scaledGain),
        0.12,
        isAlarm,
        gen
      );
    else if (preset === 'gong')
      this.playToneSequence(
        'triangle',
        [220, 330, 440],
        1.2,
        Math.max(0.002, 0.22 * scaledGain),
        0.05,
        isAlarm,
        gen
      );
    else this.playChime(scaledGain, isAlarm, gen);
  }

  playCompletionTone(settings?: ToneSettings): void {
    const vol = this.resolveAlarmVolume(settings);
    this.playTonePreset(
      settings?.preset ?? 'chime',
      settings?.customDataUrl ?? null,
      1.2,
      vol,
      false
    );
  }
}
