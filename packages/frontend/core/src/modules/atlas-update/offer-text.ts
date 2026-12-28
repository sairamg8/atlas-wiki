import type { UpstreamOffer } from './upstream';

/** The last question before an upgrade or a downgrade: prompt and Settings. */
export function offerText({ tag, older, oneWay }: UpstreamOffer) {
  return {
    title: older ? `Go back to AFFiNE ${tag}?` : `Upgrade to AFFiNE ${tag}?`,
    message:
      'It passed every check. If you go on, Atlas Wiki is built with it and published to your devices. That takes about an hour in the background.' +
      (oneWay
        ? ' It changes the database of your notes: you cannot go back to an older AFFiNE after it.'
        : ''),
    action: older ? 'Downgrade now' : 'Upgrade now',
  };
}
