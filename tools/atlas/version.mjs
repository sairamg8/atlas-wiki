import { readFileSync, writeFileSync } from 'node:fs';

const files = [
  'package.json',
  'packages/frontend/apps/electron/package.json',
  'packages/frontend/apps/android/package.json',
];
const old = files.map(file => readFileSync(file, 'utf8'));
const current = JSON.parse(old[0]).version;
if (!old.every(source => JSON.parse(source).version === current)) {
  throw new Error('Reconcile Atlas app versions before updating');
}
const next =
  process.argv[2] === 'patch'
    ? current.replace(/\d+$/, n => String(Number(n) + 1))
    : process.argv[2];
if (!/^([1-9]\d?|0)\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.test(next || ''))
  throw new Error('Expected patch or X.Y.Z');
const code = version =>
  version.split('.').reduce((n, v) => n * 1000 + Number(v), 0);
if (code(next) <= code(current))
  throw new Error('A release must increase the version');
// The app shows this one as its editor version. A release keeps it.
const affine = process.argv[3]?.replace(/^v(?=\d)/, '');
files.forEach((file, i) => {
  let source = old[i].replace(
    /"version"\s*:\s*"[^"]+"/,
    `"version": "${next}"`
  );
  if (affine) {
    source = source.replace(
      /"affineVersion"\s*:\s*"[^"]+"/,
      () => `"affineVersion": ${JSON.stringify(affine)}`
    );
  }
  writeFileSync(file, source);
});
console.log('New Atlas version', next);
