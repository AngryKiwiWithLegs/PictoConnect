import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  buildJudgeMessages,
  chatComplete,
  isSessionEvent,
  LlmError,
  PROTOCOL_VERSION,
  type ClientMessage,
  type JudgeRequest,
  type LlmConfig,
  type ServerMessage,
} from '@briladder/core';
import { WebSocketServer, type WebSocket } from 'ws';
import { Rooms, type Peer, type Room } from './rooms';

export interface ServerOptions {
  port: number;
  /** null = AI layer off; phones keep the rule-based frame. */
  llm: LlmConfig | null;
  fetchImpl?: typeof fetch;
  rooms?: Rooms;
  /** AI calls allowed per room per minute. */
  judgePerMinute?: number;
  /** Join attempts allowed per address per minute (room codes are only 4 digits). */
  joinsPerMinute?: number;
  log?: (msg: string) => void;
}

const MAX_WS_MESSAGE = 64 * 1024;
const MAX_JUDGE_BODY = 16 * 1024;

export function startServer(opts: ServerOptions) {
  const rooms = opts.rooms ?? new Rooms();
  const log = opts.log ?? ((m: string) => console.log(m));
  const judgeLimit = new RateLimiter(opts.judgePerMinute ?? 40);
  const joinLimit = new RateLimiter(opts.joinsPerMinute ?? 30);
  // Per address too, so nobody can guess room codes here to spend the AI quota.
  const judgeIpLimit = new RateLimiter((opts.judgePerMinute ?? 40) * 2);

  const http = createServer((req, res) => {
    cors(res);
    if (req.method === 'OPTIONS') return void res.writeHead(204).end();
    const url = new URL(req.url ?? '/', 'http://x');
    if (req.method === 'GET' && url.pathname === '/health') {
      return json(res, 200, { ok: true, protocol: PROTOCOL_VERSION, ai: !!opts.llm, model: opts.llm?.model ?? null, rooms: rooms.size });
    }
    if (req.method === 'POST' && url.pathname === '/api/judge') return void handleJudge(req, res);
    json(res, 404, { error: 'not_found' });
  });

  async function handleJudge(req: IncomingMessage, res: ServerResponse) {
    let body: { room?: unknown; request?: JudgeRequest };
    try {
      body = JSON.parse(await readBody(req, MAX_JUDGE_BODY));
    } catch {
      return json(res, 400, { error: 'bad_request' });
    }
    if (!judgeIpLimit.take(req.socket.remoteAddress ?? '?')) return json(res, 429, { error: 'rate_limited' });
    const room = typeof body.room === 'string' ? body.room : '';
    if (!rooms.isLive(room)) return json(res, 403, { error: 'no_live_session' });
    if (!opts.llm) return json(res, 503, { error: 'ai_disabled' });
    if (!judgeLimit.take(room)) return json(res, 429, { error: 'rate_limited' });
    const request = body.request;
    if (!request || typeof request.sentence !== 'string' || request.sentence.length > 400 || !Array.isArray(request.candidates)) {
      return json(res, 400, { error: 'bad_request' });
    }
    const started = Date.now();
    try {
      const raw = await chatComplete(opts.llm, buildJudgeMessages(request), opts.fetchImpl);
      const ms = Date.now() - started;
      // Log timing only, never the sentence.
      log(`judge ok ${ms}ms`);
      json(res, 200, { raw, model: opts.llm.model, ms });
    } catch (err) {
      const e = err as LlmError;
      log(`judge failed ${Date.now() - started}ms: ${e.status ?? ''} ${e.message.slice(0, 120)}`);
      json(res, 502, { error: 'llm_failed', status: e.status ?? null });
    }
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_WS_MESSAGE });
  http.on('upgrade', (req, socket, head) => {
    if (new URL(req.url ?? '/', 'http://x').pathname !== '/ws') return void socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => onSocket(ws, req.socket.remoteAddress ?? '?'));
  });

  function onSocket(ws: WebSocket, address: string) {
    let room: Room | null = null;
    let peer: Peer | null = null;
    const send = (msg: string) => {
      if (ws.readyState === ws.OPEN) ws.send(msg);
    };
    const reply = (msg: ServerMessage) => send(JSON.stringify(msg));
    const attach = (r: Room, p: Peer) => {
      room = r;
      peer = p;
      reply({ t: 'joined', room: r.code, role: p.role, peerId: p.peerId, log: r.log, peers: rooms.presence(r) });
      rooms.broadcastPresence(r);
    };

    ws.on('message', (data) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return reply({ t: 'error', code: 'bad_message', message: 'not JSON' });
      }
      if (!room || !peer) {
        if ((msg.t === 'create' || msg.t === 'join') && msg.v !== PROTOCOL_VERSION) {
          return reply({ t: 'error', code: 'bad_version', message: `server speaks protocol ${PROTOCOL_VERSION}` });
        }
        if (msg.t === 'create') {
          const created = rooms.create(send);
          return attach(created.room, created.peer);
        }
        if (msg.t === 'join') {
          if (!joinLimit.take(address)) return reply({ t: 'error', code: 'no_room', message: 'too many attempts, wait a minute' });
          const res = rooms.join(String(msg.room), msg.role === 'tutor' ? 'tutor' : 'learner', send, msg.peerId);
          if (!res.ok) return reply({ t: 'error', code: res.code, message: res.code });
          return attach(res.room, res.peer);
        }
        return reply({ t: 'error', code: 'bad_message', message: 'join a room first' });
      }
      if (msg.t === 'event' && isSessionEvent(msg.event)) {
        rooms.publish(room, peer.role, msg.event);
        return;
      }
      reply({ t: 'error', code: 'bad_message', message: 'unknown message' });
    });

    ws.on('close', () => {
      if (room && peer) {
        rooms.leave(room, peer);
        rooms.broadcastPresence(room);
      }
    });
  }

  const sweeper = setInterval(() => rooms.sweep(), 60_000);
  sweeper.unref();

  return new Promise<{ port: number; rooms: Rooms; close: () => Promise<void> }>((resolve) => {
    http.listen(opts.port, () => {
      const port = (http.address() as AddressInfo).port;
      resolve({
        port,
        rooms,
        close: () =>
          new Promise<void>((done) => {
            clearInterval(sweeper);
            for (const client of wss.clients) client.terminate();
            wss.close();
            http.close(() => done());
          }),
      });
    });
  });
}

function cors(res: ServerResponse) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type');
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
}

function readBody(req: IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** Fixed one-minute windows; plenty for a handful of phones. */
class RateLimiter {
  private readonly hits = new Map<string, { windowStart: number; count: number }>();
  constructor(private readonly perMinute: number) {}

  take(key: string): boolean {
    const now = Date.now();
    const h = this.hits.get(key);
    if (!h || now - h.windowStart >= 60_000) {
      if (this.hits.size > 10_000) this.hits.clear();
      this.hits.set(key, { windowStart: now, count: 1 });
      return true;
    }
    h.count += 1;
    return h.count <= this.perMinute;
  }
}
