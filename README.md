# 知山 KnowShan 网页 Demo（v1.0 联调验收交付版）

在线访问地址：https://wencext.github.io/knowshan/

本版本严格按照《知山 KnowShan 网页 Demo 需求交付文档 v1.0》完成主场景全链路改造，将**触摸互动、按住鼻子/树洞说话录音、确认保存记录、空闲滚雪球与问题整理、审阅与发布问题、兑换银鳕鱼及手动喂食、宠物改名、每日触摸经验封顶**统一收敛到同一条原子状态链中。

---

## 1. 本地运行与构建说明

```bash
cd knowshan-mvp
npm install

# 启动本地开发预览（默认 http://localhost:3000）
npm run dev

# 生产构建检查
npm run build
```

集中联调参数位于 `src/lib/demo-config.ts`，可直接调整：
- `LONG_PRESS_MS`: `350`（长按判定 350ms）
- `MIN_RECORD_SEC` / `MAX_RECORD_SEC`: `1.0` 秒 ～ `60` 秒
- `IDLE_BEFORE_ROLL_MS`: `3000`（保存记录后连续空闲 3 秒起播蹲下聚雪与推雪球滚动变大）
- `TOUCH_XP_PER_TAP` / `DAILY_TOUCH_XP_CAP`: `+2 XP` / 每日上限 `20 XP`（按北京时间 `00:00` 自动重置）
- `CODFISH_REWARD_PER_SNOWBALL` / `INITIAL_CODFISH_COUNT`: 每发布成功 1 个雪球 `+1` 条银鳕鱼，新会话初始库存 `0` 条

---

## 2. 测试浏览器与权限要求

- **推荐桌面浏览器**：Chrome 120+ / Edge 120+（内置完整的 `MediaRecorder` 与 `webkitSpeechRecognition` 中文实时语音转写支持，同时支持 `Web Locks API` 跨标签页串行事务）。
- **推荐移动端真机浏览器**：iOS Safari 16.4+ / Android Chrome（需在 `https://` 或 `localhost` 安全上下文下授予麦克风权限）。
- 若测试浏览器不支持 Web Speech 实时语音识别，界面会**如实展示「未返回自动识别文本」并保留原声回放**，允许手动输入或点击带独立标识的「演示模拟转写」测试后续链路，绝不用固定文案冒充真实麦克风识别结果。

---

## 3. 语音、AI 整理与发布模式配置说明

### 3.1 语音采集与转写
- 默认使用浏览器原生 `getUserMedia` + `MediaRecorder` 采集原声 + `SpeechRecognition (zh-CN)` 实时转写，松手立即停止并释放麦克风轨道。
- 若需在 GitHub Pages 静态部署环境下接入外部 HTTPS 语音转写服务（密钥仅存服务端），可配置环境变量：
  ```env
  NEXT_PUBLIC_ASR_API_URL=https://your-https-api.example.com/asr
  ```

### 3.2 问题雪球 AI 整理
- **服务端/外部 HTTPS 大模型模式**：
  - Node/Vercel 部署时在服务端 `.env.local` 配置 `LLM_API_KEY`、`LLM_BASE_URL`、`LLM_MODEL`（密钥不进前端包）；
  - GitHub Pages 静态部署时可配置 `NEXT_PUBLIC_AI_ORGANIZE_API_URL=https://your-https-api.example.com/api/snowman`。
- **原话忠实提炼模式（默认内置兜底）**：
  - 未配置外部接口时，使用本地分句忠实提炼引擎（界面独立标注为`原话忠实提炼`），仅提炼用户原话中的经历与疑问，不补造未出现的人名、事实、动机或结果；不同录音生成与原话一一对应的不同问题，内容过短时返回`素材不足`。

### 3.3 问题发布模式声明
- **当前在线版本默认启用：`Demo 模拟发布`（界面明确标注）**
  - 发布载荷严格隔离，仅包含确认后的 `questionTitle` 与 `questionDetail`（原始录音与完整转写留在私人树洞）。
  - 确认发布后走完整的 `待审核 → 发布中（锁按钮） → 已发布` 状态流转，生成回执 ID 并通过雪球 ID 去重原子发放 `+1` 条银鳕鱼，不会向知乎公网发帖。
- 若需接入已获授权的外部真实知乎发问服务，可配置 `NEXT_PUBLIC_ZHIHU_PUBLISH_API_URL`，系统将在校验服务端成功回执后再入账发鱼。

---

## 4. 联调验收快捷指引（对应文档第九节）

点击顶部名牌打开**「性格波长与宠物改名」**面板，内含：
1. **修改宠物名称**：支持 1–12 位中文/字母/数字校验、保存与取消，保存后首页名牌与对话文案同步更新。
2. **联调验收异常路径模拟开关**：可一键勾选「模拟下一次语音转写失败 / 雪球问题整理失败 / 问题发布失败」，方便直接验证“失败不发鱼、重试复用同一雪球 ID 且只发 1 条鱼”。
3. **重置为新会话（零库存验收起点）**：一键回到 `银鳕鱼 = 0`、`当日触摸经验 = 0/20`、`无内容雪球` 的纯净验收起点。
