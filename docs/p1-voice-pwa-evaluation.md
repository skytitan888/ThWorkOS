# P1 技术评估：本地语音 + PWA 移动端

> 评估日期：2026-12-11 · 对应 Q1 Milestone "语音服务本地化" 和 Q2 "移动端伴侣"

---

## 一、sherpa-onnx 在 Electron 中的集成路径

### 当前架构

```
VoiceService.ts (637 行)
├── TTS: ElevenLabs API (https://api.elevenlabs.io/v1)
├── STT: OpenAI Whisper API (https://api.openai.com/v1/audio/transcriptions)
├── system-voice.ts: 系统 TTS (Windows SAPI / macOS AVSpeechSynthesizer)
└── live/: 实时音频流处理
```

**问题**：无 API key 时 TTS/STT 完全不可用。`system-voice.ts` 仅提供基础系统语音，质量低且不支持多语言。

### 推荐方案：sherpa-onnx (Rust N-API 绑定)

| 选项 | 优势 | 劣势 | 推荐度 |
|---|---|---|---|
| **sherpa-onnx-node** (N-API) | 官方维护、预编译二进制、支持 ASR+TTS+VAD | 需下载模型文件(50-300MB)、首次加载慢 | ⭐⭐⭐ 首选 |
| whisper.cpp (WASM) | 纯 WASM 无原生依赖 | 性能差 3-5x、内存占用高 | ⭐⭐ 备选 |
| Piper (Rust) | 轻量 TTS、多语言 | 仅 TTS 无 ASR | ⭐⭐ 补充 |
| MLX (macOS only) | 原生 Apple Silicon 加速 | 跨平台不可用 | ⭐ 仅 macOS |

### 集成步骤（预估 2 周）

1. **W1-D1~2**：添加 `sherpa-onnx-node` 依赖，验证 Electron 主进程加载
   - 模型文件放在 `resources/models/` 目录（不进 asar，运行时读取）
   - ASR 模型：`sherpa-onnx-zh-en-2019-12-13`（中英混合，~100MB）
   - TTS 模型：`vITS-zh` 或 `piper-zh_CN`（~50MB）

2. **W1-D3~5**：重构 VoiceService 为策略模式
   ```typescript
   interface VoiceBackend {
     transcribe(audio: ArrayBuffer): Promise<string>;
     synthesize(text: string): Promise<ArrayBuffer>;
     readonly isLocal: boolean;
   }
   // 现有 ElevenLabsBackend / WhisperBackend → 云端
   // 新增 SherpaOnnxBackend → 本地离线
   // 自动降级：无 key 时用本地，有 key 时优先云端
   ```

3. **W1-D6~7**：UI 设置面板增加"语音引擎"选择（自动/本地/云）
   - 添加 i18n key：`settingsx.voice.engine`、`settingsx.voice.modelDownload`
   - 首次使用时下载模型（进度条）

4. **W2**：测试 + 性能基准
   - 离线 STT 准确率（中英文混合）
   - TTS 延迟 < 2s（首包）
   - 内存占用 < 200MB

### 包体积影响

- sherpa-onnx-node 预编译：~15MB（node_modules）
- ASR 模型：~100MB（按需下载，不进包）
- TTS 模型：~50MB（按需下载）
- **结论**：不影响安装包体积，模型首次运行时下载到用户目录

---

## 二、renderer-web → PWA 可行性评估

### 现有基础

```
src/renderer-web/
├── main.tsx          # 独立入口（非 Electron）
├── browser-entry.tsx # 浏览器登录页
├── TaskTimeline.tsx  # 任务时间线
├── TaskGovernance.tsx# 审批/决策
├── TaskArtifacts.tsx # 工件查看
├── TaskFollowUp.tsx  # 后续跟进
└── TaskCancellation.tsx
```

**已有**：独立 React 入口、任务查看/审批/工件 UI、API 通信层。
**缺失**：Service Worker、manifest.json、推送通知、离线缓存、安装提示。

