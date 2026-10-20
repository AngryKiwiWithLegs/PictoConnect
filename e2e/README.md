# 端到端测试：两部手机在一个浏览器里

用 Playwright 开两个手机尺寸的窗口（老师端、学习者端），走真实的中转服务器，AI 层用本地的假模型（`mock-llm.mjs`，不花钱、不需要密钥）。覆盖：扫码号配对、配图同步、✓ ✗ 没懂、AI 撤回误导性的图（习语）、换一张、画板同步、学习者的 ？、卡片和词库只存在学习者手机上。

```bash
# 一次性：安装 Playwright 和浏览器（不放进项目依赖，按需装）
npm i -D --no-save playwright && npx playwright install chromium

# 1. 打包网页版
cd apps/mobile && npx expo export --platform web --output-dir ../../e2e/web && cd ../..
# 2. 起三个服务（三个终端，或者在后台）
node e2e/mock-llm.mjs                                   # 假模型 :9911
PICTOCONNECT_AI_API_KEY=test PICTOCONNECT_AI_BASE_URL=http://127.0.0.1:9911/v1 PICTOCONNECT_AI_MODEL=mock npm run server   # 中转 :8787
npx serve e2e/web -l 8081                               # 网页版 :8081（或 python3 -m http.server 8081 -d e2e/web）
# 3. 跑
node e2e/bridge.e2e.mjs        # 截图在 e2e/screenshots/
```
