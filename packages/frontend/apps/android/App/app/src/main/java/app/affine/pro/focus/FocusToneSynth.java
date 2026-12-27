package app.affine.pro.focus;

import app.affine.pro.R;

import android.content.Context;
import android.net.Uri;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Atlas: renders the built-in alarm tones to cached mono 16-bit WAV files for MediaPlayer.
 *
 * The web app plays the same presets with Web Audio (tessera-module services/tonePresets.ts and
 * audioBase.ts); this is the native copy, used while the app is in the background or closed.
 * - chime / bell / sine / gong: the original Tauri-era synthesis, unchanged sample for sample.
 * - marimba / kalimba / bowl / sunrise / digital: note lists mirroring tonePresets.ts. Each file
 *   is padded with silence to the web alarm cadence, so a looping MediaPlayer repeats at the same
 *   rhythm as the web alarm.
 * The recorded melodies are not rendered, see melody(). Unknown presets fall back to the chime.
 */
final class FocusToneSynth {
    static final int SAMPLE_RATE = 22050;

    private static final int SINE = 0;
    private static final int TRIANGLE = 1;
    private static final int SQUARE = 2;

    /** One voice: start and length in seconds, gain relative to the loudest voice. */
    private static final class Note {
        final double freq, at, dur, gain, attack;
        final int wave;

        Note(double freq, double at, double dur, double gain, int wave, double attack) {
            this.freq = freq;
            this.at = at;
            this.dur = dur;
            this.gain = gain;
            this.wave = wave;
            this.attack = attack;
        }
    }

    private static final class NoteTone {
        final Note[] notes;
        final double lengthSec;
        /** Output peak after normalising, set so every tone has about the RMS of the old chime/bell (~0.1). */
        final double peak;

        NoteTone(Note[] notes, double lengthSec, double peak) {
            this.notes = notes;
            this.lengthSec = lengthSec;
            this.peak = peak;
        }
    }

    private FocusToneSynth() {
    }

    /** The sound of a recorded melody (melodies.ts). Null for every other preset. */
    static Uri melody(Context context, String preset) {
        int sound;
        switch (preset) {
            case "lightly": sound = R.raw.tone_lightly; break;
            case "miniature": sound = R.raw.tone_miniature; break;
            case "on_the_way": sound = R.raw.tone_on_the_way; break;
            case "gentle": sound = R.raw.tone_gentle; break;
            default: return null;
        }
        return Uri.parse("android.resource://" + context.getPackageName() + "/" + sound);
    }

    /** Cached WAV for the preset, rendering it on first use. Null if the file cannot be written. */
    static File ensurePresetWav(Context context, String preset) {
        String safe = preset != null ? preset : "chime";
        NoteTone tone = noteTone(safe);
        if (tone == null && !isLegacy(safe)) safe = "chime";
        File wav = new File(context.getCacheDir(), "tessera_tone_" + safe + "_v1.wav");
        if (wav.exists() && wav.length() > 44) return wav;
        short[] pcm = tone != null ? renderNotes(tone) : renderLegacy(safe);
        return writeWav(wav, pcm) ? wav : null;
    }

    private static boolean isLegacy(String preset) {
        return "chime".equals(preset) || "bell".equals(preset) || "sine".equals(preset) || "gong".equals(preset);
    }

    // ---- New presets (keep in step with tonePresets.ts) ---------------------------------------

    private static Note[] struck(double freq, double at, double dur, double overtone, double overtoneGain) {
        return new Note[]{
            new Note(freq, at, dur, 1.0, SINE, 0.005),
            new Note(freq * overtone, at, Math.min(0.18, dur), overtoneGain, SINE, 0.003),
        };
    }

    private static Note[] concat(Note[]... parts) {
        int n = 0;
        for (Note[] p : parts) n += p.length;
        Note[] out = new Note[n];
        int i = 0;
        for (Note[] p : parts) {
            System.arraycopy(p, 0, out, i, p.length);
            i += p.length;
        }
        return out;
    }

    private static NoteTone noteTone(String preset) {
        switch (preset) {
            case "marimba":
                return new NoteTone(concat(
                    struck(523.25, 0.0, 0.45, 4.0, 0.22),
                    struck(659.25, 0.15, 0.45, 4.0, 0.22),
                    struck(783.99, 0.30, 0.45, 4.0, 0.22),
                    struck(1046.5, 0.60, 0.70, 4.0, 0.18)), 1.8, 0.6);
            case "kalimba":
                return new NoteTone(concat(
                    struck(587.33, 0.0, 0.9, 5.4, 0.16),
                    struck(880.0, 0.18, 0.9, 5.4, 0.16),
                    struck(739.99, 0.36, 0.9, 5.4, 0.16),
                    struck(987.77, 0.62, 1.1, 5.4, 0.14)), 2.0, 0.55);
            case "bowl":
                return new NoteTone(new Note[]{
                    new Note(261.63, 0.0, 3.2, 1.0, SINE, 0.02),
                    // Slightly detuned twin: the slow beating that makes a bowl "sing".
                    new Note(262.7, 0.0, 3.2, 0.6, SINE, 0.02),
                    new Note(261.63 * 2.76, 0.0, 2.2, 0.45, SINE, 0.02),
                    new Note(261.63 * 5.4, 0.0, 1.2, 0.2, SINE, 0.02),
                }, 3.6, 0.8);
            case "sunrise": {
                double[] freqs = {392.0, 523.25, 659.25, 783.99, 1046.5};
                Note[] notes = new Note[freqs.length];
                for (int i = 0; i < freqs.length; i++) {
                    notes[i] = new Note(freqs[i], i * 0.22, 1.2, 0.5 + i * 0.125, TRIANGLE, 0.04);
                }
                return new NoteTone(notes, 2.6, 0.65);
            }
            case "digital": {
                double[] starts = {0.0, 0.18, 0.36, 0.54};
                Note[] notes = new Note[starts.length];
                for (int i = 0; i < starts.length; i++) {
                    notes[i] = new Note(1000.0, starts[i], 0.1, 1.0, SQUARE, 0.004);
                }
                return new NoteTone(notes, 1.5, 0.45);
            }
            default:
                return null;
        }
    }

