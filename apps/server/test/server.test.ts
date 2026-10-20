import { afterEach, describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, type ServerMessage } from '@pictoconnect/core';
import WebSocket from 'ws';
import { Rooms } from '../src/rooms';
import { startServer } from '../src/server';

type Started = Awaited<ReturnType<typeof startServer>>;
let server: Started | null = null;
const sockets: WebSocket[] = [];

afterEach(async () => {
  for (const s of sockets.splice(0)) s.terminate();
  await server?.close();
  server = null;
});

async function start(opts: Partial<Parameters<typeof startServer>[0]> = {}) {
  server = await startServer({ port: 0, llm: null, log: () => {}, ...opts });
  return server;
}

/** A test phone: collects every server message. */
async function phone(port: number) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  sockets.push(ws);
  const inbox: ServerMessage[] = [];
  const waiters: (() => void)[] = [];
  ws.on('message', (d) => {
    inbox.push(JSON.parse(String(d)));
    waiters.splice(0).forEach((w) => w());
  });
  await new Promise((r) => ws.once('open', r));
  const next = async <T extends ServerMessage['t']>(t: T): Promise<Extract<ServerMessage, { t: T }>> => {
    for (;;) {
      const i = inbox.findIndex((m) => m.t === t);
      if (i >= 0) return inbox.splice(i, 1)[0] as Extract<ServerMessage, { t: T }>;
      await new Promise<void>((r) => waiters.push(r));
    }
  };
  return { ws, inbox, next, send: (m: unknown) => ws.send(JSON.stringify(m)) };
}

describe('relay', () => {
  it('pairs tutor and learner by code and relays events in order to both', async () => {
    const { port } = await start();
    const tutor = await phone(port);
    tutor.send({ t: 'create', v: PROTOCOL_VERSION });
    const created = await tutor.next('joined');
    expect(created.room).toMatch(/^\d{4}$/);
    expect(created.role).toBe('tutor');

    const learner = await phone(port);
    learner.send({ t: 'join', v: PROTOCOL_VERSION, room: created.room, role: 'learner' });
    const joined = await learner.next('joined');
    expect(joined.peers.sort()).toEqual(['learner', 'tutor']);

    tutor.send({ t: 'event', event: { type: 'utterance', id: 'e1', utteranceId: 'u1', text: 'This is my cup.' } });
    learner.send({ t: 'event', event: { type: 'response', id: 'e2', utteranceId: 'u1', value: 'yes' } });
    const seen = [(await tutor.next('event')).env, (await tutor.next('event')).env];
    const seenL = [(await learner.next('event')).env, (await learner.next('event')).env];
    expect(seen.map((e) => e.seq)).toEqual([1, 2]);
    expect(seen.map((e) => e.from)).toEqual(['tutor', 'learner']);
    expect(seenL).toEqual(seen);
  });

  it('replays the log on reconnect with the same peerId and refuses a third phone', async () => {
    const { port } = await start();
    const tutor = await phone(port);
    tutor.send({ t: 'create', v: PROTOCOL_VERSION });
    const { room } = await tutor.next('joined');
    const learner = await phone(port);
    learner.send({ t: 'join', v: PROTOCOL_VERSION, room, role: 'learner' });
    const { peerId } = await learner.next('joined');
    tutor.send({ t: 'event', event: { type: 'clear', id: 'c1' } });
    await learner.next('event');

    const stranger = await phone(port);
    stranger.send({ t: 'join', v: PROTOCOL_VERSION, room, role: 'learner' });
    expect((await stranger.next('error')).code).toBe('room_full');

    learner.ws.close();
    const back = await phone(port);
    back.send({ t: 'join', v: PROTOCOL_VERSION, room, role: 'learner', peerId });
    const rejoined = await back.next('joined');
    expect(rejoined.log.map((e) => e.event.id)).toEqual(['c1']);
  });

  it('rejects unknown rooms, old protocol versions and malformed events', async () => {
    const { port } = await start();
    const p = await phone(port);
    p.send({ t: 'join', v: PROTOCOL_VERSION, room: '0000', role: 'learner' });
    expect((await p.next('error')).code).toBe('no_room');
    p.send({ t: 'create', v: 999 });
    expect((await p.next('error')).code).toBe('bad_version');
    p.send({ t: 'create', v: PROTOCOL_VERSION });
    await p.next('joined');
    p.send({ t: 'event', event: { type: 'hack', id: 'x' } });
    expect((await p.next('error')).code).toBe('bad_message');
  });
});

describe('rooms', () => {
  it('forgets a room after both phones have been gone long enough', () => {
    let now = 0;
    const rooms = new Rooms({ idleMs: 1000, now: () => now });
    const { room, peer } = rooms.create(() => {});
    rooms.leave(room, peer);
    now = 999;
    rooms.sweep();
    expect(rooms.get(room.code)).toBeDefined();
    now = 1000;
    rooms.sweep();
    expect(rooms.get(room.code)).toBeUndefined();
  });

  it('lets a new phone take a slot that has been disconnected for a while', () => {
    let now = 0;
    const rooms = new Rooms({ takeoverMs: 100, now: () => now });
    const { room } = rooms.create(() => {});
    const first = rooms.join(room.code, 'learner', () => {});
    if (!first.ok) throw new Error('join failed');
    rooms.leave(room, first.peer);
    expect(rooms.join(room.code, 'learner', () => {}).ok).toBe(false);
    now = 100;
    expect(rooms.join(room.code, 'learner', () => {}).ok).toBe(true);
  });
});

