import { describe, expect, it } from 'vitest';
import { applyJudge, buildJudgeMessages, extractJson, framesDiffer, judgeRequestFor, parseJudgeOutput } from '../src/ai';
import { chatComplete, generateImage, LlmError } from '../src/llm';
import { judgeByRules } from '../src/match';
import { index } from './fixtures';

// An idiom that expressions.ts does not list, so the rules get it wrong and
// the AI layer has something to veto.
const rules = judgeByRules({ utteranceId: 'u', sentence: "Sorry, I'm running errands.", lexicon: {}, index });
const req = judgeRequestFor(rules, ['Hello.'], {}, index);

describe('judge request', () => {
  it('sends only the sentence, word states of this sentence and candidate labels', () => {
    expect(req).toEqual({
      sentence: "Sorry, I'm running errands.",
      recent_turns: ['Hello.'],
      learner_lexicon: { sorry: 'unseen', run: 'unseen', errands: 'unseen' },
      candidates: [{ id: 'person-running', label: 'person', words: ['run'], objects: ['person'] }],
    });
    const msgs = buildJudgeMessages(req);
    expect(msgs[0]!.role).toBe('system');
    expect(msgs.at(-1)!.content).toBe(JSON.stringify(req));
  });
});

describe('parseJudgeOutput', () => {
  it('accepts fenced JSON and <think> blocks', () => {
    expect(extractJson('<think>hmm {no}</think>```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('no json here')).toBeNull();
  });

  it('rejects invented image ids', () => {
    expect(parseJudgeOutput('{"image_id":"made-up","highlight_words":[],"fallback":"none","confidence":0.9}', req, index)).toBeNull();
  });

  it('drops function words, unknown words and extra highlights; maps surface forms to lemmas', () => {
    const r = judgeByRules({ utteranceId: 'u', sentence: 'The dogs and the cat and the bus.', lexicon: {}, index });
    const rq = judgeRequestFor(r, [], {}, index);
    const out = parseJudgeOutput(
      JSON.stringify({ image_id: 'dog', highlight_words: ['the', 'dogs', 'cat', 'bus', 'zebra'], circle_targets: ['dog', 'tail'], confidence: 3, fallback: 'none' }),
      rq,
      index,
    )!;
    expect(out.highlight_words).toEqual(['dog', 'cat']);
    expect(out.circle_targets).toEqual(['dog']);
    expect(out.confidence).toBe(1);
  });

  it('a null image means no_match', () => {
    const out = parseJudgeOutput('{"image_id":null,"highlight_words":[],"fallback":"none","confidence":0.6}', req, index)!;
    expect(out.fallback).toBe('no_match');
  });
});

describe('applyJudge', () => {
  it('lets the AI veto a misleading picture (idiom)', () => {
    expect(rules.assetId).toBe('person-running');
    const out = parseJudgeOutput('{"image_id":null,"highlight_words":[],"dim_words":[],"circle_targets":[],"confidence":0.7,"fallback":"no_match"}', req, index)!;
    const merged = applyJudge(rules, out, {}, index);
    expect(merged.assetId).toBeNull();
    expect(merged.fallback).toBe('no_match');
    expect(merged.highlight).toEqual([]);
    expect(merged.source).toBe('ai');
    expect(framesDiffer(rules, merged)).toBe(true);
  });
});

describe('chatComplete', () => {
  const cfg = { baseUrl: 'https://example.test/v1/', apiKey: 'k', model: 'm', timeoutMs: 50 };

  it('posts an OpenAI-compatible request and returns the content', async () => {
    let seen: { url: string; body: any; auth: string } | null = null;
    const fake = (async (url: string, init: RequestInit) => {
      seen = { url, body: JSON.parse(String(init.body)), auth: (init.headers as Record<string, string>).authorization! };
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    expect(await chatComplete({ ...cfg, jsonMode: true }, [{ role: 'user', content: 'hi' }], fake)).toBe('{"ok":true}');
    expect(seen!.url).toBe('https://example.test/v1/chat/completions');
    expect(seen!.auth).toBe('Bearer k');
    expect(seen!.body).toMatchObject({ model: 'm', temperature: 0, response_format: { type: 'json_object' } });
  });

  it('reports HTTP errors and timeouts as LlmError', async () => {
    const bad = (async () => new Response('quota', { status: 429 })) as unknown as typeof fetch;
    await expect(chatComplete(cfg, [], bad)).rejects.toMatchObject({ name: 'LlmError', status: 429 });
    const slow = ((_u: string, init: RequestInit) =>
      new Promise((_r, reject) => init.signal!.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))))) as unknown as typeof fetch;
    await expect(chatComplete(cfg, [], slow)).rejects.toBeInstanceOf(LlmError);
  });
});

describe('generateImage', () => {
  const cfg = { baseUrl: 'https://example.test/v1/', apiKey: 'k', model: 'agnes-image-2.5-flash', timeoutMs: 50 };

  it('posts to /images/generations with the prompt and returns the parsed reply', async () => {
    let seen: { url: string; body: any; auth: string } | null = null;
    const fake = (async (url: string, init: RequestInit) => {
      seen = { url, body: JSON.parse(String(init.body)), auth: (init.headers as Record<string, string>).authorization! };
      return new Response(JSON.stringify({ data: [{ url: 'https://cdn.test/a.png' }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const raw = await generateImage(cfg, 'a person eating an apple', fake);
    expect(raw).toEqual({ data: [{ url: 'https://cdn.test/a.png' }] });
    expect(seen!.url).toBe('https://example.test/v1/images/generations');
    expect(seen!.auth).toBe('Bearer k');
    expect(seen!.body).toMatchObject({ model: 'agnes-image-2.5-flash', prompt: 'a person eating an apple', n: 1, size: '512x512' });
  });

  it('reports HTTP errors and timeouts as LlmError', async () => {
    const bad = (async () => new Response('quota', { status: 429 })) as unknown as typeof fetch;
    await expect(generateImage(cfg, 'x', bad)).rejects.toMatchObject({ name: 'LlmError', status: 429 });
    const slow = ((_u: string, init: RequestInit) =>
      new Promise((_r, reject) => init.signal!.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))))) as unknown as typeof fetch;
    await expect(generateImage(cfg, 'x', slow)).rejects.toBeInstanceOf(LlmError);
  });
});