    private static double wave(int type, double phase) {
        double s = Math.sin(phase);
        if (type == SQUARE) return s >= 0 ? 1.0 : -1.0;
        if (type == TRIANGLE) return (2.0 / Math.PI) * Math.asin(s);
        return s;
    }

    /** Same envelope as the web: linear attack, then exponential decay to silence at `dur`. */
    private static short[] renderNotes(NoteTone tone) {
        int total = (int) Math.ceil(tone.lengthSec * SAMPLE_RATE);
        double[] mix = new double[total];
        for (Note note : tone.notes) {
            int from = (int) Math.floor(note.at * SAMPLE_RATE);
            int to = Math.min(total, (int) Math.ceil((note.at + note.dur) * SAMPLE_RATE));
            for (int i = Math.max(0, from); i < to; i++) {
                double t = (double) i / SAMPLE_RATE - note.at;
                double env = t < note.attack
                    ? t / note.attack
                    : Math.pow(0.001, (t - note.attack) / Math.max(1e-6, note.dur - note.attack));
                mix[i] += note.gain * env * wave(note.wave, 2.0 * Math.PI * note.freq * t);
            }
        }
        double max = 1e-9;
        for (double v : mix) max = Math.max(max, Math.abs(v));
        short[] pcm = new short[total];
        double scale = tone.peak / max;
        for (int i = 0; i < total; i++) {
            pcm[i] = (short) Math.round(Math.max(-0.98, Math.min(0.98, mix[i] * scale)) * 32767.0);
        }
        return pcm;
    }

    // ---- Original presets (moved verbatim from FocusAlarmAudio) --------------------------------

    private static short[] renderLegacy(String preset) {
        double[] freqs;
        double noteDurSec;
        double stepSec;
        double tailSilenceSec;
        if ("bell".equals(preset)) {
            freqs = new double[]{880.0, 1318.5, 1760.0};
            noteDurSec = 0.65;
            stepSec = 0.08;
            tailSilenceSec = 0.85;
        } else if ("sine".equals(preset)) {
            freqs = new double[]{528.0, 660.0};
            noteDurSec = 0.75;
            stepSec = 0.14;
            tailSilenceSec = 0.75;
        } else if ("gong".equals(preset)) {
            freqs = new double[]{220.0, 330.0, 440.0};
            noteDurSec = 1.25;
            stepSec = 0.06;
            tailSilenceSec = 0.90;
        } else {
            preset = "chime";
            freqs = new double[]{523.25, 659.25, 783.99, 1046.5};
            noteDurSec = 0.45;
            stepSec = 0.095;
            tailSilenceSec = 0.95;
        }
        double totalSec = (freqs.length - 1) * stepSec + noteDurSec + tailSilenceSec;
        int totalSamples = (int) Math.ceil(totalSec * SAMPLE_RATE);
        short[] pcm = new short[totalSamples];
        boolean twoPartials = "chime".equals(preset) || "gong".equals(preset);
        for (int i = 0; i < totalSamples; i++) {
            double t = (double) i / SAMPLE_RATE;
            double sample = 0.0;
            for (int n = 0; n < freqs.length; n++) {
                double localT = t - n * stepSec;
                if (localT >= 0.0 && localT <= noteDurSec) {
                    double attack = Math.min(1.0, localT / 0.015);
                    double decay = Math.exp(-4.5 * (localT / noteDurSec));
                    double osc = twoPartials
                        ? (0.75 * Math.sin(2.0 * Math.PI * freqs[n] * localT)
                            + 0.25 * Math.sin(4.0 * Math.PI * freqs[n] * localT))
                        : Math.sin(2.0 * Math.PI * freqs[n] * localT);
                    sample += osc * attack * decay * 0.42;
                }
            }
            double clamped = Math.max(-0.98, Math.min(0.98, sample));
            pcm[i] = (short) Math.round(clamped * 32767.0);
        }
        return pcm;
    }

    private static boolean writeWav(File wavFile, short[] pcm) {
        ByteBuffer data = ByteBuffer.allocate(pcm.length * 2).order(ByteOrder.LITTLE_ENDIAN);
        for (short s : pcm) data.putShort(s);
        byte[] pcmBytes = data.array();
        try (FileOutputStream fos = new FileOutputStream(wavFile, false)) {
            int dataLen = pcmBytes.length;
            ByteBuffer header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN);
            header.put(new byte[]{'R', 'I', 'F', 'F'});
            header.putInt(36 + dataLen);
            header.put(new byte[]{'W', 'A', 'V', 'E'});
            header.put(new byte[]{'f', 'm', 't', ' '});
            header.putInt(16);
            header.putShort((short) 1);
            header.putShort((short) 1);
            header.putInt(SAMPLE_RATE);
            header.putInt(SAMPLE_RATE * 2);
            header.putShort((short) 2);
            header.putShort((short) 16);
            header.put(new byte[]{'d', 'a', 't', 'a'});
            header.putInt(dataLen);
            fos.write(header.array());
            fos.write(pcmBytes);
            fos.flush();
            return true;
        } catch (IOException ignored) {
            return false;
        }
    }
}
