/**
 * Runs the HTML of a code block inside the app. Without 'allow-same-origin' its
 * scripts cannot reach the docs, the settings or the sign-in of Atlas.
 */
export function linkIframe(iframe: HTMLIFrameElement, html: string) {
  iframe.sandbox.add(
    'allow-pointer-lock',
    'allow-popups',
    'allow-forms',
    'allow-popups-to-escape-sandbox',
    'allow-downloads',
    'allow-scripts'
  );
  // The same text again would not load it again.
  iframe.srcdoc = '';
  iframe.srcdoc = html;
}
