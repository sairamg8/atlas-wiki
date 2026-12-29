/**
 * The place in the app that reads a public page or picture for a doc, with the
 * address of it behind: the main process of the desktop app (web-reader.ts), or
 * the reader of Capacitor on Android. Empty in a browser, which may not read
 * other sites.
 */
export const WEB_READER = BUILD_CONFIG.isElectron
  ? `${location.origin}/web-reader?u=`
  : BUILD_CONFIG.isAndroid
    ? `${location.origin}/_capacitor_http_interceptor_?u=`
    : '';

/** What a page says about itself, in the form LinkPreviewService reads. */
export function readPage(html: string, url: string) {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const meta = (...names: string[]) => {
    for (const name of names) {
      const value = page
        .querySelector(`meta[property="${name}" i], meta[name="${name}" i]`)
        ?.getAttribute('content')
        ?.trim();
      if (value) return value;
    }
    return undefined;
  };
  const links = (values: (string | null | undefined)[]) =>
    values.flatMap(value =>
      value && URL.canParse(value, url) ? [new URL(value, url).href] : []
    );
  const icons = [...page.querySelectorAll('link[rel~="icon" i]')].map(link =>
    link.getAttribute('href')
  );
  return {
    url,
    title: meta('og:title', 'twitter:title') ?? page.title.trim(),
    siteName: meta('og:site_name'),
    description: meta('og:description', 'description', 'twitter:description'),
    images: links([meta('og:image', 'twitter:image')]),
    favicons: links([...icons, '/favicon.ico']),
  };
}

async function readText(response: Response) {
  const bytes = await response.arrayBuffer();
  const type = response.headers.get('content-type') ?? '';
  // Older pages name their character set only in the page.
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 2048));
  const charset =
    /charset=["']?([\w-]+)/i.exec(type)?.[1] ??
    /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  try {
    return new TextDecoder(charset ?? 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/** Answers like the preview server of LinkPreviewService, from the page itself. */
export const fetchLinkPreview: typeof fetch = async (_input, init) => {
  const { url } = JSON.parse(String(init?.body)) as { url: string };
  const response = await fetch(WEB_READER + encodeURIComponent(url), {
    signal: init?.signal,
  });
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || !/html/i.test(type))
    throw new Error(`No page to read (${response.status} ${type})`);
  return Response.json(readPage(await readText(response), url));
};
