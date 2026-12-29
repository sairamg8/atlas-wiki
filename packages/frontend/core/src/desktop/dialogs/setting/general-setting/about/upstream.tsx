import { Button, RadioGroup } from '@affine/component';
import {
  SettingRow,
  SettingWrapper,
} from '@affine/component/setting-components';
import { offerText } from '@affine/core/modules/atlas-update/offer-text';
import {
  type FollowedChannel,
  type RunState,
  type UpstreamRun,
  useUpstreamRuns,
} from '@affine/core/modules/atlas-update/upstream';
import clsx from 'clsx';
import { useState } from 'react';

import { AffineVersion } from './affine-version';
import * as styles from './upstream.css';

// "AFFiNE updates": which AFFiNE line to follow, the version to switch to, the
// one that passed and the last check, on the computer that holds the Atlas repository (desktop only).
// See docs/atlas/UPSTREAM-SYNC.md.

type Tone = keyof typeof styles.dotColor;
const TONE: Record<RunState, Tone> = {
  running: 'running',
  passed: 'ok',
  promoted: 'ok',
  'up-to-date': 'neutral',
  stopped: 'failed',
};
const STATE_LABEL: Record<RunState, string> = {
  running: 'Checking',
  passed: 'Passed',
  promoted: 'Updated',
  'up-to-date': 'Up to date',
  stopped: 'Stopped',
};

// AFFiNE's segmented control, not a native <select>: its popup ignores the
// app theme on Linux (a white list on the dark theme).
const FOLLOW_ITEMS = [
  { value: 'stable', label: 'Stable' },
  { value: 'beta', label: 'Beta' },
];

function seconds(from: string, to?: string | null) {
  const ms = (to ? Date.parse(to) : Date.now()) - Date.parse(from);
  if (!Number.isFinite(ms) || ms < 0) return '';
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

function when(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function Status({ run }: { run: UpstreamRun }) {
  const tone = TONE[run.state];
  return (
    <span className={clsx(styles.statusLine, styles.textColor[tone])}>
      <span className={clsx(styles.dot, styles.dotColor[tone])} />
      {STATE_LABEL[run.state]}
      {run.tag ? ` · AFFiNE ${run.tag}` : ''}
    </span>
  );
}

function Detail({ run }: { run: UpstreamRun }) {
  const running = run.state === 'running';
  const time = running
    ? `started ${when(run.startedAt)} · ${seconds(run.startedAt)}`
    : `${when(run.finishedAt ?? run.startedAt)} · ${seconds(run.startedAt, run.finishedAt)}`;
  // Steps matter while a run is live or after it stopped; a clean run needs
  // only one line.
  const showSteps = running || run.state === 'stopped';
  const problems = [...run.conflicts, ...run.forbidden];
  return (
    <div role="status" aria-live="polite">
      <div>{running ? time : `${run.message} · ${time}`}</div>
      {showSteps && run.steps?.length ? (
        <ol aria-label="Check steps" className={styles.steps}>
          {run.steps.map(step => (
            <li
              key={step.name}
              data-state={step.state}
              className={
                styles.textColor[
                  step.state === 'ok'
                    ? 'ok'
                    : step.state === 'failed'
                      ? 'failed'
                      : 'running'
                ]
              }
            >
              {step.state === 'ok' ? '✓' : step.state === 'failed' ? '✗' : '…'}{' '}
              {step.name}{' '}
              <span className={styles.muted}>
                {seconds(step.startedAt, step.finishedAt)}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      {problems.length ? (
        <ul className={styles.problems}>
          {problems.slice(0, 8).map(item => (
            <li key={item}>{item}</li>
          ))}
          {problems.length > 8 ? (
            <li>…and {problems.length - 8} more</li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

function History({ runs }: { runs: UpstreamRun[] }) {
  const [open, setOpen] = useState(false);
  if (!runs.length) return null;
  return (
    <>
      <button
        type="button"
        className={styles.historyToggle}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Hide earlier checks' : `Earlier checks (${runs.length})`}
      </button>
      {open ? (
        <ul className={styles.history}>
          {runs.map(item => (
            <li key={item.startedAt}>
              <Status run={item} /> · {item.channel} · {when(item.startedAt)}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

export function UpstreamSettings() {
  const {
    available,
    run,
    history,
    offer,
    followed,
    versions,
    unpublished,
    follow,
    notNow,
    error,
    look,
    start,
    update,
    publish,
    skip,
  } = useUpstreamRuns();
  const [looking, setLooking] = useState(false);
  const [starting, setStarting] = useState(false);
  if (!available) return null;
  const running = run?.state === 'running' || starting;
  // A look that still runs comes first, on a bad line for minutes.
  const begin = (job: Promise<unknown>) => {
    setStarting(true);
    job.catch(console.error).finally(() => setStarting(false));
  };
  const skipped = !!offer && notNow.includes(offer.tag);
  return (
    <SettingWrapper title="AFFiNE updates">
      <SettingRow
        name="Follow AFFiNE releases"
        desc={
          followed === 'beta'
            ? 'Beta: new features sooner, may have bugs.'
            : 'Stable: tested releases only.'
        }
      >
        <RadioGroup
          width={150}
          items={FOLLOW_ITEMS}
          value={followed}
          disabled={running}
          onChange={(value: FollowedChannel) => {
            follow(value).catch(console.error);
          }}
        />
      </SettingRow>
      {versions ? (
        <AffineVersion
          list={versions}
          followed={followed}
          disabled={running}
          onStart={tag => begin(start(tag))}
        />
      ) : null}
      {offer ? (
        <SettingRow
          name={offerText(offer).title}
          desc={(skipped ? 'Skipped for now. ' : '') + offerText(offer).message}
        >
          <div className={styles.actions}>
            {skipped ? null : (
              <Button variant="secondary" onClick={() => skip(offer.tag)}>
                Not now
              </Button>
            )}
            <Button
              variant="primary"
              disabled={running}
              onClick={() => begin(update(offer))}
            >
              {offerText(offer).action}
            </Button>
          </div>
        </SettingRow>
      ) : null}
      {unpublished && !running ? (
        <SettingRow
          name="Merged but not published"
          desc="The last build or upload did not finish. Your devices still have the old version."
        >
          <Button
            variant="primary"
            onClick={() => {
              publish().catch(console.error);
            }}
          >
            Build and publish again
          </Button>
        </SettingRow>
      ) : null}
      <SettingRow
        name={run ? <Status run={run} /> : 'Not checked yet'}
        desc={
          <>
            {run ? (
              <Detail run={run} />
            ) : (
              'Atlas looks for new versions shortly after its start.'
            )}
            {error ? (
              <div className={styles.textColor.failed}>{error}</div>
            ) : null}
            <History
              runs={history
                .filter(item => item.startedAt !== run?.startedAt)
                .slice(0, 5)}
            />
          </>
        }
      >
        <Button
          disabled={running || looking}
          onClick={() => {
            setLooking(true);
            look()
              .catch(console.error)
              .finally(() => setLooking(false));
          }}
        >
          {running || looking ? 'Checking…' : 'Check now'}
        </Button>
      </SettingRow>
    </SettingWrapper>
  );
}
