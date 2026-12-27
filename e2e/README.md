# End-to-end test: one lesson on one phone

Uses Playwright to run a whole lesson in one phone-sized window, through the real relay server, with a local stand-in for the AI model (`mock-llm.mjs`: free, no key needed).

Covers: consent and the first-run demo, picture and whole sentence, ✓ and "Didn't get it", a known phrase showing no picture, the AI removing a wrong picture, swap, pointing at one of three, the drawing board and undo, "?", "I want to say", the saved word list, and that the app never connects after "Not now".

```bash
# One-time: install Playwright and its browser (not added to the project's dependencies)
npm i -D --no-save playwright && npx playwright install chromium

# 1. Build the web version, pointed at the local relay
cd apps/mobile && EXPO_PUBLIC_SERVER_URL=http://localhost:8787 npx expo export --clear --platform web --output-dir ../../e2e/web && cd ../..
# 2. Start three services (three terminals, or in the background)
node e2e/mock-llm.mjs                                   # stand-in model :9911
PICTOCONNECT_AI_API_KEY=test PICTOCONNECT_AI_BASE_URL=http://127.0.0.1:9911/v1 PICTOCONNECT_AI_MODEL=mock npm run server   # relay :8787
npx serve e2e/web -l 8081                               # web version :8081 (or python3 -m http.server 8081 -d e2e/web)
# 3. Run
node e2e/bridge.e2e.mjs        # screenshots in e2e/screenshots/
```
