import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  buildDescribeSceneMessages,
  buildJudgeMessages,
  buildScenePrompt,
  buildSketchMessages,
  buildSketchSvg,
  buildSnapMessages,
  chatComplete,
  generateImage,
  isSessionEvent,
  LlmError,
  parseSceneGenOutput,
  PROTOCOL_VERSION,
  type ClientMessage,
  type JudgeRequest,
  type LlmConfig,
  type ServerMessage,
  type Stroke,
} from '@pictoconnect/core';
import { WebSocketServer, type WebSocket } from 'ws';
import { Rooms, type Peer, type Room } from './rooms';
import { rasterizeSketchSvg } from './sketch';
import { transcribeAudio, type TranscribeConfig } from './transcribe';

export interface ServerOptions {
  port: number;
  /** null = AI layer off; phones keep the rule-based frame. */
  llm: LlmConfig | null;
  /** null = speech-to-text off; the tutor falls back to the keyboard mic. */
  stt?: TranscribeConfig | null;
  /** null = AI whole-sentence scene picture off; the fast layer's icon picture is all there is. */
  imagegen?: LlmConfig | null;
  fetchImpl?: typeof fetch;
  rooms?: Rooms;
  /** AI calls allowed per room per minute. */
  judgePerMinute?: number;
  /** Scene generations allowed per room per minute — each one costs real time and money, far stricter than judgePerMinute. */
  sceneGenPerMinute?: number;
  /** Join attempts allowed per address per minute (room codes are only 4 digits). */
  joinsPerMinute?: number;
  log?: (msg: string) => void;
}

// A "snap" event carries a base64 JPEG (the plan's "tutor's live photo"), much bigger than
// any other event; the cap just needs to comfortably fit one modest photo.
const MAX_WS_MESSAGE = 2 * 1024 * 1024;
const MAX_JUDGE_BODY = 16 * 1024;
// Base64 of a few seconds of compressed audio; generous but bounded.
const MAX_AUDIO_BODY = 2 * 1024 * 1024;
// Base64 of one modest JPEG (the plan's "tutor's live photo").
const MAX_SNAP_BODY = 3 * 1024 * 1024;
// Stroke points as JSON numbers, generously bounded — a drawing is many
// strokes but each point is tiny, so this stays far smaller than a photo.
const MAX_SKETCH_BODY = 512 * 1024;
const MAX_SKETCH_STROKES = 400;
const MAX_SKETCH_POINTS_PER_STROKE = 2000;
// A room code plus one sentence — tiny.
const MAX_SCENE_BODY = 4 * 1024;

