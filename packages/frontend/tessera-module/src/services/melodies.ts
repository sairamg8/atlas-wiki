import type { TonePreset } from '@tessera/core';

/** Recorded melodies of 27 to 60 seconds. Authors and licences: assets/tones/README.md. */
export const MELODIES: Partial<
  Record<TonePreset, { label: string; url: string }>
> = {
  lightly: {
    label: 'Lightly (melody)',
    url: new URL('../assets/tones/lightly.ogg', import.meta.url).href,
  },
  miniature: {
    label: 'Miniature (melody)',
    url: new URL('../assets/tones/miniature.ogg', import.meta.url).href,
  },
  on_the_way: {
    label: 'On The Way (melody)',
    url: new URL('../assets/tones/on_the_way.ogg', import.meta.url).href,
  },
  gentle: {
    label: 'Gentle (melody by Derek Lin)',
    url: new URL('../assets/tones/gentle.ogg', import.meta.url).href,
  },
};

/** The sound file of a preset, or null when it is synthesized. */
export function toneFile(
  preset: TonePreset,
  customDataUrl: string | null
): string | null {
  return preset === 'custom' ? customDataUrl : (MELODIES[preset]?.url ?? null);
}

/** A melody lasts up to a minute. As a short signal it fades out after `sec` seconds. */
export function fadeOutAfter(audio: HTMLAudioElement, sec: number): void {
  const volume = audio.volume;
  audio.addEventListener('timeupdate', () => {
    const left = sec - audio.currentTime;
    if (left <= 0) audio.pause();
    else if (left < 1) audio.volume = volume * left;
  });
}
