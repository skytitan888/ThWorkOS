import { useCallback, useEffect, useMemo, useState } from "react";
import type { AgentRoleData } from "../../electron/preload";
import type { ChannelSpecialization, Workspace } from "../../shared/types";
import { useI18n } from "../i18n";

const DEFAULT_TOOL_RESTRICTIONS = [
  "group:memory",
  "group:system",
  "group:network",
  "group:destructive",
];

interface ChannelSpecializationSettingsProps {
  channelId: string;
}

type ChatOption = { chatId: string; lastTimestamp: number };
type AgentRole = AgentRoleData;

function formatChatLabel(chat: ChatOption): string {
  const date = chat.lastTimestamp ? new Date(chat.lastTimestamp).toLocaleString() : "";
  return date ? `${chat.chatId} - ${date}` : chat.chatId;
}

function scopeKey(chatId?: string, threadId?: string): string {
  return `${chatId || ""}::${threadId || ""}`;
}

export function ChannelSpecializationSettings({ channelId }: ChannelSpecializationSettingsProps) {
  const [specializations, setSpecializations] = useState<ChannelSpecialization[]>([]);
  const [chats, setChats] = useState<ChatOption[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const { t } = useI18n();
  const [agentRoles, setAgentRoles] = useState<AgentRole[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [chatId, setChatId] = useState("");
  const [threadId, setThreadId] = useState("");
  const [name, setName] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [agentRoleId, setAgentRoleId] = useState("");
  const [systemGuidance, setSystemGuidance] = useState("");
  const [toolRestrictions, setToolRestrictions] = useState<string[]>([]);
  const [allowSharedContextMemory, setAllowSharedContextMemory] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The editor stays collapsed until the user creates or picks a specialization.
  const [formOpen, setFormOpen] = useState(false);

  const selected = useMemo(
    () => specializations.find((item) => item.id === selectedId) || null,
    [selectedId, specializations],
  );

  const load = useCallback(async () => {
    const [nextSpecializations, nextChats, nextWorkspaces, nextRoles] = await Promise.all([
      window.electronAPI.listChannelSpecializations(channelId),
      window.electronAPI.getGatewayChats(channelId),
      window.electronAPI.listWorkspaces(),
      window.electronAPI.getAgentRoles(true),
    ]);
    setSpecializations(nextSpecializations);
    setChats(nextChats);
    setWorkspaces(nextWorkspaces);
    setAgentRoles(nextRoles.filter((role: AgentRole) => role.isActive !== false));
  }, [channelId]);

  useEffect(() => {
    void load().catch((err) => {
      console.error("Failed to load channel specializations:", err);
      setError(
        err instanceof Error
          ? err.message
          : t("zl5.channelspec.loadError", "Failed to load specializations"),
      );
    });
  }, [load, t]);
  useEffect(() => {
    if (!selected) return;
    setChatId(selected.chatId || "");
    setThreadId(selected.threadId || "");
    setName(selected.name || "");
    setWorkspaceId(selected.workspaceId || "");
    setAgentRoleId(selected.agentRoleId || "");
    setSystemGuidance(selected.systemGuidance || "");
    setToolRestrictions(selected.toolRestrictions || []);
    setAllowSharedContextMemory(selected.allowSharedContextMemory);
    setEnabled(selected.enabled);
  }, [selected]);

  const resetForm = () => {
    setSelectedId("");
    setChatId("");
    setThreadId("");
    setName("");
    setWorkspaceId("");
    setAgentRoleId("");
    setSystemGuidance("");
    setToolRestrictions([]);
    setAllowSharedContextMemory(false);
    setEnabled(true);
    setError(null);
    setFormOpen(false);
  };

  const toggleRestriction = (restriction: string) => {
    setToolRestrictions((current) =>
      current.includes(restriction)
        ? current.filter((item) => item !== restriction)
        : [...current, restriction],
    );
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);
      const payload = {
        chatId: chatId.trim() || undefined,
        threadId: threadId.trim() || undefined,
        name: name.trim() || undefined,
        workspaceId: workspaceId || undefined,
        agentRoleId: agentRoleId || undefined,
        systemGuidance: systemGuidance.trim() || undefined,
        toolRestrictions,
        allowSharedContextMemory,
        enabled,
      };
      if (selectedId) {
        await window.electronAPI.updateChannelSpecialization({
          id: selectedId,
          ...payload,
          chatId: payload.chatId ?? null,
          threadId: payload.threadId ?? null,
          name: payload.name ?? null,
          workspaceId: payload.workspaceId ?? null,
          agentRoleId: payload.agentRoleId ?? null,
          systemGuidance: payload.systemGuidance ?? null,
        });
      } else {
        await window.electronAPI.createChannelSpecialization({
          channelId,
          ...payload,
        });
      }
      await load();
      resetForm();
    } catch (err) {
      console.error("Failed to save channel specialization:", err);
      setError(err instanceof Error ? err.message : "Failed to save specialization");
      setError(
        err instanceof Error
          ? err.message
          : t("zl5.channelspec.saveError", "Failed to save specialization"),
      );
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    try {
      setSaving(true);
      setError(null);
      await window.electronAPI.deleteChannelSpecialization(selectedId);
      await load();
      resetForm();
    } catch (err) {
      console.error("Failed to delete channel specialization:", err);
      setError(err instanceof Error ? err.message : "Failed to delete specialization");
      setError(
        err instanceof Error
          ? err.message
          : t("zl5.channelspec.deleteError", "Failed to delete specialization"),
      );
      setSaving(false);
    }
  };

  const targetScope = scopeKey(chatId.trim(), threadId.trim());
  const duplicateScope = specializations.some(
    (item) => item.id !== selectedId && scopeKey(item.chatId, item.threadId) === targetScope,
  );

  return (
    <div className="settings-section">
      <h4>{t("zl5.channelspec.title", "Channel Specialization")}</h4>
      {t(
        "zl5.channelspec.description",
        "Route a channel, group, or topic to a workspace and agent role with optional guidance.",
      )}

      {specializations.length > 0 && (
        <div className="settings-field">
          <label>{t("zl5.channelspec.existingLabel", "Existing specialization")}</label>
          <select
            value={selectedId}
            onChange={(event) => {
              setSelectedId(event.target.value);
              setFormOpen(Boolean(event.target.value));
            }}
          >
            <option value="">
              {t("zl5.channelspec.chooseEdit", "Choose a specialization to edit")}
            </option>
            {specializations.map((item) => (
              <option value="">
                {item.name ||
                  item.threadId ||
                  item.chatId ||
                  t("zl5.channelspec.channelDefault", "Channel default")}
                {!item.enabled ? ` ${t("zl5.channelspec.disabled", "(disabled)")}` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {formOpen ? (
        <>
          <div className="settings-field">
            <label>{t("zl5.channelspec.chatGroup", "Chat or group")}</label>
            <select value={chatId} onChange={(event) => setChatId(event.target.value)}>
              <option value="">{t("zl5.channelspec.wholeChannel", "Whole channel default")}</option>
              {chats.map((chat) => (
                <option value="">{formatChatLabel(chat)}</option>
              ))}
            </select>
            <input
              className="settings-input"
              value={chatId}
              onChange={(event) => setChatId(event.target.value)}
              placeholder={t("zl5.channelspec.pasteChatId", "Or paste chat/group ID")}
            />
          </div>

          <div className="settings-field">
            <label>{t("zl5.channelspec.topicThreadId", "Topic/thread ID")}</label>
            <input
              value={threadId}
              onChange={(event) => setThreadId(event.target.value)}
              placeholder={t("zl5.channelspec.optionalTopic", "Optional topic/thread ID")}
            />
          </div>

          <div className="settings-field">
            <label>{t("zl5.channelspec.displayName", "Display name")}</label>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t(
                "zl5.channelspec.displayNamePlaceholder",
                "Support group, research topic, etc.",
              )}
            />
          </div>

          <div className="settings-field">
            <label>{t("zl5.channelspec.workspace", "Workspace")}</label>
            <select value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)}>
              <option value="">{t("zl5.channelspec.channelDefault", "Channel default")}</option>
              {workspaces.map((workspace) => (
                <option value="">{workspace.name}</option>
              ))}
            </select>
          </div>

          <div className="settings-field">
            <label>{t("zl5.channelspec.agentRole", "Agent role")}</label>
            <select value={agentRoleId} onChange={(event) => setAgentRoleId(event.target.value)}>
              <option value="">{t("zl5.channelspec.channelDefault", "Channel default")}</option>
              {agentRoles.map((role) => (
                <option value="">{role.displayName || role.name}</option>
              ))}
            </select>
          </div>

          <div className="settings-field">
            <label>{t("zl5.channelspec.guidance", "Guidance")}</label>
            <textarea
              value={systemGuidance}
              onChange={(event) => setSystemGuidance(event.target.value)}
              placeholder={t(
                "zl5.channelspec.guidancePlaceholder",
                "Instructions added to new tasks from this scope",
              )}
              rows={4}
            />
          </div>

          <div className="settings-field">
            <label>{t("zl5.channelspec.toolRestrictions", "Tool restrictions")}</label>
            <div className="checkbox-group">
              {DEFAULT_TOOL_RESTRICTIONS.map((restriction) => (
                <label key={restriction} className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={toolRestrictions.includes(restriction)}
                    onChange={() => toggleRestriction(restriction)}
                  />
                  {restriction}
                </label>
              ))}
            </div>
          </div>

          <label className="settings-checkbox">
            <input
              type="checkbox"
              checked={allowSharedContextMemory}
              onChange={(event) => setAllowSharedContextMemory(event.target.checked)}
            />
            {t(
              "zl5.channelspec.allowSharedMemory",
              "Allow shared memory context for this group/topic",
            )}
          </label>

          <label className="settings-checkbox">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
            />
            {t("zl5.channelspec.enabled", "Enabled")}
          </label>

          {duplicateScope && (
            <p className="settings-hint warning">
              {t(
                "zl5.channelspec.duplicateScopeWarning",
                "Saving will replace the existing specialization for this scope.",
              )}
            </p>
          )}
          {error && <p className="settings-hint warning">{error}</p>}

          <div className="settings-actions">
            <button className="button-primary" onClick={handleSave} disabled={saving}>
              {saving
                ? t("zl5.channelspec.saving", "Saving...")
                : selectedId
                  ? t("zl5.channelspec.updateSpec", "Update Specialization")
                  : t("zl5.channelspec.saveSpec", "Save Specialization")}
            </button>
            <button className="button-danger" onClick={handleDelete} disabled={saving}>
              {t("zl5.channelspec.delete", "Delete")}
            </button>
            <button className="button-secondary" onClick={resetForm} disabled={saving}>
              {t("zl5.channelspec.cancel", "Cancel")}
            </button>
          </div>
        </>
      ) : (
        <button
          className="button-secondary button-small settings-collapsed-trigger"
          onClick={() => {
            resetForm();
            setFormOpen(true);
          }}
          aria-expanded={false}
        >
          {t("zl5.channelspec.newSpec", "New specialization")}
        </button>
      )}
    </div>
  );
}

export default ChannelSpecializationSettings;
