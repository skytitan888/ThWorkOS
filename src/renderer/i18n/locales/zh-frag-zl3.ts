/**
 * Chinese fragment: zl3 prefix — 侧栏(Sidebar) / 护栏(GuardrailSettings) /
 * 组织策略(AdminPoliciesPanel) / 团队面板(AgentTeamsPanel).
 * Keys with the `zl3.` prefix are component-scoped i18n keys introduced by the
 * zl3 pass. Wire up in `zh-fragments.ts`: import `zhFragZl3` and add it to the
 * `zhFragments` registry (later fragments win on duplicate keys).
 */
export const zhFragZl3: Record<string, string> = {
  // ── 侧栏：会话模式徽标 ──
  "zl3.sidebar.modeStandard": "标准",
  "zl3.sidebar.modeAutonomous": "自主",
  "zl3.sidebar.modeCollaborative": "协作",
  "zl3.sidebar.modeMultitask": "多任务",
  "zl3.sidebar.modeScheduled": "定时",
  "zl3.sidebar.modeThink": "思考",
  "zl3.sidebar.modeVideo": "视频",

  // ── 侧栏：分组 ──
  "zl3.sidebar.pinnedGroup": "置顶",
  "zl3.sidebar.todayGroup": "今天",
  "zl3.sidebar.yesterdayGroup": "昨天",
  "zl3.sidebar.earlierGroup": "更早",
  "zl3.sidebar.previous7Days": "前 7 天",
  "zl3.sidebar.untitledSession": "未命名会话",
  "zl3.sidebar.needsYou": "需要你",

  // ── 侧栏：会话状态筛选 ──
  "zl3.sidebar.filterRunning": "运行中",
  "zl3.sidebar.filterNeedsYou": "需要你",
  "zl3.sidebar.filterAll": "全部",
  "zl3.sidebar.filterMatching": '{label} 会话匹配 "{query}"',
  "zl3.sidebar.clearFilter": "清除筛选：{label}",

  // ── 侧栏：浏览器通知 / 提示 ──
  "zl3.sidebar.hostServiceUnavailable": "{label} 需要一个本会话中不可用的宿主服务。",
  "zl3.sidebar.organizeProjectsHint": "使用“整理项目”来新建项目或添加所有已使用的项目。",
  "zl3.sidebar.searchHistoryHint":
    "按标题、提示词或 ID 搜索已加载的会话。加载更早的会话以搜索更多历史。",

  // ── 侧栏：文件夹与归档操作 ──
  "zl3.sidebar.addFolderFailed": "无法添加该文件夹。",
  "zl3.sidebar.renameProject": "重命名项目",
  "zl3.sidebar.rename": "重命名",
  "zl3.sidebar.revealFolderFailed": "无法显示该文件夹。",
  "zl3.sidebar.archiveSkippedOne": "1 个运行中的会话仍留在列表中，请在其结束后再归档。",
  "zl3.sidebar.archiveSkippedMany": "{count} 个运行中的会话仍留在列表中，请在它们结束后再归档。",
  "zl3.sidebar.archiveAllFailed": "无法归档该项目的所有会话。",
  "zl3.sidebar.archiveSomeFailed": "部分项目会话无法归档。",
  "zl3.sidebar.loadBotsFailed": "无法加载 bot。",
  "zl3.sidebar.pinStateFailed": "无法更新置顶状态，请重试。",
  "zl3.sidebar.archiveSessionFailed": "无法归档会话，请重试。",
  "zl3.sidebar.undoArchiveFailed": "无法撤销，请在“已归档会话”中查找该会话。",

  // ── 侧栏：会话行操作 ──
  "zl3.sidebar.parallelAgent": "并行代理",
  "zl3.sidebar.sessionActionsFor": "{title} 的会话操作",
  "zl3.sidebar.sessionActions": "会话操作",
  "zl3.sidebar.openInNewTab": "在新标签页打开",
  "zl3.sidebar.unpin": "取消置顶",
  "zl3.sidebar.pin": "置顶",
  "zl3.sidebar.archiveRunningHint": "请先停止该会话或等它跑完再归档。",
  "zl3.sidebar.archive": "归档",
  "zl3.sidebar.pinned": "已置顶",
  "zl3.sidebar.speculativeFix": "推测性修复",
  "zl3.sidebar.speculativeFixHint": "推测性修复：一次后台运行，除非确认了一个小修复，否则保持静默",

  // ── 侧栏：多智能体会话 / 子代理折叠 ──
  "zl3.sidebar.multiAgentOne": "含 1 个子代理的多智能体会话",
  "zl3.sidebar.multiAgentMany": "含 {count} 个子代理的多智能体会话",
  "zl3.sidebar.subagentToggleLabel": "{action} 子代理。{label}",
  "zl3.sidebar.show": "显示",
  "zl3.sidebar.hide": "隐藏",
  "zl3.sidebar.subagentToggleTitle": "{label}。{verb}",
  "zl3.sidebar.expand": "展开",
  "zl3.sidebar.collapse": "折叠",

  // ── 侧栏：定时任务 ──
  "zl3.sidebar.automatedTask": "定时任务",

  // ── 侧栏：项目行操作 ──
  "zl3.sidebar.projectActions": "{name} 项目操作",
  "zl3.sidebar.edit": "编辑",
  "zl3.sidebar.planWork": "规划工作",
  "zl3.sidebar.sectionsNotYetAvailable": "文件夹暂不支持章节",
  "zl3.sidebar.section": "章节",
  "zl3.sidebar.hostFoldersDesktopHint": "请从桌面应用打开宿主文件夹",
  "zl3.sidebar.revealInFinder": "在 Finder 中显示",
  "zl3.sidebar.permanentWorktreeHint": "永久 worktree 从会话的 worktree 控件创建",
  "zl3.sidebar.createPermanentWorktree": "创建永久 worktree",
  "zl3.sidebar.archiveChats": "归档对话",
  "zl3.sidebar.removeProject": "移除项目",
  "zl3.sidebar.groupSessions": "{label} 会话",
  "zl3.sidebar.groupsStayOpen": "搜索或筛选会话时分组保持展开",
  "zl3.sidebar.groupToggle": "{verb} {label} 会话",

  // ── 侧栏：整理项目 ──
  "zl3.sidebar.organizeProjects": "整理项目",
  "zl3.sidebar.projectSidebarActions": "项目侧栏操作",
  "zl3.sidebar.newProject": "新建项目",
  "zl3.sidebar.addAllProjects": "添加所有已使用的项目",
  "zl3.sidebar.removeAllProjects": "从侧栏移除所有项目",
  "zl3.sidebar.noProjectsAdded": "尚未添加项目",
  "zl3.sidebar.organizeAddFolderHint": "整理项目以添加文件夹。",
  "zl3.sidebar.showLess": "收起",
  "zl3.sidebar.showMoreCount": "显示更多（{count}）",
  "zl3.sidebar.showMore": "显示更多",

  // ── 侧栏：项目分组行 ──
  "zl3.sidebar.currentProject": "当前项目",
  "zl3.sidebar.projectActionsFor": "{label} 的项目操作",
  "zl3.sidebar.moreOne": "还有 1 个会话",
  "zl3.sidebar.moreSessions": "还有 {count} 个会话",
  "zl3.sidebar.someNeedYou": "部分需要你处理",
  "zl3.sidebar.loadingMore": "正在加载更多...",
  "zl3.sidebar.loadMore": "加载更多会话",
  "zl3.sidebar.loadingMoreSessions": "正在加载更多会话...",
  "zl3.sidebar.loadMoreSessions": "加载更多会话",

  // ── 侧栏：浏览器通知 / 新建项目 ──
  "zl3.sidebar.dismissNotice": "关闭通知",
  "zl3.sidebar.createProject": "创建项目",
  "zl3.sidebar.createProjectFailed": "无法创建项目",
  "zl3.sidebar.createProjectDesc": "宿主将为此项目创建一个文件夹。",
  "zl3.sidebar.projectName": "项目名称",
  "zl3.sidebar.chooseExistingFolder": "选择现有文件夹…",
  "zl3.sidebar.cancel": "取消",
  "zl3.sidebar.creating": "创建中…",
  "zl3.sidebar.workspace": "工作区",
  "zl3.sidebar.pinnedPersonalApps": "置顶的个人应用",

  // ── 侧栏：Fleet（设备）区 ──
  "zl3.sidebar.fleetHome": "Fleet 主页",
  "zl3.sidebar.pairRemote": "配对远程设备",
  "zl3.sidebar.attentionQueue": "待办队列",
  "zl3.sidebar.setupInbox": "设置收件箱",
  "zl3.sidebar.isolationCheck": "隔离检查",
  "zl3.sidebar.observer": "观察员",
  "zl3.sidebar.attentionCount": "需关注（{count}）",
  "zl3.sidebar.attention": "需关注",
  "zl3.sidebar.executionLaneHint": "启动并监督已配对远程设备上进行的工作。",
  "zl3.sidebar.executionLane": "执行队列",
  "zl3.sidebar.remoteRunInView": "1 个远程运行在列",
  "zl3.sidebar.remoteRunsInView": "{count} 个远程运行在列",
  "zl3.sidebar.noRemoteRuns": "暂无远程运行",
  "zl3.sidebar.fleetShapeHint": "将工作、个人、归档或自动化机器分开，互不混用磁盘。",
  "zl3.sidebar.fleetShape": "Fleet 结构",
  "zl3.sidebar.remotePaired": "1 台远程设备已配对或在线",
  "zl3.sidebar.remotesPaired": "{count} 台远程设备已配对或在线",
  "zl3.sidebar.startFirstRemote": "从你的第一台远程设备开始",
  "zl3.sidebar.observerFeedHint": "审批、应用连接失败与离线远程设备都会出现在这里。",
  "zl3.sidebar.observerFeed": "观察员动态",
  "zl3.sidebar.issueWaiting": "1 个问题待处理",
  "zl3.sidebar.issuesWaiting": "{count} 个问题待处理",
  "zl3.sidebar.observerQuiet": "观察员一切正常",
  "zl3.sidebar.agents": "代理",

  // ── 侧栏：会话归档 / 搜索 ──
  "zl3.sidebar.sessionArchived": "会话已归档",
  "zl3.sidebar.undo": "撤销",
  "zl3.sidebar.searchSessions": "搜索会话",
  "zl3.sidebar.searchArchived": "搜索已归档",
  "zl3.sidebar.search": "搜索",
  "zl3.sidebar.searchHint": "按标题、提示词或 ID 搜索会话",
  "zl3.sidebar.sessionStatus": "会话状态",
  "zl3.sidebar.showingMatches": "显示匹配“{query}”的结果",
  "zl3.sidebar.clearSearch": "清除会话搜索",
  "zl3.sidebar.clear": "清除",
  "zl3.sidebar.showStoppedSessions": "显示已停止的会话",
  "zl3.sidebar.groupByActivityHint":
    "需要先处理的会话排在最前，然后跨项目按天分组，每条结果依次列出",
  "zl3.sidebar.groupByActivity": "按活动分组",
  "zl3.sidebar.archived": "已归档",

  // ── 侧栏：空态 ──
  "zl3.sidebar.noMatchingSessions": "没有匹配的会话",
  "zl3.sidebar.noRunningSessions": "没有运行中的会话",
  "zl3.sidebar.noSessionsNeedYou": "没有需要你处理的会话",
  "zl3.sidebar.loadOlderHint": "加载更早的会话以搜索更多历史。",
  "zl3.sidebar.tryDifferentHint": "试试其他标题、提示词或会话 ID。",
  "zl3.sidebar.chooseAllHint": "选择“全部”以查看你的其他会话。",
  "zl3.sidebar.loadingSessions": "正在加载会话",
  "zl3.sidebar.noSessionsYet": "（暂无会话）",
  "zl3.sidebar.conversationsHere": "你的对话将显示在这里",
  "zl3.sidebar.startNewSessionHint": "新建一个会话即可开始",
  "zl3.sidebar.startSessionAbove": "# 在上方新建一个会话",
  "zl3.sidebar.startNewSession": "新建一个会话开始工作",

  // ── 侧栏：定时会话 ──
  "zl3.sidebar.automatedSessions": "定时会话",
  "zl3.sidebar.automatedRunning": "{count} 个运行中",
  "zl3.sidebar.automatedNeedsYou": "{count} 个需要你处理",
  "zl3.sidebar.sessionCountOne": "1 个会话",
  "zl3.sidebar.sessionCountMany": "{count} 个会话",

  // ── 护栏：预算与迭代 ──
  "zl3.guardrail.maxTokensPerTurn": "每轮最大 token：",
  "zl3.guardrail.tokenBudgetHint":
    "没有提示词缓存的模型（大多数本地模型）在每次调用时都会把整个提示词计入，因此较长的编码轮次可能消耗超过一百万个 token。默认值：{default}",
  "zl3.guardrail.maxCostPerTask": "每任务最大成本：$",
  "zl3.guardrail.costHint": "成本按模型价格表估算。没有已知价格的模型不计入。默认：开启，$10.00",
  "zl3.guardrail.maxIterations": "每窗口最大迭代次数：",
  "zl3.guardrail.iterationHint": "每次工具调用和后续消息都算一次迭代。默认：{default}",
  "zl3.guardrail.maxAutoContinuations": "最大自动续跑次数：",
  "zl3.guardrail.minProgressScore": "最低进度分：",

  // ── 护栏：续跑压缩 ──
  "zl3.guardrail.continuationCompaction": "续跑压缩",
  "zl3.guardrail.compactionThreshold": "压缩阈值比率：",
  "zl3.guardrail.loopWarningThreshold": "循环告警阈值：",
  "zl3.guardrail.loopCriticalThreshold": "循环危急阈值：",
  "zl3.guardrail.noProgressBreaker": "无进展熔断：",
  "zl3.guardrail.sideChannelLabel": "执行期间的侧信道：",
  "zl3.guardrail.optPaused": "暂停",
  "zl3.guardrail.optLimited": "受限",
  "zl3.guardrail.optEnabled": "开启",
  "zl3.guardrail.sideChannelMaxCalls": "侧信道每窗口最大调用数：",

  // ── 护栏：终身轮次上限 ──
  "zl3.guardrail.lifetimeTurnCap": "终身轮次上限",
  "zl3.guardrail.defaultLifetimeTurnCap": "默认终身轮次上限：",
  "zl3.guardrail.defaultsHint":
    "默认值：自动续跑开启，最多 {maxWindows} 个窗口，最低进度分 {minScore}，终身上限 {lifetimeCap} 轮。",

  // ── 护栏：拦截 / 信任模式 ──
  "zl3.guardrail.builtinBlockedPatterns": "内置拦截模式",
  "zl3.guardrail.customBlockedPatterns": "自定义拦截模式",
  "zl3.guardrail.customBlockedDesc": "添加你自己的正则模式，以拦截特定命令。",
  "zl3.guardrail.add": "添加",
  "zl3.guardrail.removePattern": "移除模式",
  "zl3.guardrail.noCustomPatterns": "尚未添加自定义模式。",
  "zl3.guardrail.builtinTrustedPatterns": "内置信任模式",
  "zl3.guardrail.builtinTrustedDesc": "默认自动放行的常见安全命令。",
  "zl3.guardrail.morePatterns": "还有 {count} 个",
  "zl3.guardrail.customTrustedPatterns": "自定义信任模式",
  "zl3.guardrail.customTrustedDesc": "添加你自己的 glob 模式以自动放行命令，* 为通配符。",
  "zl3.guardrail.noCustomTrustedPatterns": "尚未添加自定义信任模式。",
  "zl3.guardrail.blockedPriorityHint": "出于安全考虑，拦截模式始终优先于信任模式。",

  // ── 护栏：文件大小 ──
  "zl3.guardrail.maxFileSize": "最大文件大小（MB）：",
  "zl3.guardrail.fileSizeHint": "默认：50MB。生成大型资源的项目可提高该值。",

  // ── 护栏：Web 搜索 ──
  "zl3.guardrail.mode": "模式：",
  "zl3.guardrail.optDisabled": "关闭",
  "zl3.guardrail.optCached": "缓存",
  "zl3.guardrail.optLive": "实时",
  "zl3.guardrail.maxUsesPerTask": "每任务最大使用次数：",
  "zl3.guardrail.maxUsesPerStep": "每步最大使用次数：",
  "zl3.guardrail.webSearchDefaultsHint":
    "默认值：每任务 {perTask} 次、每步 {perStep} 次。保持默认时，每任务上限会随任务预算档位伸缩（严格任务更低、长任务更高）。",
  "zl3.guardrail.allowedDomains": "允许域名（可选）",
  "zl3.guardrail.allowedDomainsDesc": "设置后，仅在过滤掉被拦截域名后，返回这些域名的搜索结果。",
  "zl3.guardrail.removeDomain": "移除域名",
  "zl3.guardrail.noAllowlist": "尚未配置白名单。除被拦截的域名外，所有域名均可检索。",
  "zl3.guardrail.blockedDomains": "拦截域名",
  "zl3.guardrail.blockedDomainsDesc": "来自被拦截域名的结果会最先被剔除。",
  "zl3.guardrail.noBlockedDomains": "尚未配置拦截域名。",
  "zl3.guardrail.domainPrecedence": "域名优先级：先应用拦截域名，再应用允许域名白名单。",
  "zl3.guardrail.noDomainsConfigured": "尚未配置任何域名。所有浏览器导航都将被拦截！",
  "zl3.guardrail.domainHint":
    "使用 *.example.com 可允许其所有子域名。未配置任何域名时，所有导航都会被拦截。",

  // ── 护栏：自适应风格 / 渠道人设 ──
  "zl3.guardrail.adaptiveStyle": "自适应风格",
  "zl3.guardrail.adaptiveStyleHint": "让助手从消息与反馈中逐步学习你的沟通偏好。",
  "zl3.guardrail.maxStyleDrift": "每周最大风格漂移：",
  "zl3.guardrail.resetStyle": "重置已学习风格",
  "zl3.guardrail.channelPersona": "渠道人设",
  "zl3.guardrail.channelPersonaHint":
    "保持同一核心人设，同时针对 Slack、Telegram、WhatsApp、桌面端等渠道调整回复方式。",

  // ── 组织策略：沙箱后端 ──
  "zl3.adminpolicies.sandboxMacos": "macOS 沙箱",
  "zl3.adminpolicies.sandboxDocker": "Docker",
  "zl3.adminpolicies.sandboxSpace": "SPACE（远程 Linux）",
  "zl3.adminpolicies.sandboxNone": "无（未沙箱化）",

  // ── 组织策略：策略开关显示 ──
  "zl3.adminpolicies.flagOn": "开启",
  "zl3.adminpolicies.flagOff": "关闭",
  "zl3.adminpolicies.flagNotReported": "未上报",
  "zl3.adminpolicies.requireSandbox": "要求 shell 命令使用操作系统沙箱",
  "zl3.adminpolicies.requireSandboxEffect":
    "开启：每条 shell 命令都在操作系统沙箱内运行，Full access（完全访问）配置回退到 shell 工作的 Default（默认）配置，且在没有沙箱的电脑上拒绝执行命令。关闭：Full access（完全访问）配置可在沙箱外运行 shell 命令。",
  "zl3.adminpolicies.allowUnsandboxed": "允许无沙箱 shell 回退",
  "zl3.adminpolicies.allowUnsandboxedEffect":
    "开启：在没有任何可用沙箱时，单条命令经你批准后可以在无沙箱状态下运行（仅当沙箱未设为必须时），或在设置 COWORK_ALLOW_UNSANDBOXED_SHELL=1 时于 Full access（完全访问）下免提示运行。关闭：此类命令将被拒绝。",
  "zl3.adminpolicies.allowedBackends": "允许的沙箱后端",
  "zl3.adminpolicies.none": "无",
  "zl3.adminpolicies.allowedBackendsEffect":
    "shell 命令允许运行的沙箱。若某命令可用的沙箱不在列表中，则除非满足无沙箱回退条件，否则拒绝该命令。",
  "zl3.adminpolicies.allowShellNetwork": "允许 shell 命令访问网络",
  "zl3.adminpolicies.allowShellNetworkEffect":
    "开启：当工作区允许网络访问、访问配置没有域名规则、且管理员网络策略为不限制（默认放行，无允许/拦截域名）时，shell 命令可以使用网络。关闭：shell 命令无任何出网访问。",
  "zl3.adminpolicies.readOnlyHint":
    "只读。你的管理员在 CoWork 数据目录的 policies.json 中设置这些策略；放宽其中任何一项都会弹出系统对话框请求确认。",
  "zl3.adminpolicies.loadFailed": "加载策略失败",
  "zl3.adminpolicies.saved": "策略保存成功",
  "zl3.adminpolicies.saveFailed": "保存策略失败",

  // ── 组织策略：组织设置 ──
  "zl3.adminpolicies.orgName": "组织名称",
  "zl3.adminpolicies.orgNamePlaceholder": "我的组织",
  "zl3.adminpolicies.orgPluginDir": "组织插件目录",
  "zl3.adminpolicies.orgPluginDirHint":
    '存放组织托管插件包的目录。此处的插件包以 "organization"（组织）作用域加载。',
  "zl3.adminpolicies.blockedPacks": "拦截的插件包",
  "zl3.adminpolicies.blockedPacksHint": "逗号分隔的插件包 ID，禁止使用。",
  "zl3.adminpolicies.requiredPacks": "必需的插件包",
  "zl3.adminpolicies.requiredPacksHint": "逗号分隔的插件包 ID，自动启用且不可禁用。",
  "zl3.adminpolicies.allowedPacks": "允许的插件包（白名单）",
  "zl3.adminpolicies.allowAllPlaceholder": "留空表示允许全部",
  "zl3.adminpolicies.allowedPacksHint": "设置后仅允许这些插件包。留空则允许全部。",
  "zl3.adminpolicies.blockedConnectors": "拦截的连接件",
  "zl3.adminpolicies.blockedConnectorsHint":
    "逗号分隔的连接件 ID，被禁止使用。匹配连接件类型（如 jira）、注册表 ID、MCP 服务 ID 或精确的服务名称。被拦截的连接件无法连接或运行工具。",

  // ── 组织策略：资源限制 ──
  "zl3.adminpolicies.maxHeartbeat": "最大心跳频率（秒）",
  "zl3.adminpolicies.heartbeatHint": "两次心跳之间至少间隔 60 秒。",
  "zl3.adminpolicies.maxConcurrentAgents": "最大并发代理数",
  "zl3.adminpolicies.maxAgentsHint": "每个工作区的代理数量上限。",

  // ── 组织策略：Numbat 巡检 ──
  "zl3.adminpolicies.enableNumbat": "对 CoWork 代理行为启用 Numbat 巡检",
  "zl3.adminpolicies.mode": "模式",
  "zl3.adminpolicies.monitor": "监控",
  "zl3.adminpolicies.enforce": "强制",
  "zl3.adminpolicies.enforceHint": "强制执行只能拒绝操作，无法绕过 CoWork 的权限。",
  "zl3.adminpolicies.ruleProfile": "规则配置",
  "zl3.adminpolicies.profileRecommended": "CoWork 推荐",
  "zl3.adminpolicies.profileBuiltin": "Numbat 内置",
  "zl3.adminpolicies.profileCustom": "自定义目录",
  "zl3.adminpolicies.customRuleDirs": "自定义规则目录",
  "zl3.adminpolicies.customRuleDirsHint":
    "逗号分隔的绝对路径目录。不安全的属主或权限会在运行时被拒绝。",
  "zl3.adminpolicies.failurePolicy": "运行时失败策略",
  "zl3.adminpolicies.failOpen": "失败放行并附诊断信息",
  "zl3.adminpolicies.denyHighRisk": "拒绝高风险操作",
  "zl3.adminpolicies.hookTimeout": "Hook 超时（毫秒）",
  "zl3.adminpolicies.retention": "保留期（天）",
  "zl3.adminpolicies.scanInterval": "定时扫描间隔（小时）",
  "zl3.adminpolicies.scheduledScans": "启用定时扫描",

  // ── 组织策略：插件安装 ──
  "zl3.adminpolicies.allowCustomPacks": "允许用户安装自定义插件包",
  "zl3.adminpolicies.allowGit": "允许从 Git 仓库安装",
  "zl3.adminpolicies.allowUrl": "允许从 URL 安装",
  "zl3.adminpolicies.lastUpdated": "最近更新：{date}",

  // ── 团队面板：事件摘要 ──
  "zl3.teams.teamCreated": "团队已创建：{name}",
  "zl3.teams.teamUpdated": "团队已更新：{name}",
  "zl3.teams.teamDeleted": "团队已删除：{id}",
  "zl3.teams.memberAdded": "成员已添加：{roleId}",
  "zl3.teams.memberUpdated": "成员已更新：{roleId}",
  "zl3.teams.memberRemoved": "成员已移除：{roleId}",
  "zl3.teams.membersReordered": "成员顺序已调整",
  "zl3.teams.runCreated": "运行已创建：{id}",
  "zl3.teams.runUpdated": "运行 {id} -> {status}",
  "zl3.teams.itemCreated": "条目已创建：{title}",
  "zl3.teams.itemUpdated": "条目已更新：{title} -> {status}",
  "zl3.teams.itemDeleted": "条目已删除",
  "zl3.teams.itemMoved": "条目已移动：{title}",
  "zl3.teams.itemSpawned": "已为以下任务派生：{title}",

  // ── 团队面板：确认提示 ──
  "zl3.teams.deleteTeamConfirm": '删除团队 "{name}"？这将同时删除其运行与条目。',
  "zl3.teams.removeMemberConfirm": "将该团队中的 {member} 移除？",
  "zl3.teams.member": "成员",
  "zl3.teams.deleteItemConfirm": '删除条目 "{title}"？',

  // ── 团队面板：运行 / 条目状态 ──
  "zl3.teams.statusPending": "等待中",
  "zl3.teams.statusRunning": "运行中",
  "zl3.teams.statusPaused": "已暂停",
  "zl3.teams.statusCompleted": "已完成",
  "zl3.teams.statusFailed": "已失败",
  "zl3.teams.statusCancelled": "已取消",
  "zl3.teams.itemTodo": "待办",
  "zl3.teams.itemInProgress": "进行中",
  "zl3.teams.itemBlocked": "已阻塞",
  "zl3.teams.itemDone": "已完成",
  "zl3.teams.itemFailed": "已失败",
  "zl3.teams.itemUnknown": "未知",

  // ── 团队面板：团队列表 / 新建 ──
  "zl3.teams.title": "团队",
  "zl3.teams.showInactive": "显示不活跃",
  "zl3.teams.loadingTeams": "正在加载团队…",
  "zl3.teams.noTeams": "还没有团队，请在下方创建。",
  "zl3.teams.inactive": "不活跃",
  "zl3.teams.persistentPill": "持久",
  "zl3.teams.name": "名称",
  "zl3.teams.namePlaceholder": "例如 Web 小队",
  "zl3.teams.description": "描述",
  "zl3.teams.select": "请选择…",
  "zl3.teams.modelSame": "相同（继承）",
  "zl3.teams.modelCheaper": "更便宜（Haiku）",
  "zl3.teams.modelSonnet": "Sonnet",
  "zl3.teams.modelOpus": "Opus",
  "zl3.teams.personaConcise": "简洁",
  "zl3.teams.personaProfessional": "专业",
  "zl3.teams.personaTechnical": "技术",
  "zl3.teams.personaFriendly": "友好",
  "zl3.teams.personaCreative": "创意",
  "zl3.teams.personaCasual": "随和",
  "zl3.teams.createTeam": "创建团队",

  // ── 团队面板：团队配置 ──
  "zl3.teams.builder": "团队配置器",
  "zl3.teams.selectTeamHint": "请选择一个团队进行配置。",
  "zl3.teams.team": "团队",
  "zl3.teams.save": "保存",
  "zl3.teams.delete": "删除",
  "zl3.teams.maxParallelShort": "最大并行数",
  "zl3.teams.defaultModel": "默认模型",
  "zl3.teams.defaultPersonality": "默认性格",
  "zl3.teams.active": "活跃",
  "zl3.teams.persistentHint": "持久团队跨会话保持可用，并可自动分发匹配的工作区任务",
  "zl3.teams.persistent": "持久",

  // ── 团队面板：成员 ──
  "zl3.teams.members": "成员",
  "zl3.teams.addMember": "添加成员",
  "zl3.teams.required": "必需",
  "zl3.teams.guidance": "指引（可选）",
  "zl3.teams.guidancePlaceholder": "针对该角色的团队专属指引",
  "zl3.teams.noMembers": "还没有成员。",
  "zl3.teams.requiredPill": "必需",
  "zl3.teams.optional": "可选",
  "zl3.teams.toggleRequired": "切换必需/可选",
  "zl3.teams.guidancePrompt": "角色指引（团队专属）",
  "zl3.teams.guidanceBtn": "指引",
  "zl3.teams.remove": "移除",

  // ── 团队面板：运行 ──
  "zl3.teams.runs": "运行",
  "zl3.teams.rootTask": "根任务",
  "zl3.teams.startNow": "立即开始",
  "zl3.teams.collaborative": "协作",
  "zl3.teams.createRun": "创建运行",
  "zl3.teams.noRuns": "还没有运行。",
  "zl3.teams.collabPill": "协作",
  "zl3.teams.runMonitor": "运行监控",
  "zl3.teams.start": "开始",
  "zl3.teams.resume": "恢复",
  "zl3.teams.pause": "暂停",
  "zl3.teams.cancel": "取消",
  "zl3.teams.selectRunHint": "选择一个运行以查看其条目。",

  // ── 团队面板：清单项 ──
  "zl3.teams.newItem": "新建条目",
  "zl3.teams.itemPlaceholder": "例如 实现 API 端点",
  "zl3.teams.owner": "负责人",
  "zl3.teams.unassigned": "未分配",
  "zl3.teams.descriptionOptional": "描述（可选）",
  "zl3.teams.optionalLower": "可选",
  "zl3.teams.addItem": "添加条目",
  "zl3.teams.noItems": "还没有清单项。",
  "zl3.teams.ownerLabel": "负责人：",
  "zl3.teams.openLinkedTask": "打开关联任务",
  "zl3.teams.taskLabel": "任务：{title}",
  "zl3.teams.assignOwner": "指派负责人",
  "zl3.teams.setStatus": "设置状态",
  "zl3.teams.moveUp": "上移",
  "zl3.teams.moveDown": "下移",
  "zl3.teams.unlinkTask": "解除任务关联",
  "zl3.teams.unlink": "解除关联",

  // ── 团队面板：运行事件 ──
  "zl3.teams.runEvents": "运行事件",
  "zl3.teams.clear": "清除",
  "zl3.teams.noEvents": "还没有事件。",
};
