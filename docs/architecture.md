# Architecture

## One diagram

```
                     One phone (shared by two people)                      Relay (apps/server)
 ────────────────────────────────────────────                  ─────────────────
 The tutor says an English sentence (mic / dictation / typing)
   │
   ▼
 Fast layer: on-device rule matching (<1ms) ──▶ frame event ──▶ on the same screen:
   │                                        the whole sentence in purple (each word tappable), picture, circle
   │                                        below it the learner's ✓ Didn't get it ✗ / ? / drawing board
   │                                           │
   │                                           └─▶ word bank, cards (both only on this phone)
   │
   ├─ POST /api/stt ────────▶ proxy ──▶ Groq Whisper (dictation)
   ├─ POST /api/judge ──────▶ proxy ──▶ any OpenAI-compatible model (Agnes by default)
   └─ POST /api/generate-scene ─▶ proxy ──▶ first rewrites it as an idiom-free action description, then makes the whole-sentence picture
                            ◀── raw answer ◀──
 The phone validates and merges on-device, and sends another frame event if it's an improvement (slow layer, 1–2 seconds)
```

The phone feeds the events it produces to the pure function `reduceSession()`, and the screen is its output. The relay now only calls models on the phone's behalf (so the key stays out of the app); event forwarding is still in the protocol, but the app no longer pairs — it opens a room with only itself in it, purely because the server's AI endpoints only serve "rooms with someone in them". Without a network it falls back to the on-device rule layer automatically; the bridge still works, just without the AI layer's polish.

## Fast and slow layers

| | Fast layer (`judgeByRules`) | Slow layer (`/api/judge` + `applyJudge`) |
|---|---|---|
| Where it runs | On the phone | Model provider |
| Speed | Instant | 1–2 seconds (to be measured) |
| What it does | Phrase list, lemmatization, function-word list, question words, label lookup, ranking by "concrete noun > action > feeling", highlights at most 1 new word | Understands context: idioms the phrase list misses, ambiguous words, whether to add a picture, which object to circle |
| On failure | No matching picture means no picture (no_match) | Timeout, quota used up, invalid answer → keep the fast layer's result |

The AI's answer is validated item by item on the phone (`parseJudgeOutput`): the picture must be among the candidates, highlighted words must be content words from this sentence and no more than 2, and circled objects must be on this picture. After a manual "Swap picture", a late AI result won't override that choice; a late result for an old sentence won't pull the screen back to the old sentence either.

## Which data goes where

| Data | Stored where | Does it leave the device |
|---|---|---|
| Learner's word bank, cards | Locally on this phone | No. One phone is everything, with no sync at all |
| Drawing strokes, ?, ✓ ✗ Didn't get it | This phone's memory | Never sent to a model |
| The tutor's sentences | This phone's memory | When AI is configured: the sentence text, the state of its content words and the candidate pictures' labels go to the model; for a whole-sentence picture it also goes to the image model |
| Mic recordings | This phone's memory | When dictation is configured, sent to Groq Whisper for transcription; the learner's native-language recordings (reserved) never are |
| Relay logs | Server console | Only AI call durations and failure codes, never sentences |

## Sync protocol (`packages/core/src/protocol.ts`)

Each action is a small event with an id: `utterance` (the tutor's sentence), `frame` (the picture), `swap` (swap picture, recorded separately so the swap rate can be counted later), `tap` (tap a circle or word; long press for slow), `response` (✓ ✗ Didn't get it), `ask` (?), `stroke` / `undo` / `clear` (drawing board), `say` (I want to say, reserved), `pause`.

- Applied locally first (optimistic update); the relay stamps a sequence number and broadcasts it back, deduplicated by id. Disconnects don't affect the screen.
- The event stream is still the core of the protocol: on one phone it's the source of "undo, replay, never out of order", and the multi-device capability stays in the protocol rather than being deleted.
- Sound comes from this phone, together with the circle lighting up and a vibration — the plan's rule that "every piece of feedback is visual + audible + tactile".

## Mastery state (`packages/core/src/lexicon.ts`)

- unseen → learning: the word is highlighted and the learner responds for real on screen (tapping the circle to hear it, ✓, ✗, drawing on the board); "Didn't get it" and silence don't count. Or one correct answer in self-study.
- learning → mastered: only counts self-study questions with at least 3 options — 3 correct answers in a row, at least 2 different pictures or question types, and at least 20 hours between the first and last. All three numbers are in `DEFAULT_MASTERY` and will be adjusted after trials.
- mastered → learning: a wrong answer in review. "I don't know" isn't wrong; it only resets the streak.
- Classroom signals never make a word mastered (the chance of guessing a two-choice question right 3 times in a row is 1/8).

## Content packs (`content/packs/<id>/pack.json`)

```jsonc
{
  "id": "ngsl-core", "version": "0.1.0", "name": "...",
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

Assets are always referenced by id, so swapping pictures, styles or models never affects the word bank. Adding a content pack = adding an entry to `packs` in `apps/mobile/src/content.ts` (and to the list in `eval/run.ts`, so the eval measures what the app shows).

### Corrections by a person

Three of the four packs are generated by scripts, so their mistakes are fixed outside them, in two hand-written files that survive a rebuild:

- `packages/core/src/curation.ts`: per word, either the one picture to use (`arm` → a flexed arm, not a leg) or no picture at all (`cross`, `back`, `give`). Passed to `buildIndex(packs, CURATION)` by both the app and the eval.
- `packages/core/src/expressions.ts`: phrases matched before single words. Each has its own picture (`turn right` → an arrow) or none (`running late`), in which case the rest of the sentence decides. A phrase counts as one new word.

`icons-all` only indexes a picture under its full name plus the short names listed in `scripts/import-icons.ts`; taking any word out of a name made "floor" show a face rolling on the floor laughing.

## Builds without a relay

The downloadable APK is built without `EXPO_PUBLIC_SERVER_URL`. `hasServer()` in `apps/mobile/src/config.ts` is false there: the app skips the internet-consent screen, runs the session in `local` mode, and hides the photo button, the in-app microphone and the connection indicator.

## How much English is shown (`packages/core/src/display.ts`)

When the learner has seen fewer than 10 words: picture + one word; 10 to 40: picture + the two words around the key word; over 40: the whole sentence. The thresholds are in `LEVEL_THRESHOLDS`. With no highlighted word, the whole sentence is shown.
