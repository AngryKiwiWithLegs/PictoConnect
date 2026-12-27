# PictoConnect

**Pictures first, then English: a phone app for people whose language no translator or AI understands.**

Many languages, such as Rohingya, aren't covered by Google Translate, voice assistants or AI models. When someone who speaks only one of these languages meets someone who speaks only English, they have no shared language and no tool to help.

PictoConnect fixes that in two steps:

1. **The Bridge (communicate now).** The English speaker says a sentence. The phone instantly shows it with pictures, so the other person understands.
2. **The Ladder (learn over time).** Every word the learner responds to in conversation is saved. The learner slowly builds their own English, one small step at a time.

| A lesson | I want to say | My words |
|---|---|---|
| <img src="docs/images/lesson.png" width="240" alt="The sentence “Does your arm hurt?” with a picture of an arm, and three large buttons: yes, didn't understand, no"> | <img src="docs/images/i-want-to-say.png" width="240" alt="A board of picture buttons such as It hurts, I need a doctor, Where is the toilet"> | <img src="docs/images/my-words.png" width="240" alt="The words met so far, each with its picture"> |

The app only ever processes **English and pictures**. The learner's own language never goes through any model, so PictoConnect works the same for *any* language with no translation or setup.

---

## How it works

**One phone, two people.** No pairing, no accounts, no setup. Put the phone between you, or pass it back and forth.

