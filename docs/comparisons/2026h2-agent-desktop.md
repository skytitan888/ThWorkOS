---
title: 2026 H2 AI Agent Desktop Landscape
description: Snapshot comparison of desktop AI agent projects across commercial and open-source lines, with scoring dimensions and implications for ThWork OS.
---

# 2026 H2 AI Agent Desktop Landscape

> Snapshot from 2026-12 (8 web-search rounds: vendor pages, GitHub, the archestack 106-item ranking, OSWorld leaderboard citations, and third-party reviews).
> "Desktop AI agent" carries at least three meanings in 2026: (1) file/document assistant, (2) an agent workbench driving coding CLIs, (3) a true computer-use agent that clicks the screen. This report centers on (3), with (1) and (2) as reference.

## Landscape at a glance

**Commercial line, four threads:**

1. **Real-time voice computer-use**: OpenAI Skydive (Dec 12, Mac ChatGPT only) — continuous video stream + speak-and-click, ~2 minutes per OSWorld 2.1 task (vs ~11 minutes for the older loop, a claimed 10x speedup).
2. **Cloud virtual computer + local takeover**: Claude Cowork (merged into the Claude main app), Meta Muse (one cloud VM per agent + Sentinel safety agent gating egress + Confidential VM), Manus Studio (My Computer local mode + tiered permissions), Grok Bot (included with X Subscription).
3. **OS-native agents**: Microsoft Copilot Actions (Windows Agent Workspace, policy control + auditable sandbox), Gemini Agent (desktop on Win/macOS, clicks inside background windows, Alt+Space summon).
4. **Model-vendor desktop workbenches**: Kimi Work (K2.6 open-weights, claimed 300 parallel agents, three-tier file permissions, browser extension), Perplexity Personal Computer (25+ frontier models scheduled per step, Hybrid Compute keeps sensitive tasks on the Mac).

**Open-source line, four threads:**

