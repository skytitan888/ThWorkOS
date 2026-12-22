# W3 原生 App 骨架（Capacitor）

> 对应 [p1-voice-pwa-evaluation](p1-voice-pwa-evaluation.md) 的 W3 阶段：用 Capacitor
> 把 PWA 工作台包装成 iOS/Android 原生壳。本文档随骨架代码一起落地（W3 骨架版）。

## 设计原则

1. **单一 UI**：原生 App 不写第二套界面。WebView 里跑的就是 `dist/web` 的 ThWork 工作台
   （与浏览器/PWA 同一份代码），原生层只提供：WebView 容器、宿主地址管理、
   前后台感知、（W3.1）原生推送。
2. **零运行时依赖**：web 端不引入任何 `@capacitor/*` 包。容器桥接对象在运行时由
   Capacitor 注入，`src/renderer-web/native-env.ts` 通过一个窄的 ambient 面读取它；
   普通浏览器里这些 API 全部安全降级为 no-op。
3. **不存密钥**：原生壳不包含任何凭据/令牌。认证完全沿用宿主网关的
   会话模型（cookie + CSRF + 一次性配对码）；原生 App 里登录走的是同一个
   工作台界面，与浏览器入口无差别。

## 连接模型

```
原生壳（Capacitor WebView）
  │  首启：加载内置 dist/web（Capacitor 本地 scheme / localhost）
  │  native-env 检测到 Capacitor + 已存宿主地址 → location.replace(host)
  ▼
宿主网关 http(s)://<你的电脑>:<端口>/   ← `cowork web` 启动的 Web 访问服务
  │  同源的 session bootstrap + ws-ticket + WebSocket RPC（transport.ts 不变）
  ▼
完整工作台：任务列表 / 审批 / 离线缓存（W2-c）/ 推送开关（W2-b）
```

- 宿主地址由用户在**首次连接界面**输入（`browser-entry.tsx` 的原生宿主表单，
  仅 `nativeEnv.isNative()` 时显示），经 `normalizeHostUrl` 校验后存入
  localStorage（键 `thwork-host-url`），之后每次启动自动直达。
- 校验规则：仅 http/https；裸 `host:port` 默认补 `https://`；拒绝
  `javascript:`/`file:`/`ws:` 等一切非 web 协议。
- iOS 生产包中非 localhost 必须 HTTPS（WebView 限制）；同网段自签或 Let's
  Encrypt 均可。开发包允许 cleartext localhost。

## 文件清单

| 文件 | 角色 |
|---|---|
| `capacitor.config.json` | 骨架配置：`appId=com.thwork-os.app`、`webDir=dist/web`、Android scheme=https |
| `src/renderer-web/native-env.ts` | 环境探测 + 宿主地址归一化/持久化 + 前后台订阅（纯函数，node 可测） |
| `src/renderer-web/browser-entry.tsx` | 原生宿主表单 + 启动时自动跳转已存宿主 |
| `src/renderer-web/__tests__/native-env.test.ts` | 上述逻辑的单测（内存 storage 假件） |
| `src/renderer-web/__tests__/pwa-shell.test.ts` | 第 6 项：骨架接线静态断言 |
| `.gitignore` | `/android/`、`/ios/`（Capacitor 生成的原生工程只留本地） |
| `package.json` | `native:add` / `native:sync`（`npx -y @capacitor/cli@7`，不进 lockfile） |

## 本地构建步骤（原生工程不入库）

```bash
# 1. 生成原生工程（每台开发机本地生成，不进 git）
npm run native:add -- android        # 或 ios
npm run native:sync                  # build:web + cap sync

# 2. 打包
cd android && ./gradlew assembleDebug   # Android
cd ../ios && pod install && xcodebuild ... # iOS（Xcode 打开 ios/ThWork OS）
```

## 与 W2 的关系 / W3.1 边界

- **W2-b（Web Push）** 在浏览器与原生 WebView 里都可用（iOS 16.4+ 支持 Web Push）。
  `nativePushReady()` 检测容器是否装了原生推送插件——目前没装，返回 false。
- **W3.1（后续，未做）**：`@capacitor/push-notifications`（Android FCM / iOS APNs）+
  宿主侧推送路由复用；App 生命周期深度集成（后台保活、deeplink 直达任务）；
  完整 Mission Control 移动端裁剪。

## 验证

- `npx vitest run src/renderer-web/__tests__/native-env.test.ts src/renderer-web/__tests__/pwa-shell.test.ts`
- `npm run build:web` 后 `dist/web` 含 `capacitor.config.json` 所指的完整 shell。