**进展（2026-12-20）— PWA 壳（W1）已落地**：`src/renderer/public/manifest.webmanifest`（ThWork 品牌、standalone、含可安装图标）+ 无依赖的 `src/renderer/public/sw.js`（运行时缓存同源静态资源、导航离线回退，API 保持在线不缓存）+ `src/renderer-web/index.html` 接入 manifest 链接、theme-color、apple-mobile 元与 SW 注册；`WebAccessServer` 增加 `manifest+json` MIME。推送通知（W2）尚未实现。测试：`src/renderer-web/__tests__/pwa-shell.test.ts`。
**进展（2026-12-21）— W2-a 安装提示已落地**：`src/renderer-web/pwa-install-prompt.tsx` 捕获 `beforeinstallprompt`，以可关闭的安装 pill 呈现（i18n 键 `settingsx.webaccess.pwaInstall/pwaInstallDesc/pwaLater`；“稍后再说”与安装成功按 origin 持久化于 localStorage，不再打扰；无该事件的浏览器不显示）+ `browser-entry.css` 移动端（≤640px、safe-area）样式；web 入口品牌文案统一为 ThWork（契约头 `X-CoWork-CSRF` 与 `cowork web` CLI 名保持不变）。W2-b Web Push 与 W2-c 离线任务缓存尚未开始。
**进展（2026-12-21 晚）— W2-b 推送 + W2-c 离线已落地**：W2-b Web Push——`src/host/web/web-push.ts`（零依赖 VAPID P-256 密钥 + ES256 JWS 授权 + AES-128-GCM 载荷，4096B 上限截断，404/410/401/403 剪枝）+ `src/host/services/web-push-store.ts`（密钥与订阅存加密 SecureSettings `web-push` 类目，不写明文）+ `WebApplication` 路由 `push/public-key`、`push/subscribe`、`push/unsubscribe`（会话 + CSRF + 精确 Origin）+ 契约 additive `WebSessionBootstrap.pushVapidPublicKey`（不 bump 版本）+ `NotificationService.subscribeAdded` 挂钩（inbox 新增条目 → 扇出推送，复用既有收件箱，不另建存储）；浏览器侧 `src/renderer-web/pwa-push.ts`（permission + pushManager.subscribe + 会话路由登记）+ `pwa-push-ui.tsx`（左下角通知开关 chip、离线横幅）+ `sw.js` push/notificationclick 处理（点击聚焦已开工作台，不叠窗）。W2-c 离线——`src/renderer/host/web-task-cache.ts`（IndexedDB `thwork-web-cache`，按 workspace 存最近 50 条任务行）+ bridge `listTasks` 成功写缓存、首屏 `HOST_UNAVAILABLE` 时离线回退 + `PwaOfflineBanner`。工件预览元数据缓存留作后续。测试：`web-push.test.ts`、`web-task-cache.test.ts`、`WebApplication.test.ts`（push 路由）、`pwa-shell.test.ts`（接线断言）。

### 推荐路径（预估 3 周，Q2）

1. **W1：PWA 壳**
   - 添加 `manifest.json`（name/icons/theme_color）
   - Service Worker（Workbox 或手写）：缓存静态资源 + API 响应
   - `link rel="manifest"` + `beforeinstallprompt` 事件处理
   - 构建：Vite 独立 PWA 入口 → `dist/pwa/`

2. **W2：推送 + 离线**
   - Web Push（需要后端推送服务，可复用现有 host gateway）
   - 通知：任务完成/审批请求/定时任务触发
   - 离线模式：缓存最近 50 条任务 + 工件预览

3. **W3：原生 App 骨架（可选）**
   - 基于 PWA 用 Capacitor 包装 iOS/Android
   - 最小功能：任务列表 + 审批 + 推送
   - 后续迭代：完整 Mission Control 移动端

### 技术风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| Service Worker 在 WebView 中兼容性 | 部分 Android WebView 不支持 | Capacitor 用系统 WebView，测试覆盖 |
| Web Push 需要 HTTPS + 证书 | 自签名开发环境不工作 | 开发用 `localhost`，生产用 Let's Encrypt |
| 大文件工件离线缓存 | 存储配额限制 | 只缓存元数据 + 缩略图，文件按需加载 |

---

## 三、总结

| 任务 | 技术选型 | 工作量 | 风险 | 建议 |
|---|---|---|---|---|
| 本地语音 | sherpa-onnx-node (N-API) | 2 周 | 中（模型下载/加载） | Q1 立即启动 |
| PWA 移动端 | Vite PWA + Workbox + Capacitor | 3 周 | 低（已有 80% UI） | Q2 启动 |
