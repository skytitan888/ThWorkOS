# ThWork OS

<p align="center">
  <img src="src/renderer/public/thwork-os-logo-main.svg" alt="ThWork OS" width="120">
</p>

<h3 align="center">开源 AI Agent 桌面应用 — 每个操作可见、可控、可审批。</h3>

<p align="center"><strong>模型你选，其余全在你手里。</strong></p>

<p align="center">
  <a href="https://github.com/skytitan888/ThWorkOS"><img src="https://img.shields.io/badge/GitHub-ThWorkOS-blue" alt="GitHub"></a>
  <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/version-0.5.64-green" alt="Version">
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS-lightgrey" alt="Platform">
</p>

<p align="center">
  <strong>English</strong> &middot; <a href="i18n/README.zh-CN.md">简体中文</a>
</p>

CoWork OS is a free, open-source alternative to Claude Cowork: an AI agent desktop app for macOS and Windows that does real work for you on your own computer, with files, documents, the browser, your inbox and scheduled jobs. Claude now runs Pro and Max tasks in Anthropic's cloud; CoWork OS runs them on your machine with the model you choose. Bring your own API key for OpenAI, Anthropic, Gemini, OpenRouter and other providers, or run local models through Ollama, and message it from WhatsApp, Telegram or Slack, which also makes it a desktop alternative to OpenClaw. Every action is visible as it happens, and with the default **Ask for approval** profile the agent works freely inside your workspace but stops and asks before anything that leaves it: sending, network access, credentials, exports, or files outside the workspace. Your workspace, memory, skills and history stay on your machine. Model providers may charge for usage and receive the data needed for the tasks you run. [What you own](docs/what-you-own.md)

<p align="center">
  <img src="resources/branding/images/readme-demo.gif" alt="A task in CoWork OS: the plan fills in, the agent asks before running a command, and the finished spreadsheet opens beside the chat" width="820">
</p>

<p align="center"><sub>MIT licensed · runs on your machine · 17,000+ automated tests · <a href="ZeroLeaks-Report-jn70f56art03m4rj7fp4b5k9p180aqfd.pdf">independent security assessment</a> · <a href="docs/security-guide.md#post-quantum-readiness">post-quantum ready</a> · contributions welcome</sub></p>

## What you can do with it

- **Turn a folder of files into finished work.** "Make a spreadsheet of these invoices with a total per vendor" — the spreadsheet opens beside the chat, editable, and you can ask for changes in place.
- **Get through your inbox without losing control.** It triages, summarizes and drafts replies; nothing is sent until you approve it.
- **Research in a browser you can watch.** The agent browses in a visible window you can take over at any time, and hands back a report with its sources.
- **Put a bot on a schedule.** A bot with its own memory posts a morning summary to Telegram, Slack or Discord, and asks you before it acts outside its scope.
- **Make 3D models and game assets.** "Make a low-poly treasure chest for my Godot game" — Meshy builds it, the approval card names the credit cost first, and the model appears in the chat as a 3D view you can spin, animate and download. [3D Models with Meshy](docs/meshy-3d.md)
- **Work on code with every command shown.** Real terminal tabs, diffs and test runs in the timeline, and approvals for anything risky.
- **Keep it all local if you want.** Run on Ollama or LM Studio on your own machine, or sign in with OpenRouter and use free models with no API key to copy.

<table>
  <tr>
    <td width="33%"><img src="resources/branding/images/readme-today.webp" alt="Today: one card per decision that needs you"></td>
    <td width="33%"><img src="resources/branding/images/readme-approval.webp" alt="An approval card in the middle of a task"></td>
    <td width="33%"><img src="resources/branding/images/readme-workbench.webp" alt="A generated spreadsheet open beside the conversation"></td>
  </tr>
  <tr>
    <td align="center"><sub>Today: what needs you, one card each</sub></td>
    <td align="center"><sub>Every risky step waits for your answer</sub></td>
    <td align="center"><sub>Results open beside the chat</sub></td>
  </tr>
</table>

