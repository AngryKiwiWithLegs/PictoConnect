# PictoConnect Full Plan

Oct 9, 2026 · @BigPeter

> **Read this first (updated 2026-12-27).** This is the original plan, kept as the record of why things are the way they are. The body below is unchanged. The app has moved on in these places, and [architecture.md](architecture.md) and [roadmap.md](roadmap.md) describe what exists today:
>
> | The plan says | The app today |
> | --- | --- |
> | Two phones in sync, a tutor side and a learner side, joined by a code | **One phone shared by two people.** No pairing, no roles, one screen |
> | English grows from one word to a whole sentence | The whole sentence is always shown, every word tappable |
> | The learner's home screen has two entries | Three large buttons: start a lesson, I want to say, my words; two small ones: my data, missing pictures |
> | "I want to say" and the help card come in stage 4 | Built: 29 picture buttons and the help card |
> | Confirm by pointing: to be designed | Built: point at the right one among three pictures |
> | Success metrics: to be designed | Counted on the phone and shown on the My data and missing-pictures screens |
> | Search by image-text embeddings | A word index with hand-checked corrections; no embeddings |
> | Animations, style transfer, direct connection between phones | Not built |
> | ✗ makes the tutor's phone swap | ✗ turns the swap button red; a person decides |

## Product positioning

PictoConnect is a phone app for minority-language speakers who don't know English and their face-to-face tutors: first it lets two people with no shared language, who can't understand each other at all, communicate; then it lets the learner learn English on his own, one small step at a time.

The name combines Bridge and Ladder, and the two strands feed each other:

- The Bridge solves the immediate problem. The tutor says an English sentence, the AI finds a matching picture and circles the key object or action, both phones show it in sync, and the two communicate through pictures, circles and ✓ ✗ ?.
- The Ladder solves the long-term problem. What came up in class automatically becomes the learner's own practice, starting from zero, each step only a little beyond the last, with the goal of him using English independently.

Only words actually used on the Bridge go onto the Ladder; the more words learned on the Ladder, the fewer pictures and explanations the Bridge needs. The Bridge is scaffolding (a temporary structure put up during construction) and will gradually be taken down, so the measure of success is the Bridge being used less and less.

**What it isn't**

- Not commercial training software: no prebuilt course packs, levels, points or rankings; the content comes from what was actually said in class.
- Not a translation app: it doesn't give native-language answers directly; every bit of help leaves a trace in his word bank, so less help is needed next time.
- Not a replacement for the tutor: the tutor is a guide who only appears in class, and it ends when class ends; everything after class is driven by the app itself.

**Design principles**

1. Small steps: introduce only one new thing at a time.
2. Bridging (building new words from known ones): new content can only be explained with words and pictures already learned.
3. English is always shown: he's here to learn it, and not understanding is part of the process, not a problem to avoid; how much is shown adjusts automatically from light to full as he progresses.
4. Controls don't depend on language: buttons rely on icons, colors, sound and vibration; only the content carries English.
5. Skeleton first: build the complete skeleton first, then deepen it as a whole round by round; the MVP (minimum viable product) is only the first step.

## Users and scenarios

The main users are minority-language speakers who don't know English; their native language is a small one, no one around them can communicate with them in it, and there's no shared intermediate language between them and the tutor. Teenagers are one of the key groups, but not the only one; the tutor is a face-to-face guide who only appears in class.

**The learner**

- Starts from zero English, may or may not be able to read, and his native language may have no writing system.
- Content should be close to real life: school or work, phones, food, transport, seeing a doctor, family; the style should be dignified, not childish.
- Each session is short, can be interrupted at any time, and picks up where it left off next time.
- Avoid images that might trigger trauma.

**The tutor**

- Teaches face to face, speaks English, and doesn't know the learner's language.
- Goes home after class and takes on no responsibility beyond teaching: no homework, no replying to messages, no grading.
- Starts out saying very simple sentences.

**Three scenarios**

