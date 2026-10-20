# End-to-end tests: two phones in one browser

Uses Playwright to open two phone-sized windows (tutor side, learner side), going through the real relay server, with the AI layer using a local fake model (`mock-llm.mjs`, free, no key needed). Covers: pairing by code, picture sync, ✓ ✗ Didn't get it, the AI withdrawing a misleading picture (idioms), swap picture, drawing-board sync, the learner's ?, and cards and word bank stored only on the learner's phone.

```bash
# One-time: install Playwright and browsers (not added to project dependencies; install as needed)
npm i -D --no-save playwright && npx playwright install chromium

# 1. Build the web version
cd apps/mobile && npx expo export --platform web --output-dir ../../e2e/web && cd ../..
# 2. Start three services (three terminals, or in the background)
node e2e/mock-llm.mjs                                   # fake model :9911
PICTOCONNECT_AI_API_KEY=test PICTOCONNECT_AI_BASE_URL=http://127.0.0.1:9911/v1 PICTOCONNECT_AI_MODEL=mock npm run server   # relay :8787
npx serve e2e/web -l 8081                               # web version :8081 (or python3 -m http.server 8081 -d e2e/web)
# 3. Run
node e2e/bridge.e2e.mjs        # screenshots in e2e/screenshots/
```
