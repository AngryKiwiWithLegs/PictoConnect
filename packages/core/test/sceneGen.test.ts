import { describe, expect, it } from 'vitest';
import { buildDescribeSceneMessages, buildScenePrompt, parseSceneGenOutput, SCENE_STYLE_SUFFIX } from '../src/sceneGen';

describe('buildScenePrompt', () => {
  it('appends the fixed style suffix so every generated scene looks consistent', () => {
    const p = buildScenePrompt('A person eats a red apple.');
    expect(p).toContain('A person eats a red apple.');
    expect(p).toContain(SCENE_STYLE_SUFFIX);
  });
});

describe('buildDescribeSceneMessages', () => {
  it('asks the chat model to resolve idioms into a literal, concrete description', () => {
    const msgs = buildDescribeSceneMessages("Sorry, I'm running late.");
    expect(msgs[0]).toMatchObject({ role: 'system' });
    expect(msgs[0]!.content).toContain('idiom');
    expect(msgs[1]).toEqual({ role: 'user', content: "Sorry, I'm running late." });
  });
});

describe('parseSceneGenOutput', () => {
  it('reads a URL result', () => {
    expect(parseSceneGenOutput({ data: [{ url: 'https://example.com/a.png' }] })).toBe('https://example.com/a.png');
  });

  it('reads a base64 result as a data URI', () => {
    const b64 = 'x'.repeat(200);
    expect(parseSceneGenOutput({ data: [{ b64_json: b64 }] })).toBe(`data:image/png;base64,${b64}`);
  });

  it('returns null for an empty or malformed reply', () => {
    expect(parseSceneGenOutput({ data: [] })).toBeNull();
    expect(parseSceneGenOutput({})).toBeNull();
    expect(parseSceneGenOutput(null)).toBeNull();
    expect(parseSceneGenOutput({ data: [{ url: 'not-a-url' }] })).toBeNull();
  });
});