| Scenario | Who's there | What happens |
| --- | --- | --- |
| In class (Bridge) | The tutor and the learner | The tutor speaks, the AI adds pictures, both phones show it in sync; the learner responds with ✓ ✗ ? |
| After class (Ladder) | Only the learner | The pictures, circles and sentences left from class automatically become his own practice cards |
| Outside class (crutch, later) | The learner and a stranger | He taps pictures to choose what he wants to say, and the phone reads it to the other person in English |

## Overall architecture

The Bridge and the Ladder are joined by the same word bank: classroom interaction writes to the word bank, and the word bank in turn decides which word class highlights and which questions practice asks.

&#91;embedded content: Overall architecture · Bridge, Ladder, word bank and support layer\]

The content library, AI services, and privacy and safety are support layers running through both sides. The tutor side isn't a separate admin back end, just the same app with one extra layer of control in class.

## Main classroom flow

Each time the tutor says a sentence, the system picks the picture, circles the key point and pushes it to both phones in sync; if it's wrong, the tutor taps once to swap. This is the backbone of the whole product, and every other feature revolves around it.

&#91;embedded content: Main classroom flow · 8 steps, 1 decision, 1 loop\]

Follow the arrows from the top left: the fallback branch at the bottom right lands on "better fewer pictures than wrong ones", and the loop at the top is the tutor's "Swap picture". By default it's shown directly with no confirmation step, because classroom pace matters more than absolute accuracy. The delay from the tutor finishing to the picture appearing must be measured; if needed, show a roughly right picture first, then refine.

## AI key-word judgment and prompt design

A tutor's sentence has many words, and the AI decides which is key based on the state of the learner's word bank: unlearned words are highlighted, learned words are dimmed, and at most one or two new words are highlighted per sentence.

**Input and output**

Each time the tutor finishes a sentence, the system gives the AI these four things:

- sentence: the tutor's sentence from speech recognition (ASR, turning speech into text).
- learner\_lexicon: the learner's word bank, where each word's state is mastered, learning or unseen.
- recent\_turns: the last few sentences in class, for understanding context.
- candidates: a few candidate pictures returned by picture-library search (finding the best-matching pictures for the sentence), with labels and circlable objects.

The AI only outputs a structured result: which picture to pick, which words to highlight, which words to dim, which objects to circle on the picture, the confidence, and the fallback (none, no\_match, ask\_teacher).

**Judgment rules**

1. Only choose from the candidate pictures; if none fit, return no\_match and never make one up.
2. New words come first, and each sentence highlights at most 1, never more than 2; other new words are dimmed but still shown in English.
3. Words that can be shown in a picture come first: concrete nouns and demonstrable actions before abstract words.
4. Function words (the, a, is, to, etc.) aren't highlighted; they're picked up naturally through repetition.
5. Known words are dimmed; words being learned get a light cue when they come up again.
6. Question words (what, where, who, etc.) are treated as fixed symbols, not as new words.
7. When unsure, pick a simpler picture and highlight fewer words; better fewer pictures than wrong ones.

**First draft of the prompt**

```
You are the key-word judge in a PictoConnect classroom. The tutor just said an English sentence; the learner is a minority-language speaker who doesn't know English, and may be a teenager or an adult.
Task: decide which picture to show on screen, which word to highlight and which object on the picture to circle.

Input: sentence, learner_lexicon, recent_turns, candidates

Rules:
1. Only pick pictures from candidates; if none fit, return no_match and don't make one up.
2. Highlight at most 1 unseen word per sentence, never more than 2; prefer content words that can be shown in a picture.
3. Don't highlight function words (the, a, is, to, etc.).
4. Dim mastered words; give learning words a light cue when they come up again.
5. Output question words as question_symbol, not as new words.
6. When unsure, pick a simpler picture and highlight fewer words.
7. Output only JSON, with no explanation.

Output: image_id, highlight_words, dim_words, circle_targets, confidence, fallback
```

The prompt also needs 3 to 5 input/output examples (few-shot), which makes debugging more stable. Also, most key-word judgment is just word-bank lookup, so it can be done with local rules first, with the AI handling only what rules do badly, like lemmatization; that's better for latency, cost and privacy.

**How to verify**