describe('/api/judge', () => {
  const llm = { baseUrl: 'https://llm.test/v1', apiKey: 'secret', model: 'free-model', timeoutMs: 1000 };
  const request = { sentence: 'This is my cup.', recent_turns: [], learner_lexicon: { cup: 'unseen' }, candidates: [] };

  async function liveRoom(port: number) {
    const tutor = await phone(port);
    tutor.send({ t: 'create', v: PROTOCOL_VERSION });
    return (await tutor.next('joined')).room;
  }

  const post = (port: number, body: unknown) =>
    fetch(`http://127.0.0.1:${port}/api/judge`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });

  it('only serves live sessions', async () => {
    const { port } = await start({ llm });
    expect((await post(port, { room: '1234', request })).status).toBe(403);
  });

  it('limits guessing room codes from one address', async () => {
    const { port } = await start({ llm, judgePerMinute: 2 });
    const codes = await Promise.all(['0001', '0002', '0003', '0004', '0005'].map((room) => post(port, { room, request })));
    expect(codes.map((r) => r.status)).toContain(429);
  });

  it('says so when the AI layer is off', async () => {
    const { port } = await start();
    const room = await liveRoom(port);
    expect((await post(port, { room, request })).status).toBe(503);
  });

  it('forwards to the provider and returns the raw reply for the phone to validate', async () => {
    let auth = '';
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      auth = (init.headers as Record<string, string>).authorization!;
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"image_id":null}' } }] }));
    }) as unknown as typeof fetch;
    const { port } = await start({ llm, fetchImpl });
    const room = await liveRoom(port);
    const res = await post(port, { room, request });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ raw: '{"image_id":null}', model: 'free-model' });
    expect(auth).toBe('Bearer secret');
  });

  it('rate-limits per room and reports provider failures', async () => {
    const fetchImpl = (async () => new Response('quota exceeded', { status: 429 })) as unknown as typeof fetch;
    const { port } = await start({ llm, fetchImpl, judgePerMinute: 1 });
    const room = await liveRoom(port);
    const first = await post(port, { room, request });
    expect(first.status).toBe(502);
    expect(await first.json()).toEqual({ error: 'llm_failed', status: 429 });
    expect((await post(port, { room, request })).status).toBe(429);
  });
});

describe('/api/recognize-sketch', () => {
  const llm = { baseUrl: 'https://llm.test/v1', apiKey: 'secret', model: 'free-model', timeoutMs: 1000 };
  const strokes = [{ strokeId: 'a', from: 'tutor', points: [0, 0, 0.5, 0.5, 1, 1] }];

  async function liveRoom(port: number) {
    const tutor = await phone(port);
    tutor.send({ t: 'create', v: PROTOCOL_VERSION });
    return (await tutor.next('joined')).room;
  }

  const post = (port: number, body: unknown) =>
    fetch(`http://127.0.0.1:${port}/api/recognize-sketch`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
    });

  it('only serves live sessions', async () => {
    const { port } = await start({ llm });
    expect((await post(port, { room: '1234', strokes })).status).toBe(403);
  });

  it('says so when the AI layer is off', async () => {
    const { port } = await start();
    const room = await liveRoom(port);
    expect((await post(port, { room, strokes })).status).toBe(503);
  });

  it('rejects an empty or malformed stroke list', async () => {
    const { port } = await start({ llm });
    const room = await liveRoom(port);
    expect((await post(port, { room, strokes: [] })).status).toBe(400);
    expect((await post(port, { room, strokes: [{ strokeId: 'a', from: 'tutor', points: ['x'] }] })).status).toBe(400);
  });

  it('rasterizes the strokes and forwards the PNG to the provider, never the raw points', async () => {
    let sawImage = '';
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string) as { messages: { content: unknown }[] };
      const parts = body.messages[1]!.content as { type: string; image_url?: { url: string } }[];
      sawImage = parts.find((p) => p.type === 'image_url')!.image_url!.url;
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"candidates":["house"]}' } }] }));
    }) as unknown as typeof fetch;
    const { port } = await start({ llm, fetchImpl });
    const room = await liveRoom(port);
    const res = await post(port, { room, strokes });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ raw: '{"candidates":["house"]}' });
    expect(sawImage.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('reports provider failures', async () => {
    const fetchImpl = (async () => new Response('quota exceeded', { status: 429 })) as unknown as typeof fetch;
    const { port } = await start({ llm, fetchImpl });
    const room = await liveRoom(port);
    const res = await post(port, { room, strokes });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'llm_failed', status: 429 });
  });
});

