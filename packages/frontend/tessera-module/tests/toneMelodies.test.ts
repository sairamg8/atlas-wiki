import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MELODIES } from '../src/services/melodies.ts';
import { builtInToneOptions } from '../src/services/tonePresets.ts';

const RAW = '../../apps/android/App/app/src/main/res/raw/';

test('every melody has its file, and Android has the same one', () => {
  assert.deepEqual(Object.keys(MELODIES), [
    'lightly',
    'miniature',
    'on_the_way',
    'gentle',
  ]);
  for (const [name, melody] of Object.entries(MELODIES)) {
    const web = fs.readFileSync(new URL(melody.url));
    const android = fs.readFileSync(
      new URL(`${RAW}tone_${name}.ogg`, import.meta.url)
    );
    assert.equal(web.toString('latin1', 0, 4), 'OggS');
    assert.ok(web.equals(android), `${name}: the two copies differ`);
  }
});

test('the tone list keeps the present tones and adds the melodies', () => {
  assert.deepEqual(
    builtInToneOptions(false).map(option => option.value),
    [
      ...['chime', 'bell', 'sine', 'gong'],
      ...['marimba', 'kalimba', 'bowl', 'sunrise', 'digital'],
      ...['lightly', 'miniature', 'on_the_way', 'gentle'],
      'custom',
    ]
  );
});