- First collect 50 to 100 simple sentences the tutor is most likely to say, and mark by hand which word should be highlighted and what kind of picture fits, as a test set.
- Tune the prompt repeatedly against the test set, watching four metrics: whether the highlighted word is right, whether too many are highlighted, whether the picture is right, and the share with a suitable picture (coverage). Coverage is also an MVP acceptance item; if the fallback fires too often, it'll feel broken.
- Keep "Swap picture" on the tutor's phone; the swap log is also data for improving the prompt.
- Measure the delay from the tutor finishing to the picture appearing; classroom pace is very sensitive to delay, so better to show a roughly right picture first than to make the tutor wait.

## Interface and interaction design

The interface's controls don't depend on any language, but the content always carries English; in class the two phones are fully in sync, and the tutor side has one more layer of control than the learner side.

**Basic principles**

- Buttons rely on icons, colors, sound and vibration, with no reading needed; no more than 3 main choices on any screen at once.
- Every action gets instant feedback: tapping makes a sound, moves and vibrates.
- First use has no text tutorial; the tutor walks through it once, plus a short wordless demo animation.
- The visual style is for teenagers and adults: modern and restrained, no childish art style, no rankings, no public mistakes.

**Differences between the two sides**

| Content | Learner side | Tutor side |
| --- | --- | --- |
| Main screen | Big picture, circle, English sentence under the picture, key word highlighted | The same screen, fully in sync with the learner |
| What you can do | Tap a circle to hear the word; long press to slow down; ✓ ✗; Didn't get it; add ? to a picture; draw on the board | Same as left, plus: swap picture, live photo, manual circling, pause listening |
| Extra info | None | An overview of which words the learner has learned |

**Sync mechanism**

When either side taps something, it appears on the other phone in sync: the circle lights up, the sound plays and the phone vibrates lightly. This synced lighting-up is what makes the Bridge feel real; the learner knows at a glance where the tutor is pointing.

The tutor starts the class, and the learner joins by coming close or scanning a code; once joined, the screen enters the class view automatically. The connection goes through a cloud relay first, with direct connection in the same room added later. When offline, the picture library and index cached on the tutor's phone can still be searched locally, and the tutor picks pictures by hand, so the Bridge doesn't break.

**Basic interaction primitives**

- Tap: tap a circle or word to hear the English pronunciation.
- Long press: read it again slowly.
- Circle: both sides can draw a circle on the picture, meaning "this is what I mean".
- Drag: drag a word onto the matching thing in the picture; used for later practice.
- ✓ ✗: answer yes and no; there's also a separate "Didn't get it" button (say it again), so "that's wrong" and "I didn't understand" aren't mixed up.
- ?: add a question mark to a picture to ask a question.
- Snap: the tutor takes a real photo on the spot and puts it on screen, and the AI labels it immediately.

**Shared drawing board (draw and guess)**

At the bottom of the screen is a drawing board both sides can see: when the picture library doesn't have what he wants to say, or ✓ ✗ and Didn't get it aren't enough, he can just draw it, and the tutor can draw too. The tutor's speech goes from tutor to learner; the drawing board fills in the learner-to-tutor side.

- Layout: the screen is split into top, middle and bottom. The top is the input area, showing the AI's picture, circle and English sentence; the middle is the three buttons ✓ ✗ Didn't get it; the bottom is the shared drawing board. The middle buttons and the bottom board together are the learner's output area. The board can be pulled up to enlarge it; normally all three areas are visible at once.
- Both can draw at the same time, color shows who is who (one for the learner, another for the tutor), and strokes sync in real time.
- The only tools are pen, undo and clear, with no color or thickness choices.
- The draw-and-guess flow: he draws, the tutor looks and guesses, says an English sentence (like a house?), the system adds a picture and highlights as usual, and he taps ✓ or ✗. When the guess is right, the English word and his sketch are saved together as a card in the word bank. The board doesn't start a separate flow; it plugs straight into the main classroom flow.
- AI help comes later: it recognizes the drawing and offers a few candidate pictures (is this what you mean?), as candidates only; he confirms with ✓, and it never decides for him.
- Sketches are the learner's personal content, stored only on his own phone by default, and sent to the AI for recognition only with his consent.

