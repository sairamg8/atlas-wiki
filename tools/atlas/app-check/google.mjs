// A stand-in for Google sign-in and Google Drive, for the check of the real app.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import https from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EMAIL = 'check@example.com';
let counter = 0;
let clock = 0;
const next = prefix => prefix + (++counter).toString(36).padStart(5, '0');
const stamp = () =>
  new Date((clock = Math.max(clock + 1, Date.now()))).toISOString();
const json = (value, status = 200, headers = {}) => ({
  status,
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(value),
});
const failure = (status, reason, message) =>
  json(
    { error: { code: status, message, errors: [{ reason, message }] } },
    status
  );

class Drive {
  /** When something was last written or removed. */
  changedAt = Date.now();
  files = new Map();
  sessions = new Map();

  inTrash(file) {
    for (let f = file; f; f = this.files.get(f.parents[0]))
      if (f.trashed) return true;
    return false;
  }

  describe(file) {
    const { data, ...rest } = file;
    return {
      ...rest,
      trashed: this.inTrash(file),
      size: String(data.length),
      md5Checksum: createHash('md5').update(data).digest('hex'),
    };
  }

  /** Creates a file, or changes `file`. */
  write(meta, data, file) {
    const at = stamp();
    file ??= {
      id: next('F'),
      name: 'Untitled',
      mimeType: 'application/octet-stream',
      parents: ['root'],
      createdTime: at,
      trashed: false,
      data: Buffer.alloc(0),
    };
    const { appProperties, parents, ...rest } = meta;
    Object.assign(file, rest, { modifiedTime: at });
    if (parents?.length) file.parents = parents;
    if (appProperties)
      file.appProperties = { ...file.appProperties, ...appProperties };
    if (data) Object.assign(file, { data, headRevisionId: next('r') });
    this.files.set(file.id, file);
    this.changedAt = Date.now();
    return file;
  }