describe('/api/generate-scene', () => {
  const imagegen = { baseUrl: 'https://llm.test/v1', apiKey: 'secret', model: 'agnes-image-2.5-flash', timeoutMs: 1000 };

  async function liveRoom(port: number) {
    const tutor = await phone(port);
    tutor.send({ t: 'create', v: PROTOCOL_VERSION });
    return (await tutor.next('joined')).room;
  }

  const post = (port: number, body: unknown) =>
    fetch(`http://127.0.0.1:${port}/api/generate-scene`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
    });

  it('only serves live sessions', async () => {
    const { port } = await start({ imagegen });
    expect((await post(port, { room: '1234', sentence: 'I eat an apple.' })).status).toBe(403);
  });

  it('says so when scene generation is off', async () => {
    const { port } = await start();
    const room = await liveRoom(port);
    expect((await post(port, { room, sentence: 'I eat an apple.' })).status).toBe(503);
  });

  it('rejects an empty or too-long sentence', async () => {
    const { port } = await start({ imagegen });
    const room = await liveRoom(port);
    expect((await post(port, { room, sentence: '' })).status).toBe(400);
    expect((await post(port, { room, sentence: 'x'.repeat(400) })).status).toBe(400);
  });

  it('sends the sentence (with the style suffix) to the image endpoint and returns the URL', async () => {
    let seenUrl = '';
    let seenPrompt = '';
    const fetchImpl = (async (url: string, init: RequestInit) => {
      seenUrl = url;
      seenPrompt = (JSON.parse(init.body as string) as { prompt: string }).prompt;
      return new Response(JSON.stringify({ data: [{ url: 'https://cdn.test/scene.png' }] }));
    }) as unknown as typeof fetch;
    const { port } = await start({ imagegen, fetchImpl });
    const room = await liveRoom(port);
    const res = await post(port, { room, sentence: 'I eat an apple.' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ url: 'https://cdn.test/scene.png' });
    expect(seenUrl).toBe('https://llm.test/v1/images/generations');
    expect(seenPrompt).toContain('I eat an apple.');
  });

  it('reports provider failures', async () => {
    const fetchImpl = (async () => new Response('quota exceeded', { status: 429 })) as unknown as typeof fetch;
    const { port } = await start({ imagegen, fetchImpl });
    const room = await liveRoom(port);
    const res = await post(port, { room, sentence: 'I eat an apple.' });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'llm_failed', status: 429 });
  });

  it('rate-limits scene generations per room, far stricter than judge calls', async () => {
    const fetchImpl = (async () => new Response(JSON.stringify({ data: [{ url: 'https://cdn.test/scene.png' }] }))) as unknown as typeof fetch;
    const { port } = await start({ imagegen, fetchImpl, sceneGenPerMinute: 1 });
    const room = await liveRoom(port);
    expect((await post(port, { room, sentence: 'I eat an apple.' })).status).toBe(200);
    expect((await post(port, { room, sentence: 'I eat an apple.' })).status).toBe(429);
  });

  it('rewrites the sentence through the chat model first, and draws the rewrite — not the raw idiom (plan verified live: feeding an idiom straight to the image model drew it literally)', async () => {
    const llm = { baseUrl: 'https://llm.test/v1', apiKey: 'secret', model: 'agnes-3.0-flash', timeoutMs: 1000 };
    let seenImagePrompt = '';
    const fetchImpl = (async (url: string, init: RequestInit) => {
      if (url.endsWith('/chat/completions')) {
        return new Response(JSON.stringify({ choices: [{ message: { content: 'A person hurries while checking a wristwatch.' } }] }));
      }
      seenImagePrompt = (JSON.parse(init.body as string) as { prompt: string }).prompt;
      return new Response(JSON.stringify({ data: [{ url: 'https://cdn.test/scene.png' }] }));
    }) as unknown as typeof fetch;
    const { port } = await start({ imagegen, llm, fetchImpl });
    const room = await liveRoom(port);
    const res = await post(port, { room, sentence: "Sorry, I'm running late." });
    expect(res.status).toBe(200);
    expect(seenImagePrompt).toContain('A person hurries while checking a wristwatch.');
    expect(seenImagePrompt).not.toContain('running late');
  });

  it('falls back to the raw sentence if the rewrite step fails, instead of failing the whole request', async () => {
    const llm = { baseUrl: 'https://llm.test/v1', apiKey: 'secret', model: 'agnes-3.0-flash', timeoutMs: 1000 };
    let seenImagePrompt = '';
    const fetchImpl = (async (url: string, init: RequestInit) => {
      if (url.endsWith('/chat/completions')) return new Response('quota exceeded', { status: 429 });
      seenImagePrompt = (JSON.parse(init.body as string) as { prompt: string }).prompt;
      return new Response(JSON.stringify({ data: [{ url: 'https://cdn.test/scene.png' }] }));
    }) as unknown as typeof fetch;
    const { port } = await start({ imagegen, llm, fetchImpl });
    const room = await liveRoom(port);
    const res = await post(port, { room, sentence: 'I eat an apple.' });
    expect(res.status).toBe(200);
    expect(seenImagePrompt).toContain('I eat an apple.');
  });
});