The first version does the basic board (draw, erase, sync, save); AI sketch recognition waits for the systematization stage.

**The three buttons (✓ ✗ Didn't get it)**

The Didn't get it icon is a small head with a puzzled expression and a question mark floating above it. It's a custom-drawn icon in the same style as the rest of the app, not a built-in system emoji (which looks different on different phones), and the face has no skin color or gender features.

The three buttons are distinguished in several ways, never just one:

- Shape: ✓ and ✗ are stroke symbols; Didn't get it is a puzzled little face with a question mark.
- Color: ✓ green, ✗ red, Didn't get it yellow.
- Position: ✓ and ✗ are opposites, placed on the left and right; Didn't get it sits in the middle.
- Sound and vibration: ✓ is crisp and rising; ✗ is short and low, without feeling like a punishment; Didn't get it is a soft questioning tone.
- Result: ✓ lets the tutor move to the next sentence; ✗ tells the tutor it's not this, so swap the picture or rephrase; Didn't get it re-reads the current sentence slowly, flashes the circle, shows fewer words, and prompts the tutor to slow down or say it more simply.

Button highlighting changes with the tutor's sentence: ✓ ✗ light up when the tutor asks a question, and Didn't get it and the board stand out when the tutor makes a statement; the AI decides whether the sentence is a question. That way, even if he presses ✗ when he meant Didn't get it, the system can tell from the timing. "I don't know" in after-class self-study shares the same button as Didn't get it in class, so he only needs to learn one meaning: I can't keep up, please help me.

A puzzled expression is usually fairly easy to recognize, but it can't be guaranteed to be the same in every culture, so teach it with a wordless demo animation at level 0 and have real learners try it to confirm.

**How much English is on screen**

English is always shown, growing from less to more automatically with progress, with no tutor setup needed:

1. Picture plus one word, e.g. cup.
2. Picture plus a short phrase, e.g. a cup.
3. Picture plus the whole sentence with the key word highlighted, e.g. This is my cup.

Progress is based on the classroom interaction log: whether he tapped ✓ or Didn't get it, how many times the same word came up, and whether he still recognized it after some time.

**The learner's home screen**

The fewer things on the home screen the better; for now there are only two entries:

- Me: the cards left from class and today's small step; opening it goes straight to a task, with nothing for him to choose.
- I want to say (later): his picture board for speaking out; he taps pictures to choose what he wants to say, and the phone reads it aloud.

The class itself isn't a button on the home screen; the moment the tutor connects, the screen switches by itself.

**The tutor side**

- Tentative (see open questions): once class starts, on-device voice activity detection only processes when someone is speaking; each sentence the tutor says brings up a picture on screen; one button pauses it.
- Shown directly by default with no confirmation step; if it's wrong, tap "Swap picture" to fix it, and the swap log is used to improve the prompt.
- An optional "Got it / Didn't get it" button just gives the learner model one more signal, and the tutor doesn't have to tap it every sentence; there's also a light cue showing how many words in this sentence the learner hasn't learned, to help the tutor keep sentences simple.

## Ladder: after-class self-study

After-class learning is fed entirely by class content: the pictures, circles, sentences and recordings that came up in class automatically become practice on the learner's own phone, and the tutor doesn't need to assign anything.

**Content sources**

Class content is the main source, with a small, carefully chosen preset base (a core word-and-picture pack ordered by the dependency graph) as a fallback: when there are few classes, or the tutor isn't around, the learner still has something to practice. The system recommends content "with only one new word" based on his word bank; the simplest version starts in stage 2.

**Core rule: bridging**

Each step of new content can only be explained and tested with words and pictures already mastered, introducing only one new thing at a time. Before giving each question, the system checks: how many things in this question has the learner not mastered? If more than one, it doesn't give it.

**How to count "one new thing"**

A fixed sentence frame (like This is a \_\_\_) counts as one unit, and only the new word in the blank is counted; function words aren't counted separately, or this, is and a would put every sentence over the limit. What's said in class is up to the tutor and the system can't control it, so the tutor side adds a light cue: how many words in this sentence the learner hasn't learned, to help the tutor keep sentences simple.

**Practice steps (from easy to hard; grammar isn't taught on its own)**

1. Learning to play: the green ✓ and red ✗ are taught through context: when the picture and the sound match, ✓ appears with a crisp sound; when they don't, ✗ appears with a low sound, so he infers the meaning from the result; then yes and no appear alongside them, becoming the first pair of bridge words. The tutor does this step with him in class.
2. Word-picture matching: hear a word and choose between two pictures; later gradually go up to three and four.
3. Nouns with a question mark: a picture plus a word with a questioning tone, like a dog?, answered with yes / no.
4. Question words as symbols: what, where, who and so on get fixed pictograms, and answers still rely on choosing.
5. Short statements: like This is a dog., each sentence with only one new word and the rest already known.
6. Sentence building and speaking (later): put words in order, then speech recognition judges whether he said it right.

The questioning tone and question words come before statements, because by then he can already interact with the tutor: the tutor understands yes and no, and he can respond with ✓ ✗. Sentence patterns and grammar aren't designed in advance; they grow slowly out of repeated use.

**Preventing guessing**

- With two choices, a guess is right half the time, so every question has an "I don't know" button, and choosing it costs nothing.
- The same word has to come up again and again in different pictures, question types and times, and still be answered correctly after a gap, before it counts as mastered.
- Distractors are chosen carefully: put cat as the distractor for dog, not car, so a correct answer means something.

**When the answer is wrong**

Don't say "wrong"; instead show the correct answer's circle, word and sound together, so he learns something from the mistake.

**Review and pacing**

- Review uses spaced repetition (scheduling reviews according to the forgetting curve), recalling from pictures, never tests.
- Each session is 5 to 10 minutes, can be interrupted at any time, and continues next time.
- No levels, stage clears or rankings; difficulty levels exist only behind the scenes, and no ladder appears in the interface.

**Sense of achievement**

After he's learned a batch of words, give him a photo of a real scene, like a school hallway or a bus stop, so he discovers he can already understand a few words and a sentence or two in it. That's more powerful than any points.

## Shared word bank, learner model and data structures

The learner's word bank is the whole system's long-term asset and the connection between the Bridge and the Ladder, so its data structures have to be designed well in the first stage; changing them later costs the most.

**Core entities**

| Entity | What it records | Key fields |
| --- | --- | --- |
| Asset | A picture, animation or video | Type, source and license, style version, tags (scene, task, difficulty), circlable objects, review status |
| Item | A word, phrase, sentence or question symbol | Text, type, prerequisites (items you must know before learning it), difficulty reference |
| ItemState | A learner's mastery of an item | State (unseen, learning, mastered), times seen, times correct, last time, next review time, source (class or self-study) |
| Session | One face-to-face class | Time, sentence sequence, each sentence's picture and highlighted words, swap log, got-it or didn't-get-it signals, drawing strokes |
| Card | A practice card on the learner's phone | Asset, sentence, circle, drawing-board sketch, English pronunciation, native-language recording (reserved field, no UI in the first version) |

**Dependency graph (the order between items)**

Each item records its prerequisites. Before giving a question or choosing a sentence, the system first checks the dependency graph: the question must contain no more than one thing the learner hasn't mastered. This check is the technical basis of the bridging rule.

**How mastery changes**

- unseen to learning: the word is highlighted in class and the learner responds (tapping the circle to hear it, tapping ✓ ✗ or drawing on the board; silence isn't a signal), or one correct answer in self-study.
- learning to mastered: consecutive correct answers across different pictures and question types, after some time has passed. Initially set to 3, to be adjusted after real trials.
- mastered back to learning: a wrong answer in spaced review.

There are three signal sources: the learner's own ✓ ✗ and Didn't get it, answers in self-study, and the tutor's optional got-it or didn't-get-it. Mastery is decided only by self-study questions with at least three options, because the chance of guessing a two-choice question right 3 times in a row is 1/8 (12.5%); classroom signals only move a word from unseen to learning.

**Design points**

- Assets are referenced by id, so swapping pictures, styles or models never affects the word bank.
- The word bank belongs to the learner and is saved on his own phone by default.
- Each card reserves a "native-language recording" field, so later the learner can label what he's learned in his native language, building up his own native-language/English dictionary; this is an advanced use, for the learner himself, not the tutor's responsibility.

## Content library, pictures and animation, consistent style

The tutor's existing pictures, animations and AI-generated pictures go into the library as they are; the AI handles tagging, indexing, filling picture gaps and unifying the style, so the learner can tell at a glance that a picture comes from this app.

**Intake pipeline**

1. Import: the tutor's existing pictures and animations, plus assets added later.
2. AI tagging: scene, task, difficulty, circlable objects or actions, and the words it depends on.
3. Brand layer: consistent borders, color scheme, circle style and typography.
4. Style transfer (optional): the AI redraws it in one art style.
5. Review: spot-checked by the content maintainer, not put on the classroom tutor.
6. Add to the library and build the search index.

**Three-dimensional index**

- Scene: supermarket, bus, school, clinic, pharmacy, home, emergencies and so on.
- Task (what needs doing): asking the way, asking for help, describing symptoms, asking prices, saying no, apologizing and so on.
- Difficulty: how common the word is, sentence length, whether it can be drawn; aligned with the Canadian Language Benchmarks (CLB), covering the lowest levels 1 to 3 first, as a back-end reference only, never shown in the interface.

Search uses image-text embeddings (turning both pictures and sentences into a string of numbers representing meaning and computing similarity), with the library's embeddings computed in advance.

**Missing-picture list**

The AI compares what class and practice need with the existing library and lists what's missing, e.g. "Clinic scene missing: fever, blood pressure check", then fills it with AI generation or prompts for a live photo.

**Verbs and animation**

- Prefer existing animations and 2–3 second short loops filmed with real people.
- Actions that need AI image-to-video (generating a short video from a still) are batch-generated, reviewed and cached during lesson prep, not generated live in class, because it's slow and expensive and the motion may come out wrong.
- Abstract words (think, hope, worry) are shown with a scene plus an expression plus a sentence, without forcing an animation.

**Tutor's live photo**

Real photos taken in class are labeled on the spot by the AI and used only in this session and on this learner's phone, never added to the public picture library, to avoid involving other people's privacy.

**Two layers of consistent style**

- Brand layer (required): consistent borders, color scheme, circle style, corner badges, fonts and layout; the picture itself is untouched, so it's cheap and risk-free.
- Style-transfer layer (optional): the AI redraws pictures from different sources in one art style. The risk is that hands, object shapes and actions may get distorted, so always keep the original, review after redrawing, and fall back to the original if it doesn't pass; redrawing animation while keeping frames consistent is very hard, so it waits until later.

Also set up a style guide (palette, lines, lighting, character features) that every newly generated picture follows afterwards, so new pictures are consistent from the start and don't need fixing later.

**Copyright and content safety**

Each asset records its source and license, and the license status of the tutor's existing library must be verified before any outside use. Intake filters out images that might trigger trauma, such as war and violence.

## Privacy and safety

The learner may be a minor and may come from a very sensitive background, so privacy and safety have to be built in from the first version, not added later.

**Where data lives**

- The learner's word bank, cards and recordings are saved only on his own phone by default; the data belongs to him and can be exported and deleted.
- The tutor side only shows an overview of which words he's learned during class, and keeps nothing after class.
- Anything that must be processed in the cloud (speech recognition, picture search, AI key-word judgment) requires the learner and guardian to clearly know and agree; the cloud doesn't keep recordings or photos long term and deletes them once processed.
- When choosing an AI service, check whether its terms use the data to train models; in principle this is not accepted.

**Data flow (tentative)**

- Goes to the cloud: audio clips of the tutor speaking (processed only when someone is speaking, preferring on-device speech recognition), the recognized sentence text, and picture-search queries.
- Stays off the cloud: the learner's full word bank, drawing-board sketches and class records, only on the learner's phone; key-word judgment prefers local rules, and when AI is needed only the sentence text and necessary word states are sent.
- The cloud deletes data once processed and doesn't use it for model training.

This part depends on whether on-device speech recognition is good enough, which needs to be verified in stage 0.

**Minors**

- When the learner is a minor, guardian consent is needed; Canada's federal and provincial governments have rules on personal information and minors (for example the federal PIPEDA and Quebec's Law 25), so consult a professional familiar with Canadian privacy law before launch. I'm not a lawyer; this is only a reminder to check.
- The later speaking feature involves the learner's voice, so process it on-device first.

**Photos and images**

- The tutor's live photos are used only in this session and on this learner's phone, never added to the public library, and other people's faces are avoided when shooting.
- All pictures and animations in the library are filtered for images that might trigger trauma, such as war and violence, and AI-generated actions are reviewed.

**Protection in the experience**

- No rankings, no showing other people, no public mistakes; only he can see his mistake history.
- The interface never shows negative words and prompts like "failed" or "wrong".

**The informed-consent approach**

Guardians may also not understand English or be unable to read, so consent relies on spoken explanation plus pictures, with help from a community interpreter or native-language volunteer; adult learners need to consent too.

**Drawing-board content**

The learner may draw trauma-related experiences. Drawing-board content isn't sent to the cloud or saved automatically by default; only what he chooses is saved as a card. Give volunteer tutors a one-page simple guide: when this kind of content comes up, don't press for details, and hand it to the right person at the organization if needed.

## Phased roadmap

The roadmap follows skeleton first, deepening as a whole round by round: each stage moves the Bridge, Ladder, word bank and content library forward a little at the same time; the MVP is only the first round, not the whole product.

&#91;embedded content: Phased roadmap · 5 stages, 2 gates\]

Two gates decide whether to keep going: after the MVP, see whether the learner can understand; after systematization, see whether he can practice on his own after class. Both can only be answered by real learners trying it.

**What each module deepens in each round**

| Stage | Bridge (class) | Ladder (self-study) | Word bank | Content library |
| --- | --- | --- | --- | --- |
| 0 Skeleton and interfaces | Define the class message format and sync interface | Define data structures for cards and questions | Define item, item state and dependency fields | Define asset tag fields; collect the prompt test set |
| 1 MVP | Tutor speaks, picture added, shown in sync; tap circle to hear; ✓ ✗ Didn't get it; swap picture; shared drawing board (draw, erase, sync, save) | Class cards saved automatically; simplest practice: word-picture matching, yes / no | Record classroom interaction, three states | Import the tutor's existing pictures, AI tagging, add the brand layer |
| 2 Systematization | Auto-labeling the tutor's live photos; question-word symbols; English shown from less to more; AI sketch recognition with candidate pictures | Questions from the dependency graph; spaced review; nouns with a question mark; preset base and next-item recommendation | Mastery rules; back-end CLB levels 1 to 3 | Three-dimensional index; missing-picture list and AI fill-ins; review process |
| 3 Motion and style | Short verb animations played in sync | Short statements; sentence building | Snowball recommendation: the next sentence with only one new word | Batch pre-generation and review of animations; style-transfer layer; style guide |
| 4 Outward and expansion | I want to say board; direct connection in the same room; weak-network support | Speaking and pronunciation judgment; native-language labels and dictionary UI | Data isolation and export for multiple learners and tutors | More scenes and assets |

## Risks and open questions

The biggest risk isn't technical; it's whether real learners will use it and whether they'll understand it, which can only be verified by real trials.

**Main risks**

| Risk | Consequence | Response |
| --- | --- | --- |
| AI picks the wrong picture, or generates a wrong action | Teaches the learner wrong | "Swap picture" on the tutor side; validate the prompt repeatedly with the test set; animations must be reviewed; fewer pictures when unsure |
| Delay from the tutor finishing to the picture appearing is too long | Breaks the classroom pace | Measure the delay; show a roughly right picture first; compute library embeddings in advance |
| Key-word judgment is inaccurate | Too many highlights or wrong highlights | Iterate the prompt with the test set; highlight at most 1 to 2 words per sentence |
| The learner gives up in the first few minutes | It never gets used | The tutor does the first step with him; trial with real learners and watch where they get stuck |
| Pure multiple choice has a ceiling | Stuck at choosing, never speaking | Add word ordering and speaking later; real conversation in class fills the gap |
| Nodding and shaking the head mean different things in different cultures | ✓ ✗ understood backwards | Use icons rather than gestures; the tutor confirms on the spot that he understands |
| Always answering yes when nervous or polite | Mistaken for mastery | Confirm important information by pointing; anti-guessing measures |
| The tutor's existing library has unclear licensing | Copyright problems | Verify item by item before outside use |
| Minors' privacy and compliance | Legal risk | Local first; consult a professional before launch |
| Learners vary widely in literacy, native language and background | Design doesn't fit | Recalibrate after real trials |

**Audit findings and status**

Findings from one full read-through audit; status can be edited directly in the table.

| Issue | How to handle it | Status |
| --- | --- | --- |
| The Ladder's content sources are thin, with nothing to practice when there are few classes | Add a preset base as a fallback; recommend the next content with only one new word, with the simplest version moved up to stage 2 | Written into the doc |
| "Introduce only one new thing at a time" isn't defined, and the tutor can't be controlled in class | A fixed sentence frame counts as one unit; add a new-word cue on the tutor side | Written into the doc |
| The "got it" signal in class is too weak | Silence isn't a signal; mastery is decided only by self-study questions with at least three options | Written into the doc |
| Continuous listening plus cloud recognition conflicts with privacy, and the word bank would also go to cloud AI | Only process clips where someone is speaking, preferring on-device recognition; key-word judgment prefers local rules; add the data flow (tentative) | Written into the doc |
| No fallback plan; classroom usability depends entirely on the network | The tutor's phone caches the library and index; when offline, search locally and the tutor picks pictures by hand | Written into the doc |
| No acceptance criterion for library coverage | Add coverage to the test set as an MVP acceptance item | Written into the doc |
| Teaching ✓ ✗ with nods and head shakes conflicts with the cultural-difference risk | Switch to teaching through context, inferring the meaning from the result | Written into the doc |
| Learners who can't read have no path to letters and pronunciation | Add tap-a-word-and-repeat and letter highlighting early on the Ladder, or explicitly pair it with literacy classes | To be decided |
| Informed consent: guardians may not understand English or be able to read | Spoken explanation plus pictures, with help from a community interpreter | Written into the doc |
| Trauma-related content may appear on the drawing board | Not sent to the cloud or saved automatically by default; give volunteers a one-page guide | Written into the doc |
| The mitigation "confirm by pointing" has no matching feature | Design a confirmation action of "point it out among three pictures" | To be designed |
| Who runs it long term, and what's the cloud cost per class | Find an organizational partner; estimate the per-class cost of speech recognition, search and AI judgment | To be decided |
| No success metrics | See the draft below; write the two gates as observable criteria | To be designed |
| The most basic help card in "I want to say" comes too late in stage 4 | Move "I don't speak English; please ask me with pictures or yes / no" up to the MVP | To be decided |

**Success metrics (draft)**

The doc says "the Bridge is used less and less", which needs to be measurable. Start with four: how many times Didn't get it is pressed per class, the swap rate, the share of words still remembered a week later, and the self-study completion rate. The two gates should also be written as observable conditions before trials, not a feeling like "can he understand?".

**Open questions**

- [ ] Tutor-side mic: keep listening once class starts, or push to talk?
- [ ] Should the first version be iOS, Android, or both?
- [ ] Roughly how many pictures are in the tutor's existing library, and what's their licensing status?
- [ ] What are the age range, native languages and literacy of the first group of learners?
- [ ] Which everyday scenes are the top priority for the first group?
- [ ] Who reviews assets (who is the content maintainer)?

* [ ] Do learners have their own smartphones — what models, do they have data, or do several people share one?