1. **The English speaker talks.** Type a sentence, or use the phone keyboard's microphone to dictate it.
2. **Pictures appear right away.** The full sentence is shown in large text, with pictures for the key words. At most **one new word** is highlighted at a time, so it never gets overwhelming. If a picture is wrong, tap **swap**.
3. **AI double-checks (optional).** If an AI model is connected, it reviews the pictures a second or two later. It catches idioms ("I'm running late" isn't about running) and removes pictures that would teach the wrong meaning. Without AI, the app still works on its own rules.
4. **The learner answers without reading:**
   - **✓** I understand
   - **✗** No
   - **Didn't understand**: the whole sentence is read again, slowly
   - **?**: add a question mark to a picture
   - **Draw**: a shared drawing board for both people (with undo and clear)

   These buttons differ in shape, color, position, sound *and* vibration, so the learner never has to read anything.
5. **Every word is tappable.** Tap any word to hear it spoken.

### Other features

- **I want to say.** A picture board of common needs (pain, toilet, water, help, "please repeat", "slower please"). Tap one and the phone says it out loud in English, for a nurse, bus driver or anyone nearby.
- **Help card.** Opens and reads aloud: *"I don't speak English. Please use pictures, or ask me yes or no questions."*
- **My words.** Every word the learner has responded to, with its picture. Tap to hear it. Practice is optional and chosen by the learner, never forced.
- **Practice with spaced review.** Picture–word matching, scheduled with a proven spaced-repetition method (FSRS), so words come back right before they'd be forgotten.
- **Missing-pictures list.** Records sentences that got no picture or needed a swap, so the picture library can be improved.
- **AI extras (optional, need consent):** recognizing a drawing and suggesting possible words, labeling a photo the tutor takes, and drawing one picture for a whole sentence.
- **My data.** Everything stays on this phone. It can be exported or deleted at any time.

---

## Download (Android)

1. On your Android phone (Android 7 or newer), open the [latest release](https://github.com/AngryKiwiWithLegs/PictoConnect/releases/latest) and download the `PictoConnect-....apk` file.
2. Open the downloaded file. If Android asks, allow **Install unknown apps** for your browser or Files app, then tap **Install**.
3. Open PictoConnect. No account or extra app needed.

To update, install the newer file on top; the learner's words stay. Uninstalling the app deletes them. What changed in each version is in the [changelog](CHANGELOG.md).

The downloadable app runs **offline** using its built-in picture rules. The AI features are turned off in this version, so it asks for no internet consent and hides the buttons that need AI (photo labeling, in-app microphone). It has no permission to use the internet or the camera. Android asks for the microphone only if the learner records a note in their own language on a card.

**iPhone:** Apple doesn't allow installing apps from outside the App Store without a paid developer account, so there is no iPhone download. iPhone users can run the app through Expo Go using the steps below.

---

## Run from source

### What you need

- **Node.js 22 or newer** on your computer
- The **Expo Go** app on your phone (latest version from the App Store or Google Play, Expo SDK 57)
- Your phone and computer on the **same Wi-Fi** (or see the tip below)

### Steps

```bash
# 1. Install everything
npm install

# 2. (Optional) Turn on AI features — see "AI is optional" below
cp apps/server/.env.example apps/server/.env

# 3. Terminal 1: start the server
npm run server

# 4. Terminal 2: start the app
npm run mobile
```

Open Expo Go on your phone and scan the QR code shown in Terminal 2. The app opens on the home screen. Tap the big button to start a lesson.

### Phone won't connect? ("The request timed out")

This happens on school Wi-Fi, with a VPN, or when the router blocks devices from seeing each other. Stop both commands (Ctrl+C) and run just this one instead:

```bash
npm run dev:public
```

It connects through the internet using a free Cloudflare tunnel (no sign-up needed), so your phone only needs to be online. The first run takes a minute or two.

### AI is optional

**You don't need an API key.** Without one, the app uses its built-in rules and the main feature works fully.

To turn on the AI features, fill in `apps/server/.env`. It works with **any OpenAI-compatible API** (Agnes, Gemini, Groq, OpenRouter, or a self-hosted model). Changing provider only means changing three lines:

```bash
PICTOCONNECT_AI_BASE_URL=...
PICTOCONNECT_AI_MODEL=...
PICTOCONNECT_AI_API_KEY=...
```

The key stays on the server and is never put in the app.

### Sentences to try

- "Hello!"
- "Do you want water?"
- "Do you want water or milk?"
- "I like apples."
- "Let's eat lunch."
- "Nice to meet you."

More examples are in [`eval/sentences.json`](eval/sentences.json).

---

## Privacy

- The learner's **word list, practice cards and history stay on the phone** and are never uploaded. *My data* exports or deletes them.
- The downloadable app has no server, so **nothing leaves the phone at all**. Android's own cloud backup is switched off for it too, so a lost phone means lost words unless they were exported.
- If you run it with a server and AI, and the user agrees on the consent screen, each feature sends only what it needs:

  | Feature | What is sent | When |
  |---|---|---|
  | Picture check | The English sentence, the learning status of its words, the names of possible pictures | After each sentence |
  | In-app microphone | A short audio clip of what was said | While the microphone is on |
  | Photo labeling | That one photo | When the tutor takes one |
  | Drawing recognition | The lines on the board | When someone taps the sparkle button |
  | Whole-sentence picture | The English sentence | When someone asks for it |

  Your own server also keeps the lesson (sentences, answers, drawings) in memory while it is running, never on disk, and forgets it about ten minutes after the phone leaves.
- Conversations might involve sensitive topics (health, family), and learners may be minors. **Before real use, check your AI provider's terms** to make sure API data isn't used for training. If you're unsure, leave the key empty.

---

## Design rules

1. **The learner never has to read.** Every button works through icons, color, sound and vibration. English is what's being learned, not a barrier to using the app.
2. **Core symbols never change.** Once ✓, ✗, "didn't understand" and ? are learned, they stay the same forever, like Braille letters.
3. **The learner's language is theirs.** It is never uploaded or processed.
4. **Communication doesn't depend on learning.** Even if the learner never practices, the Bridge works fully.
5. **Better no picture than a wrong picture.** AI may only pick from existing pictures, and every answer is checked. When unsure, the app shows nothing.

---

## Project structure

```
packages/core      Shared logic: picture matching, word rules, learning progress, AI checks
apps/server        Small server that keeps the AI key safe and talks to the AI model
apps/mobile        The phone app (Expo: iOS, Android, and web)
content/packs      Picture packs (Microsoft Fluent Emoji)
content/wordlists  Everyday English word lists and lists of words still missing pictures
eval               Test sentences and a script that scores picture matching
e2e                End-to-end test: the web build, the server and a stand-in AI model
docs               Product plan, architecture, roadmap, AI provider notes
design             The app icon as a drawing
```

## Testing

```bash
npm test             # unit tests
npm run typecheck    # type checks for all packages
npm run eval         # score the built-in rules on the test sentences (free, offline)
npm run eval -- --ai # rules + AI (uses the model in apps/server/.env)
```

All three also run on every pull request, where the Android app is built and tried on an emulator as well (`e2e/android_smoke.py`). How to publish a version: [`docs/releasing.md`](docs/releasing.md).

The end-to-end test drives a whole lesson in a browser; see [`e2e/README.md`](e2e/README.md).

`npm run eval` reports whether the right word was highlighted, whether too many words were highlighted, whether the pictures were right, coverage, and how often a **wrong** picture was shown (the worst kind of mistake).

The eval uses the same four picture packs as the app. It covers 330 sentences and the built-in rules currently get all of them right, but read that as a **regression check, not a score**: the labels were corrected while the rules were being fixed.

The fairer number comes from 79 everyday sentences written before looking at any result: about **5% showed a wrong picture**, down from about 13% before the word-by-word review (December 2026). Roughly a third of everyday sentences show no picture at all, by design: no picture is better than a wrong one.

To fix a wrong picture, edit `packages/core/src/curation.ts` (single words) or `packages/core/src/expressions.ts` (phrases such as "running late"), then add the sentence to `eval/sentences.json`. Don't edit the generated `pack.json` files; rebuilding a pack would undo it.

## Known limitations

- Pictures are placeholder emoji, so some words have no picture or only a rough stand-in.
- Without AI, idioms that aren't on the built-in list can still get literal pictures.
- The Android app is tried on an emulator before each release. It has not yet been tested on a wide range of phones, or with real learners.
- Text-to-speech voices vary by device.
- Not done yet: dedicated speech recognition on the phone, importing a teacher's own picture library, and fully offline dictation.

---

## Credits and AI attribution

- **Pictures:** [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji), MIT License. See `content/packs/*/ATTRIBUTION.md`.
- **Word list:** [New General Service List](https://www.newgeneralservicelist.com/) by Browne, Culligan & Phillips, CC BY-SA 4.0. See `content/wordlists/README.md`.
- **AI in the app:** Agnes 3.0 Flash (Sapiens AI) through an OpenAI-compatible API, used for picture checking, sketch and photo labeling, and matching words to pictures in the word packs. agnes-image-2.5-flash is used for optional whole-sentence pictures. An optional Whisper-compatible service is used for speech-to-text.
- **AI coding assistance:** much of the code was written with **Claude (Anthropic) through Claude Code**, under the project owner's design and direction. Commits it worked on are tagged `Co-Authored-By: Claude`.

## License

The code is public to read but **not open source**: all rights reserved. Ask before copying, modifying or redistributing it. Pictures and word lists keep their own licenses. See [LICENSE.md](LICENSE.md).
