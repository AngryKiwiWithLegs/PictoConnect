# Roadmap (solo developer edition)

Principle: communication first. Each step makes the Bridge more reliable before moving up the Ladder, and each step is calibrated against real use with my classmate, not imagination.

## M0 Skeleton ✅ (done)

- [x] monorepo: `packages/core` (pure logic), `apps/server` (relay + AI proxy), `apps/mobile` (Expo)
- [x] Data structures: assets, item states, cards, content packs; the sync event protocol (the "interfaces" of stage 0 in the doc)
- [x] Fast-layer picture matching + key-word rules; AI slow layer (OpenAI-compatible, Agnes by default), output validation, fall back to the fast layer on failure
- [x] Mastery state machine (class can only push to learning; mastered only counts self-study questions with ≥3 options)
- [x] ~~Pairing two phones (QR code / 4-digit number)~~ → **changed to one phone** (see "Single-device" below); the event protocol, reconnecting and offline mode are all kept
- [x] Class screen: whole sentence in purple (each word tappable) + picture + circle, ✓ Didn't get it ✗, ?, shared drawing board, swap picture, pause, new-word count cue
- [x] Word bank and cards saved locally; help card
- [x] Test set (63 sentences at first, 330 now) + eval script; unit tests; an end-to-end test of one whole lesson in the browser (rewritten for one phone on 2026-12-27)

### Single-device ✅ (2026-10-14)

Two people share one phone, like a "translator with pictures", with no more pairing. Changes:

- [x] Removed role selection, joining a room and the QR code; `TutorSession` + `LearnerSession` merged into one `Session`
- [x] `signalsFor` no longer filters by `from` — on one phone every reaction is the learner's, so filtering as before would mean never learning anything
- [x] Drawing-board color changed from "which phone" to a switchable pen at the top; the color still shows who drew it
- [x] The app still opens a relay room with only itself in it: the server's AI endpoints only serve "rooms with someone in them"; this is how authorization works, not pairing
- [x] Fixed two leftovers from two phones (2026-12-27): ✓ ✗ Didn't get it now tells the speaker what to do next and turns the swap button red, and a line keeps the colour of the pen that drew it
- [x] "Point at the right picture" and practice no longer offer the same drawing twice under two ids (2026-12-27)
- [x] Without consent the lesson never connects to the relay (2026-12-27)
- [ ] Two people taking turns on the same screen: test whether the pace feels smooth (handing the phone over, who presses ✓ first)

## M1 Really using it with my classmate (suggested 2–4 weeks)

Goal: use it with my classmate two or three times a week, with the Bridge holding up in real situations.

- [x] A signed Android app with its own icon that installs without Expo Go, tried on an emulator before each release (2026-12-27)
- [ ] Get it running on a real phone (the Android app or Expo Go), and note where it gets stuck the first time
- [ ] Get an Agnes key, run `npm run eval -- --ai`, and note the four metrics and latency; confirm the model name and data policy (see ai-providers.md)
- [ ] Pin down the 2–3 scenes my classmate needs most and fill in pictures by scene (pick from Fluent Emoji first, and record gaps)
- [x] **Swap and missing-picture log**: log each no_match and "Swap picture" locally (only the English sentence and picture id), exportable as a list, as a to-do for filling pictures; later it could turn straight into GitHub issues
- [x] Check the picture library word by word, match common phrases before single words, and make the eval load the same packs as the app (2026-12-27)
- [ ] Add sentences actually said in class (with personal information removed) to `eval/sentences.json`, so the eval reflects reality
- [ ] Deploy the relay to a free host (so it works off the same Wi-Fi), with the app pointing to it via `EXPO_PUBLIC_SERVER_URL`
- [x] Import the tutor's own picture library: write `scripts/import-pack.ts` (reads a folder + a label sheet → content pack), verifying the license picture by picture
- [x] Choose a license: code is all rights reserved (2026-12-27); pictures and word lists keep their own licenses

After each use, note three things: where it got stuck, how many times a picture was swapped, and how many times Didn't get it was pressed. These three numbers matter more than any feature.

## M2 The first step on the Ladder

- [x] Card practice: opening "Me" goes straight to a task; word-picture matching with 2 → 3 → 4 choices, with "I don't know"
- [x] Spaced review: schedule reviews with an open-source FSRS implementation (like ts-fsrs) instead of inventing one
- [ ] Pick distractors by scene and category (dog with cat, not car)
- [x] **Preset base (core word-and-picture pack)**: import NGSL (2,818 common everyday words covering about 92% of everyday English, CC BY-SA 4.0), with the AI layer matching each word to a picture in the library; words with no match aren't forced and go into the missing-picture list `content/wordlists/ngsl-gaps.json`. `npm run pack:ngsl` reruns it
- [ ] When the answer is wrong, show the correct picture, circle, word and sound together, without saying "wrong"
- [x] **"I want to say" board** (29 phrases, each with a picture since 2026-12-27): the most common needs (pain, toilet, water, help, say it again, slower, numbers, time). Tap once to read it aloud in English for the person in front of you. The `say` event in the protocol is already reserved
- [ ] Fully offline: without a network the AI layer is skipped automatically (already works); then see whether dictation should also move on-device
- [ ] Dedicated speech recognition: evaluate expo-speech-recognition (needs a development build, not Expo Go) or on-device Whisper; until then use the system keyboard's dictation

## After M3 (following the plan's stages 2–4)

- [ ] Question-word symbol cards, nouns with a question mark, short statements; questions from the dependency graph
- [x] Live photos + AI labeling on the spot (used only on this phone, in this class)
- [x] AI sketch recognition: offer 3–4 candidate pictures, and the learner taps ✓
- [ ] Short verb animations (batch pre-generated, reviewed and cached during lesson prep)
- [ ] Consistent style: brand layer required; style transfer optional, and core symbols are never transferred
- [ ] Learner's native-language recordings (field already reserved): stored on-device only
- [ ] Speaking and pronunciation judgment

## Two gates (written as observable conditions; the numbers are initial assumptions)

- **Gate 1, the Bridge is usable**: coverage of real sentences ≥ 80%; wrong-picture rate ≤ 5%; AI layer p50 latency ≤ 2 seconds; the number of times the same learner presses "Didn't get it" per class goes down over the classes.
- **Gate 2, the Ladder is usable**: opened at least 3 days a week without a reminder; retention on ≥3-option questions after one week ≥ 60%.
