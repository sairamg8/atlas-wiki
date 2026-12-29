#!/usr/bin/env node
// Live status of upstream-sync.sh for the desktop Settings panel
// ("AFFiNE updates"). Writes .atlas-sync/status.json atomically after every
// event and appends each finished run to .atlas-sync/history.jsonl.
//
//   sync-status.mjs <report-dir> start <action> <channel> <base>
//   sync-status.mjs <report-dir> target <tag> <tip>
//   sync-status.mjs <report-dir> step <name>          (ends the running step as ok)
//   sync-status.mjs <report-dir> step-fail            (ends the running step as failed)
//   sync-status.mjs <report-dir> finish <state> <message>
//       state: passed | promoted | up-to-date | stopped
//   sync-status.mjs <report-dir> finish-if-running <message>
//   sync-status.mjs <report-dir> offer <tag> <ref> <tip> <base> <tag in atlas> <newer|older> [one-way]
//       (an AFFiNE passed: offer it. one-way: it changes the database, so there
//       is no way back)
//   sync-status.mjs <report-dir> offer-clear                (merged or up to date)
import {
  appendFileSync,
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const [dir, event, ...args] = process.argv.slice(2);
const file = join(dir, 'status.json');
const now = new Date().toISOString();
const read = () => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};
const write = status => {
  const temp = file + '.' + process.pid;
  writeFileSync(temp, JSON.stringify(status, null, 2) + '\n');
  renameSync(temp, file);
};
const endStep = (status, state) => {
  const step = status.steps.at(-1);
  if (step?.state === 'running') {
    step.state = state;
    step.finishedAt = now;
  }
};
const lines = name => {
  const path = join(dir, name);
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8').split('\n').filter(Boolean).slice(0, 50);
};

const offerFile = join(dir, 'offer.json');
if (event === 'offer') {
  const [tag, ref, tip, base, from, way, oneWay] = args;
  const channel = read()?.channel ?? 'stable';
  const offer = {
    tag,
    ref,
    tip,
    base,
    channel,
    checkedAt: now,
    from,
    older: way === 'older',
    oneWay: oneWay === 'one-way',
  };
  const temp = offerFile + '.' + process.pid;
  writeFileSync(temp, JSON.stringify(offer, null, 2) + '\n');
  renameSync(temp, offerFile);
  process.exit(0);
}
if (event === 'offer-clear') {
  rmSync(offerFile, { force: true });
  process.exit(0);
}

let status = read();
// Events after a missing start (e.g. an invalid action) have nothing to update.
if (event !== 'start' && !status) process.exit(0);
switch (event) {
  case 'start': {
    const [action, channel, base] = args;
    // They are about the run before this one.
    for (const name of ['conflicts.txt', 'forbidden.txt'])
      rmSync(join(dir, name), { force: true });
    status = {
      action,
      channel,
      base,
      tag: null,
      tip: null,
      state: 'running',
      message: '',
      startedAt: now,
      finishedAt: null,
      steps: [],
      conflicts: [],
      forbidden: [],
    };
    break;
  }
  case 'target':
    [status.tag, status.tip] = args;
    break;
  case 'step':
    endStep(status, 'ok');
    status.steps.push({ name: args[0], state: 'running', startedAt: now });
    break;
  case 'step-fail':
    endStep(status, 'failed');
    break;
  case 'finish-if-running':
    if (!status || status.state !== 'running') process.exit(0);
  // falls through
  case 'finish': {
    const [state, message] = event === 'finish' ? args : ['stopped', args[0]];
    endStep(status, state === 'stopped' ? 'failed' : 'ok');
    status.state = state;
    status.message = message;
    status.finishedAt = now;
    if (state === 'stopped') {
      status.conflicts = lines('conflicts.txt');
      status.forbidden = lines('forbidden.txt');
    }
    const { steps: _steps, ...summary } = status;
    appendFileSync(join(dir, 'history.jsonl'), JSON.stringify(summary) + '\n');
    break;
  }
  default:
    throw new Error('Unknown status event ' + event);
}
if (status) write(status);
