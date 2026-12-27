import type { DriveFile } from '../drive-client';
import { FakeUploadSessions } from './fake-upload-sessions';

/**
 * In-memory stand-in for the Drive v3 endpoints DriveClient uses. It
 * understands the `q` subset the sync code sends and counts requests.
 */
interface FakeFile extends DriveFile {
  parents: string[];
  data: Uint8Array;
  trashed: boolean;
}

const latin1 = (bytes: Uint8Array) => {
  let out = '';
  for (const b of bytes) out += String.fromCharCode(b);
  return out;
};
const fromLatin1 = (text: string) =>
  Uint8Array.from(text, c => c.charCodeAt(0));

/** Drive refuses a property whose key and value are over 124 bytes together. */
const hasLongProperty = (json: string) =>
  Object.entries(JSON.parse(json).appProperties ?? {}).some(
    ([key, value]) => new TextEncoder().encode(`${key}${value}`).length > 124
  );

/** Like on Google Drive, two accounts never share a file id. */
let lastFileId = 0;

export class FakeDrive {
  readonly files = new Map<string, FakeFile>();
  requests = 0;
  /** Number of upcoming requests to answer with 401. */
  rejectNext401 = 0;
  /** Statuses to answer the next requests with (e.g. 429, 503), in order. */
  failNext: number[] = [];
  /** While true every request fails like a device without network. */
  offline = false;
  /** Resumable uploads; tests lose or cut chunks here. */
  readonly uploads = new FakeUploadSessions((meta, data) =>
    this.meta(this.create(meta, data))
  );
  /** Drive's clock follows the (possibly faked) system clock. */
  private now = 0;

  private newId() {
    return `f${++lastFileId}`;
  }

  private stamp() {
    // Never two identical timestamps, like a real server under load.
    this.now = Math.max(this.now + 1, Date.now());
    return new Date(this.now).toISOString();
  }

