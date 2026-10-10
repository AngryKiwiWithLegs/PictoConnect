# Roadmap (solo developer edition)

Principle: communication first. Each step makes the Bridge more reliable before moving up the Ladder, and each step is calibrated against real use with my classmate, not imagination.

## M0 Skeleton ✅ (done)

- [x] monorepo: `packages/core` (pure logic), `apps/server` (relay + AI proxy), `apps/mobile` (Expo)
- [x] Data structures: assets, item states, cards, content packs; the sync event protocol (the "interfaces" of stage 0 in the doc)
- [x] Fast-layer picture matching + key-word rules; AI slow layer (OpenAI-compatible, Agnes by default), output validation, fall back to the fast layer on failure
- [x] Mastery state machine (class can only push to learning; mastered only counts self-study questions with ≥3 options)
- [x] 两部手机配对（二维码 / 4 位数字）、同步、断线重连；单机无网模式
- [x] 课堂画面：图 + 圈 + 英文（由少到多）、✓ 没懂 ✗、？、共同画板、换一张、暂停、新词数提示
- [x] 学习者手机：词库和卡片本地保存；求助卡
- [x] 测试集 63 句 + 评测脚本；单元测试；两部手机的端到端测试

## M1 Really using it with my classmate (suggested 2–4 weeks)

Goal: use it with my classmate two or three times a week, with the Bridge holding up in real situations.

- [ ] 两部真手机上跑通（Expo Go），记下第一次用时卡在哪里
- [ ] Get an Agnes key, run `npm run eval -- --ai`, and note the four metrics and latency; confirm the model name and data policy (see ai-providers.md)
- [ ] Pin down the 2–3 scenes my classmate needs most and fill in pictures by scene (pick from Fluent Emoji first, and record gaps)
- [ ] **换图和缺图记录**：每次 no_match 和"换一张"在老师手机本地记一条（只记英语句子和图 id），可以导出成清单，作为补图的待办，以后可以直接变成 GitHub issue
- [ ] Add sentences actually said in class (with personal information removed) to `eval/sentences.json`, so the eval reflects reality
- [ ] Deploy the relay to a free host (so it works off the same Wi-Fi), with the app pointing to it via `EXPO_PUBLIC_SERVER_URL`
- [ ] Import the tutor's own picture library: write `scripts/import-pack.ts` (reads a folder + a label sheet → content pack), verifying the license picture by picture
- [ ] Choose an open-source license: code (Apache-2.0 or GPL-style), content (CC BY-SA-style)

After each use, note three things: where it got stuck, how many times a picture was swapped, and how many times Didn't get it was pressed. These three numbers matter more than any feature.

## M2 The first step on the Ladder

- [ ] Card practice: opening "Me" goes straight to a task; word-picture matching with 2 → 3 → 4 choices, with "I don't know"
- [ ] Spaced review: schedule reviews with an open-source FSRS implementation (like ts-fsrs) instead of inventing one
- [ ] Pick distractors by scene and category (dog with cat, not car)
- [ ] When the answer is wrong, show the correct picture, circle, word and sound together, without saying "wrong"
- [ ] **"我要说"图板**：30–50 个最常用的需求（疼、厕所、水、帮助、再说一遍、慢一点、数字、时间）。课内点一下推到老师手机并读出英语，课外直接读给对方听。协议里的 `say` 事件已预留
- [ ] 局域网直连：同一 Wi-Fi 下不经云端（协议不用改，只加一种传输）
- [ ] Dedicated speech recognition: evaluate expo-speech-recognition (needs a development build, not Expo Go) or on-device Whisper; until then use the system keyboard's dictation

## After M3 (following the plan's stages 2–4)

- [ ] Question-word symbol cards, nouns with a question mark, short statements; questions from the dependency graph
- [ ] 老师现拍照片 + AI 当场标注（只在本次课堂和这位学习者手机里用）
- [ ] AI sketch recognition: offer 3–4 candidate pictures, and the learner taps ✓
- [ ] Short verb animations (batch pre-generated, reviewed and cached during lesson prep)
- [ ] Consistent style: brand layer required; style transfer optional, and core symbols are never transferred
- [ ] Learner's native-language recordings (field already reserved): stored on-device only
- [ ] Speaking and pronunciation judgment

## Two gates (written as observable conditions; the numbers are initial assumptions)

- **Gate 1, the Bridge is usable**: coverage of real sentences ≥ 80%; wrong-picture rate ≤ 5%; AI layer p50 latency ≤ 2 seconds; the number of times the same learner presses "Didn't get it" per class goes down over the classes.
- **Gate 2, the Ladder is usable**: opened at least 3 days a week without a reminder; retention on ≥3-option questions after one week ≥ 60%.