  matches(file, term) {
    term = term.trim();
    if (/^\(.*\)$/.test(term))
      return term
        .slice(1, -1)
        .split(' or ')
        .some(part => this.matches(file, part));
    const plain = text => text.replace(/\\(['\\])/g, '$1');
    const inParents = /^'(.*)' in parents$/.exec(term);
    if (inParents) return file.parents.includes(plain(inParents[1]));
    const trashed = /^trashed\s*=\s*(true|false)$/.exec(term);
    if (trashed) return String(this.inTrash(file)) === trashed[1];
    const test = /^(name|mimeType|modifiedTime)\s*(=|!=|>|contains)\s*'(.*)'$/;
    const [, field, operator, raw] = test.exec(term) ?? [];
    const value = plain(raw ?? '');
    if (operator === '=') return file[field] === value;
    if (operator === '!=') return file[field] !== value;
    if (operator === '>') return file[field] > value;
    if (operator === 'contains') return file[field].startsWith(value);
    throw new Error('Unknown search in Drive: ' + term);
  }

  list(query) {
    const terms = (query.get('q') ?? '')
      .split(/ and (?![^(]*\))/)
      .filter(Boolean);
    const found = [...this.files.values()].filter(file =>
      terms.every(term => this.matches(file, term))
    );
    if (query.get('orderBy')?.startsWith('createdTime'))
      found.sort((a, b) => (a.createdTime < b.createdTime ? -1 : 1));
    const from = Number(query.get('pageToken') ?? 0);
    const to = from + Number(query.get('pageSize') ?? 100);
    return json({
      files: found.slice(from, to).map(file => this.describe(file)),
      ...(to < found.length ? { nextPageToken: String(to) } : {}),
    });
  }

  /** One part of a large upload. */
  continueUpload(id, request, body) {
    const session = this.sessions.get(id);
    const range = request.headers['content-range'] ?? '';
    if (!range.startsWith('bytes */')) {
      session.data = Buffer.concat([session.data, body]);
      if (session.data.length >= session.size)
        session.done = this.write(session.meta, session.data, session.file);
    }
    if (session.done) return json(this.describe(session.done));
    const last = session.data.length - 1;
    return {
      status: 308,
      headers: last < 0 ? {} : { Range: `bytes=0-${last}` },
    };
  }

  handle(request, url, body) {
    const session = /^\/upload\/session\/(\w+)$/.exec(url.pathname)?.[1];
    if (session) return this.continueUpload(session, request, body);
    const id = /\/files\/([^/]+)$/.exec(url.pathname)?.[1];
    const file = id && this.files.get(id);
    if (id && !file) return failure(404, 'notFound', 'File not found: ' + id);
    if (request.method === 'GET') {
      if (!id) return this.list(url.searchParams);
      return url.searchParams.get('alt') === 'media'
        ? { status: 200, body: file.data }
        : json(this.describe(file));
    }
    if (request.method === 'DELETE') {
      const remove = target => {
        this.files.delete(target.id);
        for (const child of [...this.files.values()])
          if (child.parents.includes(target.id)) remove(child);
      };
      remove(file);
      this.changedAt = Date.now();
      return { status: 204 };
    }
    return this.save(request, url, body, file);
  }

  save(request, url, body, file) {
    const upload = url.pathname.startsWith('/upload/');
    const type = request.headers['content-type'] ?? '';
    let meta = {};
    let data;
    if (url.searchParams.get('uploadType') === 'resumable') {
      const id = next('s');
      this.sessions.set(id, {
        meta: body.length ? JSON.parse(body) : {},
        size: Number(request.headers['x-upload-content-length']),
        data: Buffer.alloc(0),
        file,
      });
      return {
        status: 200,
        headers: {
          Location: `https://www.googleapis.com/upload/session/${id}`,
        },
      };
    }
    if (upload && type.startsWith('multipart/')) {
      const [first, second] = multipart(body, type);
      meta = JSON.parse(first);
      data = second;
    } else if (upload) data = body;
    else if (body.length) meta = JSON.parse(body);
    const add = url.searchParams.get('addParents');
    return json(
      this.describe(
        this.write({ ...meta, ...(add ? { parents: [add] } : {}) }, data, file)
      )
    );
  }
}

function multipart(body, type) {
  const boundary = '--' + type.split('boundary=')[1].replaceAll('"', '');
  return body
    .toString('latin1')
    .split(boundary)
    .slice(1, -1)
    .map(part => {
      const from = part.indexOf('\r\n\r\n') + 4;
      return Buffer.from(part.slice(from, -2), 'latin1');
    });
}

function answer(drive, request, url, body) {
  if (url.pathname === '/device/code')
    return json({
      device_code: 'device',
      user_code: 'CHECK-CODE',
      verification_url: 'https://www.google.com/device',
      expires_in: 1800,
      interval: 1,
    });
  if (url.pathname === '/token')
    return json({
      access_token: 'access',
      refresh_token: 'refresh',
      expires_in: 3600,
      token_type: 'Bearer',
    });
  if (url.pathname === '/v1/userinfo') return json({ email: EMAIL });
  if (url.pathname.includes('/drive/') || url.pathname.startsWith('/upload/'))
    return drive.handle(request, url, body);
  return failure(404, 'notFound', url.pathname);
}

/** Starts the stand-in. `args` lead every Google address of the app to it. */
export async function startGoogle() {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-google-'));
  execFileSync(
    'openssl',
    [
      ...'req -x509 -newkey rsa:2048 -nodes -days 1'.split(' '),
      ...['-subj', '/CN=*.googleapis.com'],
      ...['-keyout', join(dir, 'key'), '-out', join(dir, 'cert')],
    ],
    { stdio: 'ignore' }
  );
  const [key, cert] = ['key', 'cert'].map(name =>
    readFileSync(join(dir, name))
  );
  rmSync(dir, { recursive: true });
  const drive = new Drive();
  const server = https.createServer(
    { key, cert },
    async (request, response) => {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const cors = {
        'Access-Control-Allow-Origin': request.headers.origin ?? '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE',
        'Access-Control-Allow-Headers':
          request.headers['access-control-request-headers'] ?? '*',
        'Access-Control-Expose-Headers': 'Location, Range, Date',
      };
      if (request.method === 'OPTIONS')
        return response.writeHead(204, cors).end();
      const url = new URL(request.url, 'https://' + request.headers.host);
      const reply = answer(drive, request, url, Buffer.concat(chunks));
      response.writeHead(reply.status, { ...cors, ...reply.headers });
      response.end(reply.body);
    }
  );
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  return {
    email: EMAIL,
    drive,
    args: [
      // Everything else finds nobody: the check needs no internet.
      `--host-resolver-rules=MAP *.googleapis.com 127.0.0.1:${port}, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`,
      '--ignore-certificate-errors',
    ],
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