  private match(file: FakeFile, q: string) {
    for (const raw of q.split(' and ')) {
      const term = raw.trim();
      let m: RegExpMatchArray | null;
      if ((m = term.match(/^\(name = '(.*)' or name = '(.*)'\)$/))) {
        if (file.name !== m[1] && file.name !== m[2]) return false;
      } else if ((m = term.match(/^name = '(.*)'$/))) {
        if (file.name !== m[1].replace(/\\'/g, "'")) return false;
      } else if ((m = term.match(/^mimeType = '(.*)'$/))) {
        if (file.mimeType !== m[1]) return false;
      } else if ((m = term.match(/^'(.*)' in parents$/))) {
        if (!file.parents.includes(m[1])) return false;
      } else if (term === 'trashed = false') {
        if (file.trashed) return false;
      } else if ((m = term.match(/^modifiedTime > '(.*)'$/))) {
        if ((file.modifiedTime ?? '') <= m[1]) return false;
      } else {
        throw new Error(`FakeDrive: unsupported q term: ${term}`);
      }
    }
    return true;
  }

  private meta(file: FakeFile): DriveFile {
    const { data: _d, parents: _p, trashed: _t, ...rest } = file;
    return { ...rest, size: String(file.data.byteLength) };
  }

  private json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  private create(meta: Partial<FakeFile>, data = new Uint8Array()) {
    const at = this.stamp();
    const file: FakeFile = {
      id: this.newId(),
      name: meta.name ?? 'untitled',
      mimeType: meta.mimeType ?? 'application/octet-stream',
      parents: meta.parents ?? ['root'],
      appProperties: meta.appProperties,
      createdTime: at,
      modifiedTime: at,
      data,
      trashed: false,
    };
    this.files.set(file.id, file);
    return file;
  }

  readonly fetch: typeof fetch = async (input, init) => {
    this.requests++;
    if (this.offline) throw new TypeError('Failed to fetch');
    if (this.rejectNext401 > 0) {
      this.rejectNext401--;
      return new Response('expired', { status: 401 });
    }
    const fail = this.failNext.shift();
    if (fail)
      // Google puts a long message before the reason.
      return Response.json(
        { message: 'Rate Limit. '.repeat(50), reason: 'rateLimitExceeded' },
        { status: fail }
      );
    if (typeof init?.body === 'string' && hasLongProperty(init.body))
      return new Response('property too long', { status: 400 });
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    if (
      url.searchParams.get('uploadType') === 'resumable' &&
      method === 'POST'
    ) {
      return this.uploads.open(init);
    }
    const session = url.pathname.match(/^\/session\/(\w+)$/)?.[1];
    if (session && method === 'PUT') return this.uploads.put(session, init);
    const path = url.pathname;
    const idMatch = path.match(/\/files\/([^/]+)$/);
    const file = idMatch ? this.files.get(idMatch[1]) : undefined;

    if (idMatch && !file) return new Response('not found', { status: 404 });

    if (method === 'GET' && path.endsWith('/files')) {
      const q = url.searchParams.get('q') ?? '';
      const files = [...this.files.values()].filter(f => this.match(f, q));
      return this.json({ files: files.map(f => this.meta(f)) });
    }
    if (method === 'GET' && file) {
      return new Response(file.data as BodyInit);
    }
    if (method === 'DELETE' && file) {
      this.files.delete(file.id);
      return new Response(null, { status: 204 });
    }
    if (
      method === 'POST' &&
      path.endsWith('/files') &&
      !path.includes('/upload/')
    ) {
      const meta = JSON.parse(String(init?.body));
      return this.json(this.meta(this.create(meta)));
    }
    if (method === 'POST' && path.includes('/upload/')) {
      const raw = latin1(
        new Uint8Array(await (init!.body as Blob).arrayBuffer())
      );
      const boundary = String(
        new Headers(init?.headers).get('Content-Type')
      ).split('boundary=')[1];
      const parts = raw.split(`--${boundary}`);
      const metaPart = parts[1].split('\r\n\r\n')[1].trim();
      const dataPart = parts[2].slice(parts[2].indexOf('\r\n\r\n') + 4, -2);
      const meta = JSON.parse(metaPart);
      return this.json(this.meta(this.create(meta, fromLatin1(dataPart))));
    }
    if (method === 'PATCH' && file && path.includes('/upload/')) {
      if (url.searchParams.get('uploadType') === 'multipart') {
        const raw = latin1(
          new Uint8Array(await (init!.body as Blob).arrayBuffer())
        );
        const boundary = String(
          new Headers(init?.headers).get('Content-Type')
        ).split('boundary=')[1];
        const parts = raw.split(`--${boundary}`);
        const metaPart = parts[1].split('\r\n\r\n')[1].trim();
        const dataPart = parts[2].slice(parts[2].indexOf('\r\n\r\n') + 4, -2);
        const meta = JSON.parse(metaPart);
        if (meta.appProperties) {
          file.appProperties = {
            ...file.appProperties,
            ...meta.appProperties,
          };
        }
        if (meta.name) file.name = meta.name;
        file.data = fromLatin1(dataPart);
      } else {
        const body = init?.body as Uint8Array;
        file.data = new Uint8Array(body);
      }
      file.modifiedTime = this.stamp();
      return this.json(this.meta(file));
    }
    if (method === 'PATCH' && file) {
      const meta = JSON.parse(String(init?.body));
      if (meta.appProperties) {
        file.appProperties = { ...file.appProperties, ...meta.appProperties };
      }
      if (meta.name) file.name = meta.name;
      const add = url.searchParams.get('addParents');
      const remove = url.searchParams.get('removeParents');
      if (add || remove) {
        file.parents = [
          ...file.parents.filter(p => p !== remove),
          ...(add ? [add] : []),
        ];
      }
      file.modifiedTime = this.stamp();
      return this.json(this.meta(file));
    }
    throw new Error(`FakeDrive: unsupported request ${method} ${url}`);
  };
}
