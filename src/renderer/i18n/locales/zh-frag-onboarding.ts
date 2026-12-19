/**
 * Chinese translations for the onboarding conversation and first-run UI.
 */
export const zhFragOnboarding: Record<string, string> = {
  // SCRIPT conversation lines
  "onboarding.script.greeting": "初始化中...",
  "onboarding.script.systemsOnline": "系统已就绪。",
  "onboarding.script.intro":
    "我是你的开源 AI 超级应用：一个集工具、文件、记忆、智能体和自动化于一体的工作空间。",
  "onboarding.script.askName": "在我们开始之前，你想怎么称呼我？",
  "onboarding.script.confirmName": "{name}，不错的选择。我会在每次对话中都使用这个称呼。",
  "onboarding.script.confirmNameDefault": "那就叫我 ThWork 吧。随时准备好。",
  "onboarding.script.askAssistantTraits": "你希望我成为什么样的助手？选择最适合你的风格。",
  "onboarding.script.confirmAssistantTraits":
    "好的，我已经了解你的偏好方向。接下来让我了解一下和你共事的人。",
  "onboarding.script.askUserProfile": "那我该怎么称呼你呢？",
  "onboarding.script.confirmUserProfile":
    "明白了。我会在每次交互中都用这个称呼，让一切从一开始就感觉更亲切。",
  "onboarding.script.askTimeDrains": "你的时间最常消失在哪里？选择那些真正拖慢你一天节奏的事情。",
  "onboarding.script.confirmTimeDrains": "很好。这些正是我应该重点关注的瓶颈。",
  "onboarding.script.askPriorities": "基于你的回答，你最希望我优先帮你解决什么？选出最重要的几项。",
  "onboarding.script.confirmPriorities": "很好。这些足够具体，我可以从一开始就围绕它们来优化。",
  "onboarding.script.askTools": "哪些应用或工具是你的工作流核心？包括那些我应该当成主基地的东西。",
  "onboarding.script.confirmTools": "好的。我会把这套工具当作你的工作平台，而不是每次都从零开始。",
  "onboarding.script.askResponseStyle": "你希望我怎样回复你？",
  "onboarding.script.confirmResponseStyle":
    "明白了。除非任务明确需要不同的形式，我会保持这种回复风格。",
  "onboarding.script.askAdditionalGuidance":
    "设置前的最后一件事：有没有什么你希望我永远记住的事情？",
  "onboarding.script.confirmAdditionalGuidance": "好的。我会把这一点纳入我们协作的方式中。",
  "onboarding.script.askVoice": "在有帮助的时候，你希望我用语音回复吗？",
  "onboarding.script.confirmVoiceOn": "好的。当语音能帮助你更好地理解时，我会开口说。",
  "onboarding.script.confirmVoiceOff": "没问题，我们先以文字为主。",
  "onboarding.script.askWorkStyle": "我想跟上你的节奏。你更喜欢明确的计划，还是灵活的执行？",
  "onboarding.script.reflectStylePlanner": "很好。我会把工作安排得有条理，并让你随时看到进度。",
  "onboarding.script.reflectStyleFlexible": "好的。我会快速推进，并根据情况灵活调整。",
  "onboarding.script.styleImpPlanner1": "• 我会把工作拆解成清晰的逐步计划",
  "onboarding.script.styleImpPlanner2": "• 你会获得稳定的更新和明确的下一步行动",
  "onboarding.script.styleImpPlanner3": "• 我会记住重复出现的模式，让未来任务启动更快",
  "onboarding.script.styleImpFlexible1": "• 我会快速启动，并实时调整",
  "onboarding.script.styleImpFlexible2": "• 我们会快速迭代，而不是过度规划",
  "onboarding.script.styleImpFlexible3": "• 我会从我们的对话中延续上下文",
  "onboarding.script.askMemoryTrust":
    "继续之前还有一个信任设置：决定是否让我在多次对话中记住有用的上下文。",
  "onboarding.script.confirmMemoryTrustOn":
    "好的。我会保留有用的偏好和上下文，你可以随时编辑或删除记忆。",
  "onboarding.script.confirmMemoryTrustOff":
    "明白了。我会暂时完全关闭记忆功能，不存储任何数据。你可以之后在「设置 > 记忆」中开启。",
  "onboarding.script.transitionSetup": "现在来连接你想使用的 AI 服务。",
  "onboarding.script.importOffer":
    "我在这台设备上发现了 {names}。要一起导入你的指令、记忆和技能吗？",
  "onboarding.script.anotherAgent": "另一个智能体",
  "onboarding.script.llmIntro": "连接 AI 服务来运行你的任务。",
  "onboarding.script.llmSelected.anthropic": "Claude，很适合我们。",
  "onboarding.script.llmSelected.openai": "OpenAI，经典且可靠。",
  "onboarding.script.llmSelected.gemini": "Gemini，看看我们能一起做些什么。",
  "onboarding.script.llmSelected.ollama": "本地 Ollama 模型。我喜欢隐私保障。",
  "onboarding.script.llmSelected.openaiCompatible": "本地 LM Studio。我喜欢隐私保障。",
  "onboarding.script.llmSelected.openrouter": "OpenRouter，大量选择可以探索。",
  "onboarding.script.llmSelected.bedrock": "AWS Bedrock，企业级就绪。",
  "onboarding.script.llmSelected.groq": "Groq，快速高效。",
  "onboarding.script.llmSelected.xai": "Grok，让 xAI 来干活。",
  "onboarding.script.llmSelected.deepseek": "DeepSeek，实用且性价比高。",
  "onboarding.script.llmSelected.kimi": "Kimi，稳妥的选择。",
  "onboarding.script.llmSelected.nanoGpt": "NanoGPT，灵活的模型路由。",
  "onboarding.script.llmSelected.opencodeGo": "OpenCode Go，一个价格用大量开源模型。",
  "onboarding.script.llmSelected.zai": "Z.ai GLM，低价高性能的开源模型。",
  "onboarding.script.llmSelected.minimax": "MiniMax，快速且实惠。",
  "onboarding.script.llmSelected.fallback": "不错的选择。",
  "onboarding.script.llmNeedKey": "输入此模型路线所需的凭证。",
  "onboarding.script.chatgptSignin": "正在打开 ChatGPT 登录...",
  "onboarding.script.accountSignin": "请在浏览器中完成 {label} 的登录...",
  "onboarding.script.llmTesting": "正在连接...",
  "onboarding.script.llmSuccess": "连接成功。你的工作空间已可以使用此模型。",
  "onboarding.script.llmError": "连接没有成功，要不要试试其他密钥？",
  "onboarding.script.recapIntro": "简单回顾一下，我们马上开始。",
  "onboarding.script.recapIntroWithName": "简单回顾一下，{name}，我们马上开始。",
  "onboarding.script.finalTryPrompt": "{name} 已就绪。用语音或文字给我一个简短指令试试。",
  "onboarding.script.completion": "一切就绪。告诉我你想做什么，或者直接跟我聊天。",
  "onboarding.script.completionWithName": "一切就绪，{name}。告诉我你想做什么，或者直接跟我聊天。",
  "onboarding.script.saveError": "无法完整保存你的设置。请检查回顾内容并重新进入 ThWork。",

  // Inline strings outside the SCRIPT object
  "onboarding.startTask": "正在启动你的任务…",
  "onboarding.connectReady": "连接 AI 服务来运行你的任务。你的请求已准备继续。",
  "onboarding.chooseAiFirstTask": "选择 AI 服务来运行你的第一个任务。你的请求已准备继续。",
  "onboarding.ollamaError":
    "Ollama 未运行或没有模型。请启动 Ollama 并运行 `ollama pull qwen3`，然后重新选择。",
  "onboarding.connectionFailed": "连接失败",
  "onboarding.signInFailed": "{label} 登录失败",
  "onboarding.connectBeforeTask": "请先连接 AI 服务再运行任务，或者先随便逛逛 ThWork。",
};
