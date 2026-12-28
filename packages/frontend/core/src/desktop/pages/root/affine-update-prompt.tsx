import { notify } from '@affine/component';
import { offerText } from '@affine/core/modules/atlas-update/offer-text';
import {
  newerVersion,
  POLL_PROMPT_MS,
  useUpstreamRuns,
} from '@affine/core/modules/atlas-update/upstream';
import { useEffect } from 'react';

// Looks for new AFFiNE versions after the app has started, and asks:
// 1. A newer version exists: Upgrade tries it in a scratch copy.
// 2. A version, newer or older, passed every check: the last question before it
//    is merged, built and published (tools/atlas/update-and-publish.sh).
// Desktop only, on the computer that holds the Atlas repository.
const FIRST_LOOK_MS = 15_000;
/** The desktop app looks once in six hours; this is how soon a failed look is repeated. */
const LOOK_AGAIN_MS = 10 * 60 * 1000;
const STAY_MS = 24 * 60 * 60 * 1000;

// Module level, not a ref: React may mount this twice (StrictMode, a second
// root), and each question must still be asked once per app start.
let asked: { question: string; toast: string | number } | null = null;
/** Start time of the last dry run whose end the user knows about. */
let known: string | null = null;

export function AffineUpdatePrompt() {
  const upstream = useUpstreamRuns(POLL_PROMPT_MS);
  const { available, versions, followed, unpublished, notNow, run } = upstream;
  const { look, start, update, skip } = upstream;
  const idle = available && run?.state !== 'running';
  const offer =
    idle && upstream.offer && !notNow.includes(upstream.offer.tag)
      ? upstream.offer
      : null;
  const newer = newerVersion(versions, followed);
  const announced =
    idle && !offer && !unpublished && newer && !notNow.includes(newer)
      ? newer
      : null;
  // The commit too: an upstream tag can move after it was offered.
  const question = offer
    ? `${offer.tag}@${offer.tip}@${offer.checkedAt}`
    : (announced ?? '');

  useEffect(() => {
    if (!available) return;
    const run = () => {
      look(true).catch(console.error);
    };
    const first = setTimeout(run, FIRST_LOOK_MS);
    const timer = setInterval(run, LOOK_AGAIN_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [available, look]);

  useEffect(() => {
    if (!available) return;
    // A question that no longer applies, or that was answered in Settings or in
    // another tab, must not stay up.
    if (asked && asked.question !== question) notify.dismiss(asked.toast);
    if (!question || asked?.question === question) return;
    const tag = offer?.tag ?? question;
    const text = offer
      ? offerText(offer)
      : {
          title: `AFFiNE ${tag} is available`,
          message: `Atlas Wiki has ${versions?.current}. Upgrade first tries the new version in a scratch copy, in the background. Atlas asks you again before it changes anything.`,
          action: 'Upgrade',
        };
    const toast = notify(
      {
        title: text.title,
        message: text.message,
        actions: [
          {
            key: 'update',
            label: text.action,
            // Bound to the release named in this prompt; refused if the offer
            // changed since.
            onClick: async () => {
              const problem = await (offer ? update(offer) : start(tag));
              if (problem)
                notify.error({
                  title: `AFFiNE ${tag} was not started`,
                  message: problem,
                });
            },
          },
          {
            key: 'not-now',
            label: 'Not now',
            onClick: () => skip(tag),
            buttonProps: { variant: 'secondary' },
          },
        ],
      },
      { duration: STAY_MS }
    );
    asked = { question, toast };
  }, [available, question, offer, versions, update, start, skip]);

  useEffect(() => {
    if (!available) return;
    const ended = run && run.state !== 'running' ? run.startedAt : '';
    if (known === null) known = ended;
    if (!run || !ended || ended === known) return;
    known = ended;
    if (run.action === 'dry-run' && run.state === 'stopped')
      notify.error(
        {
          title: `AFFiNE ${run.tag ?? ''} did not pass. Nothing was changed`,
          message: `${run.message}. See Settings > About > AFFiNE updates.`,
        },
        { duration: STAY_MS }
      );
  }, [available, run]);
  return null;
}
