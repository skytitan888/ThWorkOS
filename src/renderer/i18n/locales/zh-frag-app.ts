/**
 * Chinese locale fragment: app-level toast copy (approval persistence,
 * migration notice) wired from App.tsx.
 *
 * Keys use the `toast.` namespace already established by zh-frag-chrome.ts;
 * `toast.approval.*` and `toast.migration.*` are disjoint from the existing
 * `toast.*` keys there.
 */

export const zhFragApp: Record<string, string> = {
  "toast.approval.allowOnce": "允许一次",
  "toast.approval.denyOnce": "拒绝一次",
  "toast.approval.handled": "审批已处理（{action}）。",
  "toast.approval.workspaceManifestFailed": "工作区规则已保存到本地数据库，但清单写入失败：{error}",
  "toast.approval.workspaceSavedBoth": "工作区规则已保存到本地数据库和工作区清单。",
  "toast.approval.workspaceSavedDb": "工作区规则已保存到本地数据库。",
  "toast.approval.profileSaved": "配置规则已保存，今后审批将按 {action} 处理。",
  "toast.approval.sessionSaved": "仅本次会话的规则已保存（{action}）。",
  "toast.migration.title": "欢迎使用 ThWork OS",
  "toast.migration.migrated": "你的数据已成功迁移。由于 macOS 安全限制，需要重新输入 API 密钥。",
  "toast.migration.openSettings": "打开设置",
};
