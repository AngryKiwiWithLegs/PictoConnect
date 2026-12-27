# AI models: free models during development

## Why they're easy to swap

The relay only speaks the OpenAI-compatible `/chat/completions` API, and there are only three settings:

```bash
PICTOCONNECT_AI_BASE_URL=https://apihub.agnes-ai.com/v1
PICTOCONNECT_AI_MODEL=agnes-3.0-flash
PICTOCONNECT_AI_API_KEY=...
```

Most platforms offer this API, so switching models = changing these three lines, not the code. Without a key the AI layer turns off and the bridge uses local rules only, which still works.

## Default: Agnes 3.0 Flash (Sapiens AI, Singapore)

- API address `https://apihub.agnes-ai.com/v1`, OpenAI-compatible.
- Model name `agnes-3.0-flash`. **This name comes from a third-party guide, not official docs**; confirm it in the Agnes console once you have a key.
- Price: third-party reports list $0.05 per million input tokens and $0.15 per million output tokens, and say it's currently in a free period. The free period will end; then just switch providers.
- Supports text and image input and function calling. Image input may come in handy later for "auto-labeling the tutor's live photos".

Each call is small: system prompt + 3 examples + one sentence, about 1–2 thousand tokens, with an answer of a few dozen tokens.

## Alternatives (also OpenAI-compatible; check each provider's site for free quotas)

| Platform | BASE_URL |
|---|---|
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai/` |
| Groq | `https://api.groq.com/openai/v1` |
| OpenRouter (pick models with `:free`) | `https://openrouter.ai/api/v1` |
| Self-hosted open-source models (vLLM, Ollama, etc.) | your address + `/v1` |

If a provider doesn't support `response_format`, keep `PICTOCONNECT_AI_JSON_MODE=false` (the default); the prompt itself asks for JSON only, and parsing tolerates code blocks and extra text.

## How to choose: compare with a test set, not by feel

```bash
npm run eval -- --ai
```

Run it once for each model and compare: whether the highlighted word is right, the share of wrong pictures, coverage, p50 latency and failure count. The fast layer is already instant and the AI is the second layer, so its latency has to be within about 2 seconds to be useful; with a model that's too slow, the tutor has already said the next sentence by the time the result arrives.

## Privacy rules (this matters more than saving money)

**Sent with each picture check**: the English sentence the tutor said, the state of the content words in it (unseen / learning / mastered), and the candidate pictures' labels. **Never sent**: the learner's cards, full word bank or practice history.

Three features send something else, each only when a person uses it: the in-app microphone sends the audio clip, photo labeling sends that photo, and the sparkle button on the drawing board sends the drawing.

Free quotas often use your data to train models, and the plan says this is "not accepted in principle". So go in two steps:

1. **During development**: only send the test sentences in `eval/sentences.json` to free models; these sentences contain no one's information.
2. **Before real use with a classmate**: read the chosen platform's terms and confirm two things: whether API data is used for training, and how long it's kept. If you can't confirm, leave the key blank in real classes (local rules only), or switch to a provider that clearly doesn't train.

In real classes, what the tutor says may touch on sensitive things like doctor visits and family, and the learner may be a minor. Don't skip this step.
