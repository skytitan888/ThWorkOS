import { useCallback, useEffect, useState } from "react";
import { Check, CircleAlert } from "lucide-react";
import type { DictationSetupStatus } from "../../shared/types";
import { hasHostMethod } from "../host/browser-capabilities";
import { MicrophonePicker } from "./MicrophonePicker/MicrophonePicker";
import { tr, useI18n } from "../i18n";

interface ChecklistRow {
  id: string;
  ok: boolean;
  label: string;
  detail?: string;
  action?: { label: string; run: () => void | Promise<void> };
}

/** Dictation into other apps, or voice tasks (which share the microphone and provider). */
export type VoiceSetupKind = "dictation" | "voice_task";

/** The rows of the dictation or voice task checklist, from what the main process reports. */
export function buildDictationChecklist(
  status: DictationSetupStatus,
  actions: {
    allowMicrophone: () => void | Promise<void>;
    openSettings: (target: "microphone" | "accessibility") => void | Promise<void>;
  },
  kind: VoiceSetupKind = "dictation",
): ChecklistRow[] {
  const rows: ChecklistRow[] = [
    {
      id: "transcription",
      ok: status.transcriptionReady,
      label: tr("zl8.dictationchecklist.provider", "Speech-to-text provider"),
      detail: status.transcriptionReady
        ? undefined
        : tr("zl8.dictationchecklist.providerMissing", "Set one up in Settings > Voice."),
    },
  ];
  const microphoneOk = status.microphone === "granted";
  rows.push({
    id: "microphone",
    ok: microphoneOk,
    label: tr("zl8.dictationchecklist.microphone", "Microphone"),
    detail: microphoneOk
      ? undefined
      : status.microphone === "not-determined"
        ? tr("zl8.dictationchecklist.notAsked", "macOS hasn't asked yet.")
        : tr("zl8.dictationchecklist.turnOff", "Turned off for CoWork in System Settings."),
    action: microphoneOk
      ? undefined
      : status.microphone === "not-determined"
        ? { label: tr("zl8.dictationchecklist.allow", "Allow"), run: actions.allowMicrophone }
        : {
            label: tr("zl8.dictationchecklist.openSettings", "Open System Settings"),
            run: () => actions.openSettings("microphone"),
          },
  });
  if (kind === "voice_task") {
    // Voice tasks never paste, so Accessibility isn't needed.
    if (status.voiceTask?.enabled) {
      rows.push({
        id: "shortcut",
        ok: status.voiceTask.shortcutRegistered,
        label: tr("zl8.dictationchecklist.shortcutReturn", "⌃⇧Return shortcut"),
        detail: status.voiceTask.shortcutRegistered
          ? undefined
          : tr(
              "zl8.dictationchecklist.shortcutTaken",
              "Another app is using it. Change that app's shortcut, then turn this off and on.",
            ),
      });
    }
    return rows;
  }
  rows.push({
    id: "accessibility",
    ok: status.accessibility,
    label: tr("zl8.dictationchecklist.accessibility", "Accessibility, to paste for you"),
    detail: status.accessibility
      ? undefined
      : tr(
          "zl8.dictationchecklist.accessibilityMissing",
          "Without it, the text is copied for you to paste.",
        ),
    action: status.accessibility
      ? undefined
      : {
          label: tr("zl8.dictationchecklist.openSettingsAccessibility", "Open System Settings"),
          run: () => actions.openSettings("accessibility"),
        },
  });
  if (status.enabled) {
    rows.push({
      id: "shortcut",
      ok: status.shortcutRegistered,
      label: tr("zl8.dictationchecklist.shortcutSpace", "⌃⇧Space shortcut"),
      detail: status.shortcutRegistered
        ? undefined
        : tr(
            "zl8.dictationchecklist.shortcutTaken2",
            "Another app is using it. Change that app's shortcut, then turn this off and on.",
          ),
    });
  }
  return rows;
}

/** What dictation into other apps needs, checked live, with a way to fix each part. */
export function DictationSetupChecklist({
  enabled,
  kind = "dictation",
}: {
  enabled: boolean;
  kind?: VoiceSetupKind;
}) {
  const { t } = useI18n();
  const [status, setStatus] = useState<DictationSetupStatus | null>(null);
  const available = hasHostMethod("getDictationStatus");

  const refresh = useCallback(async () => {
    if (!available) return;
    try {
      setStatus(await window.electronAPI.getDictationStatus());
    } catch {
      setStatus(null);
    }
  }, [available]);

  // Read again when the setting changes and when the window comes back from System Settings.
  useEffect(() => {
    void refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [enabled, refresh]);

  if (!available || !status?.supported) return null;

  const rows = buildDictationChecklist(
    status,
    {
      allowMicrophone: async () => setStatus(await window.electronAPI.requestDictationMicrophone()),
      openSettings: async (target) => {
        await window.electronAPI.openSystemSettings(target);
      },
    },
    kind,
  );

  return (
    <div
      className="dictation-checklist"
      aria-label={
        kind === "voice_task"
          ? t("zl8.dictationchecklist.voiceSetupAria", "Voice task setup")
          : t("zl8.dictationchecklist.dictationSetupAria", "Dictation setup")
      }
    >
      <ul>
        {rows.map((row) => (
          <li key={row.id} className={row.ok ? "is-ok" : "is-missing"}>
            {row.ok ? (
              <Check size={14} aria-label={t("zl8.dictationchecklist.ready", "Ready")} />
            ) : (
              <CircleAlert
                size={14}
                aria-label={t("zl8.dictationchecklist.needsAttention", "Needs attention")}
              />
            )}
            <span className="dictation-checklist-text">
              <span className="dictation-checklist-label">{row.label}</span>
              {row.detail && <span className="dictation-checklist-detail">{row.detail}</span>}
            </span>
            {row.action && (
              <button type="button" className="dictation-checklist-action" onClick={row.action.run}>
                {row.action.label}
              </button>
            )}
          </li>
        ))}
      </ul>
      <MicrophonePicker compact />
      <button type="button" className="dictation-checklist-recheck" onClick={() => void refresh()}>
        {t("zl8.dictationchecklist.checkAgain", "Check again")}
      </button>
    </div>
  );
}