| | |
| --- | --- |
| **See every step, approve the risky ones** | The timeline shows each file read, command and edit as it happens. Access profiles (Ask for approval, Approve for me, Full access, Custom) decide what waits for you, and hard limits hold even if you approve. [Access profiles](docs/access-profiles.md) |
| **Get finished files, not just answers** | Documents, spreadsheets, decks, web pages and PDFs open beside the agent, editable, and you can ask for changes without starting over. [Everything Workbench](docs/everything-workbench.md) |
| **An inbox that drafts, you send** | Local-first triage, search across your mail, and reply drafts; sending always waits for you. [Inbox Agent](docs/inbox-agent.md) |
| **A browser you can watch and take over** | Real tabs that stay loaded, downloads and history, and logins filled only on the exact site after you confirm. [Browser Workbench](docs/browser-workbench.md) |
| **Bots that work while you don't** | Bots with their own memory, model and schedule, reachable on Telegram, Slack, Discord, WhatsApp and more. [Bots](docs/bots-and-conversations.md) · [Channels](docs/channels.md) |
| **Memory you can open and edit** | What CoWork knows about you is plain markdown in a local git folder: read it, change it, sync it or delete it. [Memory](docs/features.md#persistent-memory-system) |
| **Any model you choose, switch any time** | OpenRouter sign-in with free models, ChatGPT sign-in, local Ollama or LM Studio, or API keys for Claude, OpenAI, Gemini, Groq and more, per conversation. [Models & Access](docs/providers.md) |
| **Post-quantum ready security** | Connections to Claude, OpenAI, Gemini, OpenRouter and Groq already use hybrid post-quantum key exchange, which protects traffic recorded today from being decrypted later by a quantum computer. Saved secrets are encrypted with AES-256, SSH tunnels refuse hosts you have not trusted, and the update check is built for a classical plus a post-quantum signature (not switched on yet). [What is covered today](docs/security-guide.md#post-quantum-readiness) |
| **A computer-use agent you can stop and watch** | Instant commands run model-free behind a static risk floor; side-effecting actions pass a Jev risk gate; guide mode is a fail-closed whitelist; double-Esc kills the lane instantly; a ghost cursor and numbered badges show what the agent is doing on screen. [Computer-Use Safety](docs/security/security-model.md#computer-use-safety) |

## Why CoWork OS?

| If you use… | You might choose CoWork OS when you want… |
| --- | --- |
| A terminal agent (Hermes Agent, OpenClaw, Claude Code) | The same kind of agent in a desktop app, with approvals you can see, files that open beside the chat, and memory you can read. CoWork can import a Hermes or OpenClaw setup. |
| A hosted desktop assistant (ChatGPT, Claude Cowork) | An open-source app where you pick the model, run local models, and keep your workspace, memory and history on your machine. |
| A coding agent (Cursor, Codex) | One workspace for code and everything around it: documents, inbox, browser, bots and schedules. |

These are fit notes, not rankings; see [Compare CoWork OS](docs/comparisons/index.md) for each product's strengths and the evidence behind each page.


## Install

**macOS** (Apple Silicon, macOS 13 or later). No Gatekeeper dialog:

```bash
curl -fsSL https://coworkosapp.com/install.sh | bash
```

**Windows** (64-bit), in PowerShell. No SmartScreen prompt:

```powershell
irm https://coworkosapp.com/install.ps1 | iex
```

**Any platform with Node.js 24**, including Intel Macs. Installs the desktop app and the `cowork` CLI:

```bash
npm install -g cowork-os
```

Linux servers: use the [packaged headless server](docs/vps-linux.md). Re-run the same command to update.

<details>
<summary>Trouble installing? Use the DMG or EXE instead</summary>

Download the installer from [GitHub Releases](https://github.com/CoWork-OS/CoWork-OS/releases/latest). Releases are not notarized by Apple or code signed for Windows, so a browser download needs one extra step the first time:

- **macOS DMG:** drag CoWork OS into Applications and open it. When macOS says it was not opened, click **Done**, then go to **System Settings > Privacy & Security** and click **Open Anyway**. Step-by-step screenshots: [macOS Installation](docs/macos-installation.md).
- **Windows EXE:** when SmartScreen says **Windows protected your PC**, click **More info > Run anyway**. Checksums and antivirus notes: [Windows Installation](docs/windows-installation.md).
- **macOS 12 Monterey:** `0.5.51` is the last compatible release: `npm install -g cowork-os@0.5.51`.

</details>

## Getting started

1. **Open CoWork OS.** On macOS the first start may ask for the `cowork-os Safe Storage` keychain item; click **Always Allow**.
2. **Pick a model.** Choose **Continue with OpenRouter** for free models with no API key to copy (from 0.5.61), sign in with ChatGPT, use a detected local Ollama model, or paste an API key. Free options are marked, and you can switch models any time.
3. **Describe a task**, for example "make a spreadsheet of my last ten invoices from ~/Downloads", or pick one from the use-case gallery.
4. **Watch and approve.** The timeline shows each step. Work inside the workspace runs on its own; anything that sends, reaches the network, uses credentials or leaves the workspace waits for your answer.

From the terminal: `cowork` opens the terminal UI and `cowork run "who are you?"` runs a one-shot task against the same local profile. [Getting Started](docs/getting-started.md) · [CoWork CLI](docs/cli.md)

## Migrating from Hermes or OpenClaw

Bring your Hermes Agent or OpenClaw setup with you (from 0.5.61). CoWork reads `~/.hermes` or `~/.openclaw` without changing it and shows what it would import before anything is written: persona, memory, your own skills, model choice, chat bots and their allowlists, and scheduled jobs. API keys and bot tokens come over only if you ask, and go to the operating system's encrypted storage.

```bash
cowork import --from hermes --dry-run
cowork import --from hermes
```

Use `--from openclaw` for OpenClaw, `--from claude-code` or `--from cursor` for your coding tools' instructions, skills, MCP servers and allowed commands, or **Settings > Import** in the app; first-run setup offers it when it finds any of them. You can also keep running your existing Hermes and hand tasks to it from CoWork over ACP. Guides: [Migrating from Hermes](docs/migrating-from-hermes.md) · [Migrating from OpenClaw](docs/migrating-from-openclaw.md) · [Importing from Claude Code and Cursor](docs/migrating-from-claude-code-and-cursor.md)

## Documentation

| | |
| --- | --- |
| [Getting Started](docs/getting-started.md) | Install, first model, first task |
| [Feature Tour](docs/feature-tour.md) | Why CoWork OS, how a task runs, and the full feature inventory |
| [Features](docs/features.md) | Categorized feature reference |
| [Models & Access](docs/providers.md) | Provider routes, sign-ins, local models, fallbacks |
| [Migrating from Hermes](docs/migrating-from-hermes.md) · [OpenClaw](docs/migrating-from-openclaw.md) · [Claude Code and Cursor](docs/migrating-from-claude-code-and-cursor.md) | Import persona, memory, skills, MCP servers, bots and schedules |
| [Access Profiles](docs/access-profiles.md) | Approvals, sandbox, network and filesystem policy |
| [Security Guide](docs/security-guide.md) | Threat model, guardrails, sandboxing, credential storage, post-quantum status |
| [Self-Hosting](docs/self-hosting.md) | Linux server, Docker and remote access |
| [Development](docs/development.md) | Build from source and run the tests |
| [All docs](docs/index.md) · [Changelog](CHANGELOG.md) · [Release Notes 0.5.63](docs/release-notes-0.5.63.md) | |

## Community

- **Chat:** [Discord](https://discord.gg/UjykKwjhRC): #help for questions, #show-and-tell for what you built, #contributors for working on CoWork OS
- **News and updates:** [@Cowork_os on X](https://x.com/Cowork_os)
- **Questions and ideas:** [GitHub Discussions](https://github.com/CoWork-OS/CoWork-OS/discussions)
- **Bugs and requests:** [Issues](https://github.com/CoWork-OS/CoWork-OS/issues). We reply within a day.
- **Contribute:** start with a [good first issue](https://github.com/CoWork-OS/CoWork-OS/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) and read [CONTRIBUTING.md](CONTRIBUTING.md).
- **Read Chinese?** [`i18n/README.zh-CN.md`](i18n/README.zh-CN.md) needs a native-speaker review: see [#635](https://github.com/CoWork-OS/CoWork-OS/issues/635).
- **Security reports:** [SECURITY.md](SECURITY.md)

<!-- COWORK_PUBLIC_ADOPTION_STATS_START -->
### Public Adoption Signals

| Signal | Current | All time |
|---|---:|---:|
| GitHub stars | 583 | n/a |
| GitHub forks | 123 | n/a |
| Installer/server downloads | 12,047 | 12,047 |
| Download delta | +184 | n/a |
| npm downloads | 618 (last week) | 12,939 |
| GitHub views, last 14-ish days | 1,664 total / 915 unique | n/a |
| GitHub clones, last 14-ish days | 10,038 total / 1,269 unique | n/a |

Generated 2026-12-22T10:07:23.782Z. These are public GitHub/npm adoption signals, not active-user or in-app telemetry numbers. All-time values are shown only where the source API provides lifetime coverage. [Full report](docs/public-adoption-stats.md).
<!-- COWORK_PUBLIC_ADOPTION_STATS_END -->

 ## License

 MIT License. See [LICENSE](LICENSE).
---

ThWork OS 是一款基于 [CoWork-OS](https://github.com/CoWork-OS/CoWork-OS) 的开源 AI Agent 桌面应用（Electron + React + TypeScript），支持 macOS 和 Windows。它帮你做真实的工作：文件、文档、浏览器、收件箱、定时任务。

**核心特性：**
- 自带 API key（OpenAI、Anthropic、Gemini、OpenRouter）或本地模型（Ollama / LM Studio）
- 每一步操作实时可见，风险操作（发送、网络、凭证）必须审批
- 工作区、记忆、技能、历史全在本地
- 通过 WhatsApp、Telegram、Slack、Discord 等渠道远程交互
- 内置 150+ 自动化技能
- 多 Agent 协作、任务控制、实时语音
- **简体中文本地化**（内置 i18n，可在设置中切换）

## 安装

**Windows (64-bit)**：从 [GitHub Releases](https://github.com/skytitan888/ThWorkOS/releases) 下载 ZIP 包，解压后运行 `ThWorkOS.exe`。

**macOS (Apple Silicon)**：下载 DMG，拖到 Applications，首次打开在 系统设置 → 隐私与安全性 中允许。

**从源码运行：**

```bash
git clone https://github.com/skytitan888/ThWorkOS.git
cd ThWorkOS
npm install
npm run build
npx electron .
```

## 快速开始

1. **打开 ThWork OS**，首次启动会引导你选择 AI 模型提供商
2. **描述任务**，例如"帮我整理 ~/Downloads 里最近 10 份发票做成表格"
3. **观察并审批** — 时间线实时展示每一步，风险操作暂停等待你的确认

## 项目结构

```
src/
├── electron/       # 主进程（Electron）
├── renderer/       # 前端 UI（React + TypeScript）
│   ├── i18n/       # 国际化和中文本地化
│   └── components/ # UI 组件
├── shared/         # 共享类型和工具
└── host/           # 浏览器 host 服务
```

## 开发

```bash
# 类型检查
npx tsc -p tsconfig.json --noEmit

# 运行测试
npx vitest run src/renderer

# 代码检查
npx oxlint src -c .oxlintrc.json --tsconfig tsconfig.json

# 完整构建
npm run build:electron
npm run build:react

# 打包
npm run package:win:x64
```

## 上游同步

本项目基于 [CoWork-OS](https://github.com/CoWork-OS/CoWork-OS) 开发。上游更新通过 `git fetch upstream && git merge upstream/main` 合并，冲突解决时保留我们的 i18n 中文和 ThWork 品牌改动。
## 路线图

详细规划见 [docs/thwork-evolution-plan.md](docs/thwork-evolution-plan.md)，项目愿景见 [docs/VISION.md](docs/VISION.md)。

当前 GitHub Milestones：
- **Q1（2027-01~03）**：文档与信任建设 / 语音本地化 / 构建瘦身 / e2e 测试
- **Q2（2027-04~06）**：移动端伴侣 / 嵌入式 Agent 运行时
- **Q3（2027-07~09）**：插件市场 / 性能优化
- **Q4（2027-10~12）**：企业功能 / 社区与 1.0 发布

## 许可证

MIT License。基于 [CoWork-OS](https://github.com/CoWork-OS/CoWork-OS)（MIT）。