1. **Chat-channel gateway**: OpenClaw (396k stars, #7 globally in 2026, self-hosted Gateway connecting Discord/Telegram/iMessage etc., agents run on your machine).
2. **MCP computer-use services**: iFurySt/open-computer-use (3.3k, open replacement for Codex Computer Use, Accessibility-API based), QwenLM/open-computer-use (Alibaba, a11y-driven + Chrome extension), microsoft/Hybrid-Computer-Use (unified programmatic + semantic + visual MCP, shipped Oct 8), loomhand/shuttle (AGPL, kill switch / allowlist / confirmation gate).
3. **Skydive-style open replacements (cluster release in December)**: ArsiDesk (Windows), OpenDive (TypeScript, continuous screen stream instead of screenshot loop), opensky (local a11y exact control-name match, 266 ms single command), open-cowork (Claude Cowork replacement, BYOK).
4. **Research SOTA**: Simular Agent-S / Agent S3 (first OSWorld score above human, 72.60%; Sai at 73% on OSWorld 2.0, beating GPT/Opus more cheaply), TuriX-CUA (3.2k stars, OSWorld 64.2%, 80% on its own Mac benchmark).

## Top-25 table

Scoring dimensions: **screen control / local execution depth / technical advancement (benchmarks, architecture) / UI & feedback visualization / ecosystem & popularity**. Stars out of 5.

| # | Project | Type | Screen control | Local depth | Technical | UI/Feedback | Ecosystem | One-liner |
|---|---------|------|:--:|:--:|:--:|:--:|:--:|-----------|
| 1 | OpenAI Skydive (ChatGPT Desktop, Mac) | Commercial | ★★★★★ | ★★★★ | ★★★★★ | ★★★★★ | ★★★★★ | Continuous video stream + voice, 10x speed; Mac only, dedicated safety stack |
| 2 | Claude Desktop / Cowork (Anthropic) | Commercial | ★★★★ | ★★★★★ | ★★★★★ | ★★★★ | ★★★★★ | chat+cowork merged, sub-agent parallelism, direct local folder I/O, Linux beta |
| 3 | OpenClaw | Open MIT | ★★★ | ★★★★★ | ★★★★ | ★★★ | ★★★★★ (396k★) | Self-hosted gateway + 11 chat channels; ecosystem first, screen control not its focus |
| 4 | Microsoft Copilot Actions | Commercial | ★★★★ | ★★★★★ | ★★★★ | ★★★ | ★★★★★ | Windows Agent Workspace: sandbox, policy, audit; strongest enterprise compliance |
| 5 | Manus Studio (My Computer) | Commercial | ★★★★ | ★★★★ | ★★★★ | ★★★★ | ★★★★ | Cloud tasks + local takeover dual mode, tiered permissions, phone-remote desktop |
| 6 | Gemini Agent (Desktop) | Commercial | ★★★★ | ★★★★ | ★★★★ | ★★★★ | ★★★★ | Background-window clicks without stealing the cursor, Alt+Space global summon |
| 7 | Perplexity Personal Computer / Comet | Commercial | ★★★★ | ★★★★ | ★★★★ | ★★★★ | ★★★★ | 25+ models scheduled per step; Hybrid Compute; broadest browser control |
| 8 | Kimi Work (Moonshot) | Commercial | ★★★ | ★★★★★ | ★★★★ | ★★★★ | ★★★★ | 300 parallel agents, K2.6 open weights, three-tier permissions; best Chinese ecosystem |
| 9 | Meta Muse | Commercial | ★★★ | ★★★★ | ★★★★ | ★★★★ | ★★★★ | Cloud VM per agent + Sentinel egress approval + Confidential VM; regional limits |
| 10 | Agent-S / Agent S3 (Simular) | Open research | ★★★★★ | ★★★★ | ★★★★★ | ★★★ | ★★★★ | OSWorld 72.6%, first above human; win/mac installers, local Ollama supported |
| 11 | screenpipe | Open (source-visible) | ★★ | ★★★★★ | ★★★★ | ★★★ | ★★★★ (22.7k★) | Continuous screen+audio recording with a11y-tree index, MCP/REST output; memory-layer standard |
| 12 | TuriX-CUA | Open MIT | ★★★★ | ★★★★ | ★★★★ | ★★★★ | ★★★★ (3.2k★) | OSWorld 64.2%; full desktop client, model swap via config.json |
| 13 | iFurySt/open-computer-use | Open MIT | ★★★★ | ★★★★ | ★★★★ | ★★★ | ★★★★ (3.3k★) | Non-invasive a11y computer-use MCP; works with any MCP client |
| 14 | QwenLM/open-computer-use | Open Apache | ★★★★ | ★★★★ | ★★★★ | ★★★ | ★★★★ (374★) | Alibaba: native desktop driver + TS/Python SDK + MCP + Chrome extension, three platforms |
| 15 | microsoft/Hybrid-Computer-Use | Open MIT | ★★★★ | ★★★★ | ★★★★★ | ★★★ | ★★★ (112★) | Unified programmatic + semantic + visual MCP; most advanced direction, still new |
| 16 | OpenDive | Open MIT | ★★★ | ★★★ | ★★★★ | ★★★ | ★★ (new) | Skydive-style TS agent, continuous screen stream instead of screenshot loop |
| 17 | ArsiDesk | Open MIT | ★★★ | ★★★ | ★★★ | ★★★ | ★★ (new) | Skydive replacement on Windows, fills the "Mac only" gap |
| 18 | opensky (Abhishek764) | Open MIT | ★★★★ | ★★★★ | ★★★★ | ★★★ | ★★ (new) | Local a11y exact control-name match → zero-model direct click (266 ms); `show numbers` overlay |
| 19 | open-cowork (coasty) | Open MIT | ★★★ | ★★★★ | ★★★ | ★★★★ | ★★★ (153★) | Claude Cowork replacement: screen-driven, approvals anywhere, BYOK, local/cloud/browser |
| 20 | Cherry Studio | Open AGPL | ★★ | ★★★★ | ★★★ | ★★★★★ | ★★★★★ (54.3k★) | King of multi-model clients: agents + tool permissions + Skills + MCP + knowledge base, best-polished UI |
| 21 | Jan | Open | ★ | ★★★★★ | ★★★★ | ★★★★ | ★★★★ (46.6k★) | Tauri + llama.cpp local inference, localhost:1337 OpenAI-compatible API |
| 22 | OpenWork | Open (MIT+EE) | ★★ | ★★★★★ | ★★★★ | ★★★★ | ★★★★ (24.7k★) | OpenCode base running local file agents, 50+ providers, shared MCP skills |
| 23 | OpenBot (nightly-labs) | Source-visible | ★★★ | ★★★★ | ★★★★ | ★★★★ | ★★★★ (16.1k★) | Coding CLIs as "resident teammates", A2A messaging, embedded browser, optional cua-driver |
| 24 | dsh-desktop (anywhere-labs) | Open MIT | ★★ | ★★★★ | ★★★ | ★★★★ | ★★★★ (37.5k★) | DeepSeek Harness desktop shell: plugin market, tray, phone remote |
| 25 | shuttle (loomhand) | Open AGPL | ★★★ | ★★★★ | ★★★★ | ★★★ | ★★ (59★) | MCP computer-use host: bundled model key + kill switch + allowlist/confirmation gate |

**Next up — ThWork OS** (skytitan888/ThWorkOS, v0.5.65-thwork.1): Electron + React; full Chinese localization, a 411-API connector catalog, free instant commands with a Jev risk gate, an Esc-twice killswitch, change-gated capture stream, ghost cursor, guide mode, numbered-overlay `label_point`, per-app notes, and a six-clock bench. Its positioning is roughly "OpenClaw's channel ecosystem + shuttle's safety gate + opensky's numbered overlay + screenpipe-style feedback visualization" as an in-house fusion; single-product popularity trails the table above, but its safety gating and feedback visualization are first-tier among open-source peers.

## Dimension deep-dives

### UI and feedback visualization

- **First tier (real-time visible feedback)**: Skydive (on-screen annotations/drawing, voice in one stream), Gemini (watch it click in background windows), Muse (cloud computer observable and takeable-over), **ThWork OS** (ghost cursor + numbered badges + live card, rare among open-source peers).
- **Second tier**: Claude Cowork (task progress + artifact return), Manus Studio (co-created workbench), Perplexity Comet (visible in-browser throughout), Cherry Studio (best pure-chat UI, but no screen-control visualization).
- **Weak tier**: OpenClaw (reports through chat channels, process invisible), Copilot Actions (runs in a sandbox, weak visibility), screenpipe (records but no echo).

### Feature surface

- **All-rounders**: Claude (files + browser + computer use + sub-agents), ChatGPT/Copilot (OS-level integration), Kimi Work (most parallel agents).
- **Screen-control specialists**: Skydive, Agent-S3, TuriX; beyond them the MCP family (open-computer-use ×3, shuttle, HCU) takes the "add hands to any agent" route.
- **Memory/context**: screenpipe (continuous screen memory) is alone at the top; OpenClaw and Kimi have session memory; most computer-use projects have no long-term memory.
- **Safety gating**: Copilot Actions (policy + audit) > Muse (Sentinel egress approval) > shuttle (killswitch + allowlist) > **ThWork OS** (Jev risk gate + Esc killswitch + guide-mode whitelist) > the rest (mostly per-action approvals or full pass).

### Technical advancement

- **Models/benchmarks**: Agent S3 (OSWorld 72.6%, first above human) and Sai (OSWorld 2.0 at 73%, low cost) are the publicly verifiable benchmarks; Skydive claims ~2 min/task on OSWorld 2.1 without independent replication.
- **Architecture routes**:
  - *Screenshot-decide-act loop* (traditional) → *continuous video stream real-time control* (Skydive, OpenDive) is H2's biggest generational leap;
  - *Pixel vision* → *a11y-tree-first* (QwenLM, iFurySt, opensky, HCU semantic interface) — faster, cheaper in tokens, more accurate; opensky's exact control-name match at 266 ms is the route's extreme;
  - *MCP-ification* has become the unified delivery form for open-source computer-use (HCU, open-computer-use ×2, shuttle, OpenComputerUse);
  - *Hybrid execution* (Perplexity Hybrid Compute, Copilot Agent Workspace, Manus cloud/local dual mode) is the commercial consensus.

### Commercialization

- Free and capable: Gemini Agent (free in four countries), Comet (full agent free, Plus $5), ChatGPT free tier.
- High paywalls: Skydive needs a paid ChatGPT tier and is Mac-only; Grok Bot needs X Subscription at $30/mo; Copilot Actions goes through Windows/enterprise channels.
- Self-hosted open source: OpenClaw, Jan, Cherry Studio, TuriX, and Agent-S all run subscription-free (own API keys or Ollama).

## Conclusions and implications for ThWork OS

1. **The speed battlefield moved to "continuous streams"**: screenshot loop (~11 min/task) → video-stream real time (~2 min). ThWork's change-gated capture stream + model-free instant commands (the opensky-style 266 ms route) sit exactly on this evolution line; the next step is to study a "true video stream" or local small-model pointing.
2. **a11y exact matching is the open-source chance to outflank pixel vision**: opensky/QwenLM/HCU prove control-name direct clicks are fast and accurate; ThWork's numbered overlay already exists — adding a11y-tree-driven auto-numbering aligns it with that route.
3. **Safety gating is the differentiator**: among commercial products only Copilot/Muse do systematic gating; among open source, ThWork (Jev gate + killswitch + guide mode) is the most complete — worth writing up and shipping as a story.
4. **Channel ecosystem decides popularity**: OpenClaw's 396k stars come from "use it inside the chat apps you already have." For ThWork, a chat channel (WeChat/Feishu/Telegram) buys more reach than more screen features.

## Key sources

- OpenAI Skydive: openai.com/index/meet-skydive/ · theverge.com (OSWorld 2.1 data) · techcrunch.com
- Claude Cowork: claude.com/product/cowork · claude.com/docs/cowork/overview
- Copilot Actions: blogs.windows.com (Insider Blog 11/17, Experience Blog 10/16)
- Gemini Agent: blog.google (12/14) · gemini.google/desktop
- Manus Studio: manus.im/docs/features/desktop · manus.im/desktop
- Kimi Work: kimi.com/products/kimi-work · decrypt.co (300 agents, K2.6)
- Muse / Grok Bot: thurrott.com (12/16 Windows edition) · aifieldreport.com · powerdrill.ai
- Perplexity: perplexity.ai/hub/products/computer · perplexity.ai/help-center (11/23)
- OpenClaw: github.com/openclaw/openclaw (396,329★, star-history.com global #7)
- Agent-S: github.com/simular-ai/Agent-S (OSWorld 72.60%, Sai 73%)
- TuriX-CUA: github.com/TurixAI/TuriX-CUA (3,177★, OSWorld 64.2%)
- open-computer-use: github.com/iFurySt/open-computer-use (3,282★) · github.com/QwenLM/open-computer-use (374★)
- HCU: github.com/microsoft/Hybrid-Computer-Use (112★, 10/08)
- ArsiDesk: dev.to (12/16) · OpenDive: dev.to (12/15) · opensky: github.com/Abhishek764/opensky (12/15) · shuttle: github.com/loomhand/shuttle (10/17) · open-cowork: github.com/coasty-ai/open-cowork
- screenpipe / Cherry Studio / Jan / OpenWork / OpenBot / dsh-desktop: archestack.com/best-of-ai/desktop-apps (106-item ranking page updated 2026-12)