export function startServer(opts: ServerOptions) {
  const rooms = opts.rooms ?? new Rooms();
  const log = opts.log ?? ((m: string) => console.log(m));
  const judgeLimit = new RateLimiter(opts.judgePerMinute ?? 40);
  const joinLimit = new RateLimiter(opts.joinsPerMinute ?? 30);
  // Per address too, so nobody can guess room codes here to spend the AI quota.
  const judgeIpLimit = new RateLimiter((opts.judgePerMinute ?? 40) * 2);
  const sceneGenLimit = new RateLimiter(opts.sceneGenPerMinute ?? 6);

  const http = createServer((req, res) => {
    cors(res);
    if (req.method === 'OPTIONS') return void res.writeHead(204).end();
    const url = new URL(req.url ?? '/', 'http://x');
    if (req.method === 'GET' && url.pathname === '/health') {
      return json(res, 200, {
        ok: true,
        protocol: PROTOCOL_VERSION,
        ai: !!opts.llm,
        model: opts.llm?.model ?? null,
        stt: !!opts.stt,
        imagegen: !!opts.imagegen,
        rooms: rooms.size,
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/judge') return void handleJudge(req, res);
    if (req.method === 'POST' && url.pathname === '/api/transcribe') return void handleTranscribe(req, res);
    if (req.method === 'POST' && url.pathname === '/api/snap') return void handleSnap(req, res);
    if (req.method === 'POST' && url.pathname === '/api/recognize-sketch') return void handleRecognizeSketch(req, res);
    if (req.method === 'POST' && url.pathname === '/api/generate-scene') return void handleGenerateScene(req, res);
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

  async function handleTranscribe(req: IncomingMessage, res: ServerResponse) {
    let body: { room?: unknown; audioBase64?: unknown; mimeType?: unknown };
    try {
      body = JSON.parse(await readBody(req, MAX_AUDIO_BODY));
    } catch {
      return json(res, 400, { error: 'bad_request' });
    }
    if (!judgeIpLimit.take(req.socket.remoteAddress ?? '?')) return json(res, 429, { error: 'rate_limited' });
    const room = typeof body.room === 'string' ? body.room : '';
    if (!rooms.isLive(room)) return json(res, 403, { error: 'no_live_session' });
    if (!opts.stt) return json(res, 503, { error: 'stt_disabled' });
    if (!judgeLimit.take(room)) return json(res, 429, { error: 'rate_limited' });
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64 : '';
    if (!audioBase64) return json(res, 400, { error: 'bad_request' });
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'audio/m4a';
    const started = Date.now();
    try {
      // Audio never gets logged, same rule as the sentence text in handleJudge.
      const text = await transcribeAudio(opts.stt, { base64: audioBase64, mimeType });
      const ms = Date.now() - started;
      log(`transcribe ok ${ms}ms`);
      json(res, 200, { text, ms });
    } catch (err) {
      const e = err as LlmError;
      log(`transcribe failed ${Date.now() - started}ms: ${e.status ?? ''} ${e.message.slice(0, 120)}`);
      json(res, 502, { error: 'stt_failed', status: e.status ?? null });
    }
  }

  async function handleSnap(req: IncomingMessage, res: ServerResponse) {
    let body: { room?: unknown; imageBase64?: unknown };
    try {
      body = JSON.parse(await readBody(req, MAX_SNAP_BODY));
    } catch {
      return json(res, 400, { error: 'bad_request' });
    }
    if (!judgeIpLimit.take(req.socket.remoteAddress ?? '?')) return json(res, 429, { error: 'rate_limited' });
    const room = typeof body.room === 'string' ? body.room : '';
    if (!rooms.isLive(room)) return json(res, 403, { error: 'no_live_session' });
    if (!opts.llm) return json(res, 503, { error: 'ai_disabled' });
    if (!judgeLimit.take(room)) return json(res, 429, { error: 'rate_limited' });
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
    if (!imageBase64) return json(res, 400, { error: 'bad_request' });
    const started = Date.now();
    try {
      // The photo never gets logged — same rule as the sentence in handleJudge.
      // A vision call is typically slower than a text-only judge call, so this
      // gets more time even though it shares the same provider config.
      const llm = { ...opts.llm, timeoutMs: Math.max(opts.llm.timeoutMs ?? 4000, 12_000) };
      const raw = await chatComplete(llm, buildSnapMessages(imageBase64), opts.fetchImpl);
      const ms = Date.now() - started;
      log(`snap ok ${ms}ms`);
      json(res, 200, { raw, ms });
    } catch (err) {
      const e = err as LlmError;
      log(`snap failed ${Date.now() - started}ms: ${e.status ?? ''} ${e.message.slice(0, 120)}`);
      json(res, 502, { error: 'llm_failed', status: e.status ?? null });
    }
  }

  function parseStrokes(v: unknown): Stroke[] | null {
    if (!Array.isArray(v) || v.length === 0 || v.length > MAX_SKETCH_STROKES) return null;
    const out: Stroke[] = [];
    for (const s of v) {
      if (!s || typeof s !== 'object') return null;
      const o = s as Record<string, unknown>;
      if (typeof o.strokeId !== 'string' || (o.from !== 'tutor' && o.from !== 'learner')) return null;
      if (!Array.isArray(o.points) || o.points.length < 2 || o.points.length > MAX_SKETCH_POINTS_PER_STROKE) return null;
      if (!o.points.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
      out.push({ strokeId: o.strokeId, from: o.from, points: o.points as number[] });
    }
    return out;
  }

  // AI sketch recognition: the drawing itself never leaves the pair's own strokes — it's
  // rasterized here only to ask Agnes for CANDIDATE words, same "candidates only,
  // he confirms with ✓, never decide for him" rule as parseSketchOutput enforces client-side.
  async function handleRecognizeSketch(req: IncomingMessage, res: ServerResponse) {
    let body: { room?: unknown; strokes?: unknown };
    try {
      body = JSON.parse(await readBody(req, MAX_SKETCH_BODY));
    } catch {
      return json(res, 400, { error: 'bad_request' });
    }
    if (!judgeIpLimit.take(req.socket.remoteAddress ?? '?')) return json(res, 429, { error: 'rate_limited' });
    const room = typeof body.room === 'string' ? body.room : '';
    if (!rooms.isLive(room)) return json(res, 403, { error: 'no_live_session' });
    if (!opts.llm) return json(res, 503, { error: 'ai_disabled' });
    if (!judgeLimit.take(room)) return json(res, 429, { error: 'rate_limited' });
    const strokes = parseStrokes(body.strokes);
    if (!strokes) return json(res, 400, { error: 'bad_request' });
    const started = Date.now();
    try {
      const svg = buildSketchSvg(strokes);
      const imageBase64 = rasterizeSketchSvg(svg);
      const llm = { ...opts.llm, timeoutMs: Math.max(opts.llm.timeoutMs ?? 4000, 12_000) };
      const raw = await chatComplete(llm, buildSketchMessages(imageBase64), opts.fetchImpl);
      const ms = Date.now() - started;
      log(`recognize-sketch ok ${ms}ms`);
      json(res, 200, { raw, ms });
    } catch (err) {
      const e = err as LlmError;
      log(`recognize-sketch failed ${Date.now() - started}ms: ${e.status ?? ''} ${e.message.slice(0, 120)}`);
      json(res, 502, { error: 'llm_failed', status: e.status ?? null });
    }
  }

  // AI whole-sentence scene picture (user feedback "I want the picture to show the entire
  // sentence"): opt-in per sentence, strictly rate-limited since each call
  // costs real time (~10s) and real money, unlike the free instant fast
  // layer. The sentence is the only thing sent — same privacy rule as
  // handleJudge — never logged.
  async function handleGenerateScene(req: IncomingMessage, res: ServerResponse) {
    let body: { room?: unknown; sentence?: unknown };
    try {
      body = JSON.parse(await readBody(req, MAX_SCENE_BODY));
    } catch {
      return json(res, 400, { error: 'bad_request' });
    }
    if (!judgeIpLimit.take(req.socket.remoteAddress ?? '?')) return json(res, 429, { error: 'rate_limited' });
    const room = typeof body.room === 'string' ? body.room : '';
    if (!rooms.isLive(room)) return json(res, 403, { error: 'no_live_session' });
    if (!opts.imagegen) return json(res, 503, { error: 'imagegen_disabled' });
    if (!sceneGenLimit.take(room)) return json(res, 429, { error: 'rate_limited' });
    const sentence = typeof body.sentence === 'string' ? body.sentence.trim() : '';
    if (!sentence || sentence.length > 300) return json(res, 400, { error: 'bad_request' });
    const started = Date.now();
    try {
      // Two-step generation: feeding an idiom straight to the image model draws it
      // literally (confirmed live — "I'm running late" drew someone
      // sitting). The chat model already resolves idioms correctly (same
      // one the judge layer uses), so it rewrites the sentence into a
      // literal visual description first — best-effort: if that step fails
      // or there's no chat model configured, fall back to the raw sentence
      // rather than failing the whole request.
      let description = sentence;
      if (opts.llm) {
        try {
          description = (await chatComplete(opts.llm, buildDescribeSceneMessages(sentence), opts.fetchImpl)).trim() || sentence;
        } catch {
          // Fall back to the raw sentence — still worth trying to draw something.
        }
      }
      const raw = await generateImage(opts.imagegen, buildScenePrompt(description), opts.fetchImpl);
      const url = parseSceneGenOutput(raw);
      const ms = Date.now() - started;
      log(`generate-scene ${url ? 'ok' : 'empty'} ${ms}ms`);
      json(res, 200, { url, ms });
    } catch (err) {
      const e = err as LlmError;
      log(`generate-scene failed ${Date.now() - started}ms: ${e.status ?? ''} ${e.message.slice(0, 120)}`);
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
