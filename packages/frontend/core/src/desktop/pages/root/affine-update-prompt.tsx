import { notify } from '@affine/component';
import {
  POLL_PROMPT_MS,
  useUpstreamRuns,
} from '@affine/core/modules/atlas-update/upstream';
import { useEffect } from 'react';

// Asks once per AFFiNE release that passed the daily dry run
// (tools/atlas/scheduled.sh): Update merges, builds and publishes it
// (tools/atlas/update-and-publish.sh); Not now waits for a newer release.
// Desktop only, on the computer that holds the Atlas repository.

// Module level, not a ref: React may mount this twice (StrictMode, a second
// root), and the release must still be offered once per app start.
let asked: { release: string; toast: string | number } | null = null;

export function AffineUpdatePrompt() {
  const { available, offer, notNow, run, update, skip } =
    useUpstreamRuns(POLL_PROMPT_MS);
  // The commit too: an upstream tag can move after it was offered.
  const release = offer ? `${offer.tag}@${offer.tip}` : '';
  useEffect(() => {
    // A prompt for a release that is no longer on offer, or that got "Not now"
    // in Settings or another tab, must not stay up.
    if (
      available &&
      asked &&
      (asked.release !== release || offer?.tag === notNow)
    )
      notify.dismiss(asked.toast);
  }, [available, release, offer?.tag, notNow]);
  useEffect(() => {
    if (!available || !offer || run?.state === 'running') return;
    if (offer.tag === notNow || asked?.release === release) return;
    const toast = notify(
      {
        title: `AFFiNE ${offer.tag} is available`,
        message:
          'It passed every check. Update merges it into Atlas Wiki, builds it and publishes it to your devices. It takes about an hour in the background; progress is in Settings > About.',
        actions: [
          {
            key: 'update',
            label: 'Update',
            // Bound to the release named in this prompt; refused if the offer
            // changed since.
            onClick: async () => {
              const problem = await update(offer);
              if (problem)
                notify.error({
                  title: `AFFiNE ${offer.tag} was not updated`,
                  message: problem,
                });
            },
          },
          {
            key: 'not-now',
            label: 'Not now',
            onClick: () => skip(offer.tag),
            buttonProps: { variant: 'secondary' },
          },
        ],
      },
      { duration: 24 * 60 * 60 * 1000 }
    );
    asked = { release, toast };
  }, [available, offer, release, notNow, run?.state, update, skip]);
  return null;
}
