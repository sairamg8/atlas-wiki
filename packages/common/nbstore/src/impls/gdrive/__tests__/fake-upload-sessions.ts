import type { DriveFile } from '../drive-client';

interface Session {
  meta: Partial<DriveFile>;
  total: number;
  data: Uint8Array<ArrayBuffer>;
  stored: number;
  file?: DriveFile;
}

const CHUNK_UNIT = 256 * 1024;

/** Drive's resumable uploads: the part of FakeDrive behind a session address. */
export class FakeUploadSessions {
  /** Every PUT that reached Drive: its Content-Range and its size. */
  readonly puts: { session: string; range: string | null; bytes: number }[] =
    [];
  /**
   * What happens to the next chunks, in order. 'lost': the chunk never
   * arrives. 'answer-lost': Drive stores it, the client never hears of it.
   * A number: Drive stores only that many bytes of it.
   */
  nextChunks: ('ok' | 'lost' | 'answer-lost' | number)[] = [];
  private readonly sessions = new Map<string, Session>();
  private seq = 0;

  constructor(
    private readonly create: (
      meta: Partial<DriveFile>,
      data: Uint8Array<ArrayBuffer>
    ) => DriveFile
  ) {}

  /** Number of sessions the client ever opened. */
  get opened() {
    return this.seq;
  }

  /** Drive forgets every open session, as it does after a week. */
  expireAll() {
    this.sessions.clear();
  }

  open(init?: RequestInit) {
    const id = `s${++this.seq}`;
    const total = Number(
      new Headers(init?.headers).get('X-Upload-Content-Length')
    );
    this.sessions.set(id, {
      meta: JSON.parse(String(init?.body)),
      total,
      data: new Uint8Array(total),
      stored: 0,
    });
    return new Response(null, {
      status: 200,
      headers: { Location: `https://fake.upload/session/${id}` },
    });
  }

  put(id: string, init?: RequestInit) {
    const range = new Headers(init?.headers).get('Content-Range');
    const body = new Uint8Array((init?.body ?? []) as Uint8Array);
    const isQuestion = range?.startsWith('bytes */') ?? false;
    const fate = isQuestion ? 'ok' : (this.nextChunks.shift() ?? 'ok');
    if (fate === 'lost') throw new TypeError('Failed to fetch');
    this.puts.push({ session: id, range, bytes: body.byteLength });
    const session = this.sessions.get(id);
    if (!session) return new Response('no such session', { status: 404 });
    if (!isQuestion && !session.file) {
      const start = range ? Number(range.match(/^bytes (\d+)-/)?.[1]) : 0;
      const end = start + body.byteLength;
      const expected = `bytes ${start}-${end - 1}/${session.total}`;
      const isLast = end === session.total;
      if (
        start !== session.stored ||
        (range ? range !== expected : !isLast) ||
        (!isLast && body.byteLength % CHUNK_UNIT !== 0)
      ) {
        return new Response(`bad chunk ${range}`, { status: 400 });
      }
      const kept = typeof fate === 'number' ? fate : body.byteLength;
      session.data.set(body.subarray(0, kept), start);
      session.stored = start + kept;
      if (session.stored === session.total) {
        session.file = this.create(session.meta, session.data);
      }
    }
    if (fate === 'answer-lost') throw new TypeError('Failed to fetch');
    if (session.file) return Response.json(session.file);
    return new Response(null, {
      status: 308,
      headers: session.stored
        ? { Range: `bytes=0-${session.stored - 1}` }
        : undefined,
    });
  }
}
