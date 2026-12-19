/**
 * Chinese fragment: Build view (构建) — BuildPanel, BuildMergeReview,
 * BuildAccessPicker and the build-task policy message.
 * Wire up in `zh-fragments.ts`: import `zhFragBuild` and add it to
 * the `zhFragments` registry (later fragments win on duplicate keys).
 */
export const zhFragBuild: Record<string, string> = {
  // ── BuildPanel: 头部与输入区 ──
  "build.kicker": "构建",
  "build.title": "我们要构建什么？",
  "build.subtitle": "描述一个仪表板、工具或小型应用，ThWork 负责写代码并展示实时预览。",
  "build.attach.files": "添加文件",
  "build.attach.unavailable": "此主机上无法上传文件",
  "build.composer.placeholder": "把我的供应商报告变成一个团队可用的实时应用…",
  "build.composer.ariaLabel": "描述要构建的内容",
  "build.composer.start": "开始构建",

  // ── BuildPanel: 构建位置 ──
  "build.location.label": "构建位置",
  "build.location.titleLocal": "直接在所选文件夹中构建",
  "build.location.titleWorktree": "在独立的 Git 检出中构建",
  "build.location.titleCompare": "在多个检出中构建同一请求并进行对比",
  "build.location.optionLocal": "本地",
  "build.location.optionWorktree": "工作树",
  "build.location.optionCompare": "对比",

  // ── BuildPanel: 任务电脑 ──
  "build.computer.label": "任务电脑",
  "build.computer.titleHost": "电脑：在本机上构建",
  "build.computer.titleFresh": "电脑：在一台全新电脑上构建，任务结束后该电脑会被删除",
  "build.computer.titleCompare": "对比构建在本机运行",
  "build.computer.optionHost": "这台电脑",
  "build.computer.optionLinux": "全新 Linux 电脑",
  "build.computer.optionCua": "全新 Cua 空间",

  // ── BuildPanel: 变体与分支 ──
  "build.variants.label": "变体数量",
  "build.variants.option2": "2 个变体",
  "build.variants.option3": "3 个变体",
  "build.branch.label": "起始分支",
  "build.branch.current": "当前检出（{branch}）",

  // ── BuildPanel: 文件传输 ──
  "build.files.summary": "传给这台电脑的文件",
  "build.files.count": "{inCount} 个传入 · {outCount} 个传回",
  "build.files.none": "未选择",
  "build.files.inputLabel": "输入文件",
  "build.files.inputHint": "来自此文件夹，每行一个路径",
  "build.files.resultLabel": "结果文件",
  "build.files.resultHint": "来自它的工作文件夹，每行一个路径",
  "build.files.note":
    "只有列出的文件会被复制进去。结果在电脑删除前保存。需要 Docker、Podman 或 Cua Spaces。",
  "build.compareCheck.placeholder": "每个变体完成前先运行检查，例如 npm test（可选）",
  "build.compareCheck.ariaLabel": "每个变体的检查命令",

  // ── BuildPanel: 帮助与提示 ──
  "build.help.compare": "从同一个提交在多个独立检出中构建同一请求。在下方对比并合并其中一个。",
  "build.help.worktree": "从独立检出中的已提交代码开始。本地的未提交更改仍保留在你的文件夹中。",
  "build.help.local": "本地构建会直接编辑此文件夹。选择工作树以隔离更改。",
  "build.hints.build": "开始构建",
  "build.hints.newLine": "换行",

  // ── BuildPanel: 最近构建 ──
  "build.recent.sectionLabel": "最近的构建",
  "build.recent.heading": "最近构建",
  "build.recent.stateBuilding": "构建中",
  "build.recent.stateReady": "已就绪",
  "build.recent.stateFailed": "失败",
  "build.recent.stateStopped": "已停止",
  "build.time.now": "刚刚",
  "build.time.minutes": "分钟",
  "build.time.hours": "小时",
  "build.time.days": "天",

  // ── BuildPanel: 快捷开始 ──
  "build.starter.dashboard.title": "电子表格仪表板",
  "build.starter.dashboard.prompt": "把我分享的电子表格变成一个带筛选和 KPI 的交互式仪表板。",
  "build.starter.tool.title": "小型内部工具",
  "build.starter.tool.prompt": "为我的团队构建一个小型内部工具。我会描述它该做什么。",
  "build.starter.tracker.title": "实时状态跟踪器",
  "build.starter.tracker.prompt": "构建一个实时状态跟踪器，显示哪些项目按计划、有风险和受阻。",
  "build.submit.attachments": "根据附加的文件构建点什么。",

  // ── BuildPanel: 工作树与用例 ──
  "build.worktree.needGit": "需要选择一个 Git 项目文件夹才能使用工作树。",
  "build.worktree.unavailable": "此主机上无法选择工作树，请使用桌面版应用。",
  "build.worktree.otherWorkspace": "主机返回了另一个工作区。",
  "build.worktree.checkFailed": "无法检查 Git 仓库。",
  "build.worktree.checking": "正在检查 Git 仓库…",
  "build.useCases.link": "看看大家用 ThWork OS 构建了什么",

  // ── BuildMergeReview ──
  "build.merge.loadError": "无法加载合并审查。",
  "build.merge.merged": "已合并「{title}」。",
  "build.merge.conflicts": "「{title}」在 {files} 中产生冲突。",
  "build.merge.mergeFailed": "无法合并「{title}」。",
  "build.merge.confirmDiscard": "确定移除其他 {count} 个变体工作树吗？其中未合并的更改将会丢失。",
  "build.merge.kept": "已保留变体 {variant}，并移除了其他变体。",
  "build.merge.sectionLabel": "合并审查",
  "build.merge.heading": "合并审查",
  "build.merge.refresh": "刷新",
  "build.merge.compareGroup": "对比 · {count} 个变体 · {intent}",
  "build.merge.variant": "变体 {n}",
  "build.merge.meta": "{branch} · {status} · +{additions} −{deletions}，{files} 个文件",
  "build.merge.checkPassed": "检查通过",
  "build.merge.checkFailed": "检查失败",
  "build.merge.noCheck": "未检查",
  "build.merge.hintMerge": "合并到基础分支",
  "build.merge.hintRunning": "仍在运行",
  "build.merge.working": "处理中…",
  "build.merge.action": "合并",
  "build.merge.keepOnly": "仅保留这个",
  "build.merge.conflictNote": "会产生冲突：「{a}」和「{b}」在 {files} 中",
  "build.merge.overlapNote": "多个构建都更改了：{path}（{names}）",
  "build.merge.gitNote": "冲突检查需要 Git 2.38 或更高版本；目前仅显示重叠文件。",

  // ── BuildAccessPicker ──
  "build.access.ariaMode": "权限访问模式：{label}",
  "build.access.ariaProfiles": "权限访问配置文件",
  "build.access.customLabel": "自定义配置文件",
  "build.access.settingsEntry": "权限设置",

  // ── build-task: 策略提示 ──
  "build.policy.freshComputer":
    "全新电脑需要一个开启网络且不含域名规则的访问配置文件。开始前请在访问菜单中选择一个。",
};
