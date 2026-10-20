# AI 模型：开发期用免费模型

## 为什么能随便换

中转只认 OpenAI 兼容的 `/chat/completions` 接口，配置只有三项：

```bash
PICTOCONNECT_AI_BASE_URL=https://apihub.agnes-ai.com/v1
PICTOCONNECT_AI_MODEL=agnes-3.0-flash
PICTOCONNECT_AI_API_KEY=...
```

大多数平台都提供这种接口，换模型 = 改这三行，不改代码。没有密钥时 AI 层关闭，桥只用本地规则，照样能用。

## 默认：Agnes 3.0 Flash（新加坡 Sapiens AI）

- 接口地址 `https://apihub.agnes-ai.com/v1`，OpenAI 兼容。
- 模型名 `agnes-3.0-flash`。**这个名字来自第三方指南，不是官方文档**，拿到密钥后先在 Agnes 控制台确认。
- 价格：第三方报道列的是每百万 token 输入 0.05 美元、输出 0.15 美元，并说目前在免费期。免费期会结束，到时换一家即可。
- 支持文本和图片输入、函数调用。以后"老师现拍照片自动标注"可能用得上图片输入。

每次调用的量很小：系统提示 + 3 个示例 + 一句话，大约 1–2 千 token，回答几十个 token。

## 备选（同样是 OpenAI 兼容，免费额度以各家官网为准）

| 平台 | BASE_URL |
|---|---|
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai/` |
| Groq | `https://api.groq.com/openai/v1` |
| OpenRouter（选带 `:free` 的模型） | `https://openrouter.ai/api/v1` |
| 自己部署的开源模型（vLLM、Ollama 等） | 你的地址 + `/v1` |

如果某家不支持 `response_format`，保持 `PICTOCONNECT_AI_JSON_MODE=false`（默认）即可，提示词本身要求只输出 JSON，解析也能容忍代码块和多余文字。

## 怎么选：用测试集比，不靠感觉

```bash
npm run eval -- --ai
```

每换一个模型跑一次，比较：突出的词对不对、配了错图的比例、覆盖率、p50 延迟、失败次数。快层已经是即时的，AI 是第二层，所以它的延迟要在 2 秒左右以内才有用；太慢的模型，结果到达时老师已经说下一句了。

## 隐私规则（这一条比省钱重要）

**每次调用发出去的**：老师说的这句英语、这句话里实义词的状态（unseen / learning / mastered）、候选图的标签。**永远不发的**：学习者的画、卡片、完整词库、录音、照片、任何身份信息。

免费额度经常用你的数据训练模型，而方案里写了"原则上不接受"。所以分两步走：

1. **开发期**：只把 `eval/sentences.json` 里的测试句发给免费模型，这些句子不含任何人的信息。
2. **和同学真实使用前**：读一遍所选平台的条款，确认两件事：API 数据会不会用于训练、保存多久。确认不了，就在真实课堂里不填密钥（只用本地规则），或者换一家明确不训练的。

真实课堂里老师说的话可能涉及看病、家庭这些敏感内容；学习者可能是未成年人。这一步不要省。
