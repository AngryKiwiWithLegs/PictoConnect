# PictoConnect

*Bridge + Ladder: picture-based communication, then English, for people whose language no translation tool or AI model covers.*

PictoConnect 是给母语没有被任何翻译工具、语音模型覆盖的少数语族人士，和他们面对面的指导者用的手机应用。先让两个没有任何共同语言的人沟通上（桥），再让学习者一小步一小步自己学会英语（梯）。完整方案见 [docs/product-plan.md](docs/product-plan.md)。

系统里只有英语和图会被处理；学习者的母语不经过任何模型，所以它对任何一种没被覆盖的语言都一样可用，不需要做翻译或适配。

## 现在能做什么（M0 骨架）

- **一部手机，两个人**：没有配对、没有房间号、没有角色选择。打开就是课堂，两个人把同一部手机放在中间或递来递去，说话的一侧和学习的一侧都在这一个屏幕上。像一个"带图的翻译机"。
- **桥的主流程**：指导者说（或键盘听写、打字）一句英语，手机立刻在本机配图、圈出重点、突出最多一个新词；配错了点"换一张"。
- **AI 慢层**：如果配置了免费模型（默认新加坡 Agnes 3.0 Flash），AI 在一两秒后复核：能识别习语（"I'm running late" 不是跑步），撤回会教错意思的图。AI 不可用时桥照常工作。
- **学习者的回应**：✓ 没懂 ✗ 三个按钮（形状、颜色、位置、声音、震动五重区分），给图加 ？，共同画板（撤销、清空；点顶部的笔切换颜色，颜色仍然代表是谁画的）。
- **整句一直都在**：说出的整句话以大号紫字显示在图上方，每个词都能点着听；点"没懂"会放慢重读并把圈收到关键词上，但句子本身不会被藏起来。
- **这部手机上的数据**：词库（unseen → learning，规则见下）和课堂卡片都只存在这部手机本地，不上传。
- **"我要说"求助卡**："I don't speak English. Please use pictures, or ask me yes / no questions." 打开即朗读。

尚未做：梯的练习题和间隔复习、"我要说"图板、专门的语音识别、局域网直连、老师图库导入。见 [docs/roadmap.md](docs/roadmap.md)。

## 目录

```
packages/core     共享逻辑，不依赖 React/Expo：数据结构、词形规则、快层配图、掌握状态机、同步协议、AI 判断与校验
apps/server       可自部署的中转：AI 代理（密钥只在服务器上）；事件转发仍在，但 App 已不再配对
apps/mobile       Expo App（iOS / Android / 网页），一部手机装一个，两个人共用
content/packs     内容包：dev-core 124 张手挑占位图 + ngsl-core 391 张按日常高频词匹配的图（均 Fluent Emoji，MIT）
content/wordlists NGSL 日常高频词表（2818 词，CC BY-SA 4.0）与缺图清单
eval              老师常说句子的测试集和评测脚本（方案里"怎么验证"那一节）
e2e               中转协议的端到端测试（Playwright，可选；仍以两个连接测服务器）
docs              方案、架构、路线图、免费模型说明
```

## 快速开始

需要：Node.js 22+；两部手机装好 **Expo Go**（应用商店里的最新版，对应 Expo SDK 57）；电脑和两部手机连同一个 Wi-Fi。

```bash
npm install

# 可选：填上免费模型的密钥（不填 = 只用本地规则，桥照样能用）
cp apps/server/.env.example apps/server/.env

# 终端 1：中转服务器，会打印手机该连的局域网地址
npm run server

# 终端 2：App，用 Expo Go 扫终端里的二维码，两部手机都扫
npm run mobile
```

1. 手机 A 选 **Tutor**，点开始，出现二维码和 4 位数字。
2. 手机 B 选 **Learner**，点扫码图标，扫手机 A 的二维码，或按 4 位数字。
3. 两边自动进入课堂。老师在底部输入框说一句英语：点系统键盘上的麦克风听写，或者直接打字。
4. 只有一部手机或没有网络：老师端选 "One phone, no network"。

切换老师 / 学习者身份：长按首页右上角的小图标（长按是为了防止学习者误触）。

**手机连不上电脑（Expo Go 显示 "The request timed out"）？** 路由器禁止设备互连、VPN、学校 Wi-Fi 都会这样。不用排查，改走互联网：

```bash
npm run dev:public
```

它会启动中转、给中转开一条免费的 Cloudflare 隧道（不用注册）、再用 Expo 的隧道模式启动 App。手机只要能上网就行，不必和电脑在同一个网络。只用这一个命令，之前的 `npm run server` 和 `npm run mobile` 先按 Ctrl+C 停掉。第一次会下载 cloudflared，打包也要一两分钟。

## 测试和评测

```bash
npm test             # core 和 server 的单元测试
npm run typecheck    # 三个包的类型检查
npm run eval         # 用测试集评估本地规则（免费、离线）
npm run eval -- --ai # 规则 + AI，读取 apps/server/.env 里的模型配置
```

`npm run eval` 输出方案要求的四个数：突出的词对不对、是否突出过多、配的图对不对、覆盖率，另加"配了错图"的比例（最严重的错误）和 AI 延迟。目前本地规则在 63 句上是 95%，没对的 3 句全是习语，正好是 AI 层要接手的部分。**这个数偏乐观**：测试集和占位图是同时写的，真实课堂里的句子会有很多图库里没有的词。把真实说过的句子（去掉个人信息）补进 `eval/sentences.json`，数字才有意义。

## 几条不能破坏的规则

1. **学习者侧零语言依赖**：任何操作都不能要求学习者读懂某种语言；英文是内容，不是操作门槛。
2. **核心符号冻结**：✓ ✗ 没懂、？、疑问词符号一旦学会，就像盲文字母一样不再改；风格迁移和品牌层不碰它们。
3. **母语只属于学习者**：只作为他自己的录音存在本机，不上传、不处理（字段已预留，界面未做）。
4. **沟通不依赖学习**：学习者从不打开练习，桥也必须完整可用。
5. **宁可少配，不配错**：AI 只能从候选图里选，输出逐项校验；拿不准就不配图，撤回的图连同卡片一起撤回。

更多见 [docs/architecture.md](docs/architecture.md)；免费模型怎么选、哪些数据会发出去，见 [docs/ai-providers.md](docs/ai-providers.md)。

## 许可

代码和内容的开源协议尚未确定（见路线图）。`content/packs/dev-core` 的图来自 Microsoft Fluent Emoji，MIT 许可，见该目录下的 ATTRIBUTION.md。
