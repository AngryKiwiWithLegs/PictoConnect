# Architecture

## One diagram

```
 老师手机                         中转（apps/server）                 学习者手机
 ─────────                        ─────────────────                  ──────────
 说一句英语                                                           词库（只在这里）
   │                                                                  卡片（只在这里）
   ▼                                                                       │
 快层：本机规则配图（<1ms）── frame 事件 ──▶ 盖序号、广播 ──▶ 同一画面 ◀────┘ 加入时只发词的状态
   │                                                                  ✓ 没懂 ✗ / 点圈 / 画 / ？
   └─ POST /api/judge ──▶ AI 代理 ──▶ 任一 OpenAI 兼容模型（默认 Agnes）
                     ◀── raw answer ◀──
 老师手机校验、合并，有改进就再发一个 frame 事件（慢层，1–2 秒）
```

两部手机都把同一串事件喂给同一个纯函数 `reduceSession()`，所以画面永远一致。中转只做三件事：配对、给事件盖序号并转发、替手机调用模型（这样密钥不进 App）。它不落盘，房间在两部手机都离开 10 分钟后被忘掉。

## Fast and slow layers

| | Fast layer (`judgeByRules`) | Slow layer (`/api/judge` + `applyJudge`) |
|---|---|---|
| 在哪跑 | 老师手机本机 | 模型服务商 |
| Speed | Instant | 1–2 seconds (to be measured) |
| What it does | Lemmatization, function-word list, question words, label lookup, ranking by "concrete noun > action > feeling", highlights at most 1 new word | Understands context: idioms, ambiguous words, whether to add a picture, which object to circle |
| On failure | No matching picture means no picture (no_match) | Timeout, quota used up, invalid answer → keep the fast layer's result |

AI 的回答在手机上逐项校验（`parseJudgeOutput`）：图必须在候选里，突出的词必须是这句话里的实义词且不超过 2 个，圈的对象必须是这张图上的。老师手动"换一张"之后，迟到的 AI 结果不会覆盖老师的选择；迟到的旧句结果也不会把屏幕拉回旧句。

## Which data goes where

| Data | Stored where | Does it leave the device |
|---|---|---|
| 学习者词库、卡片 | 学习者手机 | 不会。加入课堂时只把"词 → unseen / learning / mastered"发给老师手机，课后老师手机不保存 |
| 画板笔迹、？、✓ ✗ 没懂 | 课堂期间在两部手机和中转内存 | 只经过中转，不落盘，不发给模型 |
| 老师说的句子 | 课堂期间在两部手机和中转内存 | 配置了 AI 时：句子文本、这句话里实义词的状态、候选图的标签发给模型 |
| 学习者母语录音（预留） | 学习者手机 | 永远不会 |
| Relay logs | Server console | Only AI call durations and failure codes, never sentences |

## Sync protocol (`packages/core/src/protocol.ts`)

每个动作是一条带 id 的小事件：`utterance`（老师的句子）、`frame`（画面）、`swap`（换一张，单独记录以便以后统计换图率）、`tap`（点圈或点词，长按为慢速）、`response`（✓ ✗ 没懂）、`ask`（？）、`stroke` / `undo` / `clear`（画板）、`say`（我要说，预留）、`pause`、`lexicon`（学习者加入时发的词状态）。

- 本机先应用（乐观更新），中转盖序号后广播回来，按 id 去重。
- 断线时事件进发件箱，重连（带 peerId）后补发，中转重放全部日志。
- 协议与传输方式无关：现在走 WebSocket 中转，以后同一 Wi-Fi 或蓝牙直连只换传输层。
- 声音只从学习者手机（或唯一那部手机）出来，避免两部手机同时朗读产生回声；两边都会亮圈和震动。

## Mastery state (`packages/core/src/lexicon.ts`)

- unseen → learning：课堂上该词被突出，并且学习者有真实回应（点圈听读、✓、✗、在画板上画）；"没懂"和沉默不算。或者自学答对一次。
- learning → mastered: only counts self-study questions with at least 3 options — 3 correct answers in a row, at least 2 different pictures or question types, and at least 20 hours between the first and last. All three numbers are in `DEFAULT_MASTERY` and will be adjusted after trials.
- mastered → learning: a wrong answer in review. "I don't know" isn't wrong; it only resets the streak.
- Classroom signals never make a word mastered (the chance of guessing a two-choice question right 3 times in a row is 1/8).

## Content packs (`content/packs/<id>/pack.json`)

```jsonc
{
  "id": "dev-core", "version": "0.1.0", "name": "...",
  "assets": [{
    "id": "cup-with-straw", "kind": "image", "label": "cup",
    "words": ["cup", "drink", "juice"],   // words this picture can stand for (search index)
    "actions": ["drink"],                  // which of them are actions (ranked after concrete nouns)
    "concept": "object", "scenes": ["food"],
    "targets": [{ "label": "cup", "box": { "x": 0.06, "y": 0.06, "w": 0.88, "h": 0.88 } }],  // circlable objects
    "source": { "origin": "...", "license": "MIT" }, "styleVersion": "dev-fluent-flat", "review": "approved",
    "svg": "<svg ...>"                     // or "uri"
  }]
}
```

Assets are always referenced by id, so swapping pictures, styles or models never affects the word bank. Adding a content pack = adding an entry to `packs` in `apps/mobile/src/content.ts`.

## How much English is shown (`packages/core/src/display.ts`)

When the learner has seen fewer than 10 words: picture + one word; 10 to 40: picture + the two words around the key word; over 40: the whole sentence. The thresholds are in `LEVEL_THRESHOLDS`. With no highlighted word, the whole sentence is shown.
