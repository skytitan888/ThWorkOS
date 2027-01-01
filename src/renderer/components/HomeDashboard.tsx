import { classifyRunOutcome } from "../../shared/run-outcome";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import { remarkGfm } from "../utils/remark-gfm";
import {
  ArrowRight,
  CheckCircle2,
  CircleDot,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Pause,
  Plus,
  Sparkles,
  TimerReset,
  Zap,
  Mail,
} from "lucide-react";
import { markdownTableComponents } from "./MarkdownTable";
import { BotGlyph } from "./BotGlyph";
import type { FileViewerResult } from "../../electron/preload";
import type { LLMProviderInfo, LLMProviderType, Task, Workspace } from "../../shared/types";
import { getModelAccessDescriptor } from "../../shared/model-access";
import { translateModelAccessKind } from "../i18n/model-access";
import {
  formatOutputLocationLabel,
  getFileName,
  resolveTaskOutputSummaryFromTask,
} from "../utils/task-outputs";
import { buildCompletionOutputMessage } from "../utils/task-completion-ux";
import { normalizeMarkdownForCollab } from "../utils/markdown-inline-lists";
import { remarkOrdinalSentences } from "../utils/remark-ordinal-sentences";
import {
  isActiveSessionStatus,
  isAutomatedSession,
  shouldShowTaskInSidebarSessions,
} from "./Sidebar";
import { scrollBehavior } from "../utils/motion";
import "./MainContent/main-content.css";
import { tr, useI18n } from "../i18n";

interface RecentHubFile {
  id: string;
  name: string;
  path: string;
  source: string;
  mimeType: string;
  size: number;
  modifiedAt: number;
  isDirectory?: boolean;
  thumbnailUrl?: string;
}

type PreviewableFileType = NonNullable<FileViewerResult["data"]>["fileType"];

type HomeFilePreviewState =
  | { status: "loading" }
  | {
      status: "ready";
      fileType: PreviewableFileType;
      content: string | null;
      pdfThumbnailDataUrl?: string;
    }
  | { status: "error" };

interface HomeDashboardProps {
  workspace: Workspace | null;
  tasks: Task[];
  selectedProvider: LLMProviderType;
  selectedModel: string;
  providers: LLMProviderInfo[];
  onOpenTask: (taskId: string) => void;
  onCreateTask: (title: string, prompt: string) => void;
  onNewSession: () => void;
  onViewAllTasks: () => void;
  onViewAllFiles: () => void;
  onOpenScheduledTasks: () => void;
  onOpenMissionControl: () => void;
  onOpenEventTriggers: () => void;
  onOpenSelfImprove: () => void;
  onOpenModelSettings: () => void;
  automationInboxFocusTick?: number;
}

interface CompanionSuggestion {
  id: string;
  kind: "notification" | "suggestion";
  type: string;
  title: string;
  description: string;
  actionPrompt?: string;
  confidence: number;
  createdAt: number;
  expiresAt: number;
  urgency?: "low" | "medium" | "high";
  recommendedDelivery?: "briefing" | "inbox" | "nudge";
  companionStyle?: "email" | "note";
  workspaceScope?: "single" | "all";
  sourceEntity?: string;
  sourceTaskId?: string;
  workspaceId?: string;
  notificationId?: string;
  read?: boolean;
  workspaceName?: string;
}

interface CompanionTaskResultItem {
  id: string;
  kind: "task_result";
  title: string;
  description: string;
  createdAt: number;
  sourceTaskId: string;
  workspaceId?: string;
  workspaceName?: string;
  sourceEntity: string;
  automationTag: string;
  terminalLabel: string;
  outputLabel?: string;
  outputLocationLabel?: string;
  outputCount?: number;
}

type CompanionInboxItem = CompanionSuggestion | CompanionTaskResultItem;

function isCompanionTaskResultItem(item: CompanionInboxItem): item is CompanionTaskResultItem {
  return item.kind === "task_result";
}

interface CompanionNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: number;
  taskId?: string;
  workspaceId?: string;
  suggestionId?: string;
  recommendedDelivery?: "briefing" | "inbox" | "nudge";
  companionStyle?: "email" | "note";
}

type HomeCompanionApi = {
  listWorkspaces: () => Promise<Workspace[]>;
  listNotifications?: () => Promise<unknown[]>;
  listSuggestionsForWorkspaces: (
    workspaceIds: string[],
  ) => Promise<Array<{ workspaceId: string; suggestions: unknown[] }>>;
};

export async function loadHomeCompanionInbox(api: HomeCompanionApi): Promise<{
  workspaces: Workspace[];
  suggestions: CompanionSuggestion[];
}> {
  const loadedWorkspaces = await api.listWorkspaces();
  const workspaces = (Array.isArray(loadedWorkspaces) ? loadedWorkspaces : []).filter(
    (item) => !String(item.id || "").startsWith("__temp_workspace__"),
  );
  const [notificationResults, suggestionResults] = await Promise.all([
    api.listNotifications
      ? Promise.resolve()
          .then(() => api.listNotifications!())
          .catch(() => [])
      : Promise.resolve([]),
    workspaces.length
      ? api.listSuggestionsForWorkspaces(workspaces.map((item) => item.id))
      : Promise.resolve([]),
  ]);

  const companionNotifications = (
    Array.isArray(notificationResults) ? (notificationResults as CompanionNotification[]) : []
  ).filter((item) => item.type === "companion_suggestion");
  const merged = new Map<string, CompanionSuggestion>();
  for (const notification of companionNotifications) {
    const workspaceName =
      workspaces.find((item) => item.id === notification.workspaceId)?.name || "Workspace";
    merged.set(notification.suggestionId || notification.id, {
      id: notification.suggestionId || notification.id,
      type: notification.type,
      title: notification.title,
      description: notification.message,
      actionPrompt: undefined,
      confidence: notification.recommendedDelivery === "nudge" ? 0.95 : 0.75,
      createdAt: notification.createdAt,
      expiresAt: notification.createdAt + 7 * 24 * 60 * 60 * 1000,
      urgency: notification.recommendedDelivery === "nudge" ? "high" : "medium",
      recommendedDelivery: notification.recommendedDelivery,
      companionStyle: notification.companionStyle,
      workspaceScope: "single",
      sourceEntity: workspaceName,
      sourceTaskId: notification.taskId,
      workspaceId: notification.workspaceId,
      notificationId: notification.id,
      read: notification.read,
      workspaceName,
      kind: "notification",
    });
  }
  for (const entry of suggestionResults) {
    const workspaceName =
      workspaces.find((item) => item.id === entry.workspaceId)?.name || "Workspace";
    for (const suggestion of entry.suggestions as CompanionSuggestion[]) {
      const existing = merged.get(suggestion.id);
      merged.set(suggestion.id, {
        ...(existing || suggestion),
        ...suggestion,
        workspaceName,
        sourceEntity: suggestion.sourceEntity || workspaceName,
        workspaceId: entry.workspaceId,
        kind: "suggestion",
        notificationId: existing?.notificationId,
        read: existing?.read,
      });
    }
  }

  return {
    workspaces,
    suggestions: Array.from(merged.values()).sort((a, b) => {
      const aUrgency = a.urgency === "high" ? 0 : a.urgency === "medium" ? 1 : 2;
      const bUrgency = b.urgency === "high" ? 0 : b.urgency === "medium" ? 1 : 2;
      if (aUrgency !== bUrgency) return aUrgency - bUrgency;
      return (b.createdAt || 0) - (a.createdAt || 0);
    }),
  };
}

export function hasHomeFileTarget(recentHubFileCount: number, recentOutputCount: number): boolean {
  return recentHubFileCount > 0 || recentOutputCount > 0;
}

const inboxMarkdownPlugins = [remarkGfm, remarkBreaks, remarkOrdinalSentences];

function formatRelativeTime(timestamp?: number): string {
  if (!timestamp) return tr("views.home.justNow", "Just now");
  const diff = Date.now() - timestamp;
  const minutes = Math.max(1, Math.round(diff / 60000));
  if (minutes < 60) return tr("views.home.mAgo", "{n}m ago", { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return tr("views.home.hAgo", "{n}h ago", { n: hours });
  const days = Math.round(hours / 24);
  if (days < 7) return tr("views.home.dAgo", "{n}d ago", { n: days });
  return new Date(timestamp).toLocaleDateString();
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return tr("views.home.file", "File");
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function stripHtml(html: string): string {
  if (!html) return "";
  try {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    return parsed.body?.textContent || "";
  } catch {
    return html.replace(/<[^>]+>/g, " ");
  }
}

function normalizePreviewText(value: string | null | undefined): string {
  return String(value || "")
    .replace(/\r\n/g, "\n")
    .replace(/\s+/g, " ")
    .trim();
}

function getPreviewLabel(fileType?: PreviewableFileType, filePath?: string): string {
  switch (fileType) {
    case "image":
      return tr("views.home.ftImage", "Image");
    case "pdf":
      return tr("views.home.ftPdf", "PDF");
    case "docx":
      return tr("views.home.ftWord", "Word");
    case "xlsx":
      return tr("views.home.ftSheet", "Sheet");
    case "pptx":
      return tr("views.home.ftSlides", "Slides");
    case "markdown":
      return tr("views.home.ftMarkdown", "Markdown");
    case "code":
      return tr("views.home.ftCode", "Code");
    case "html":
      return tr("views.home.ftHtml", "HTML");
    case "text":
      return tr("views.home.ftText", "Text");
    case "json":
      return tr("views.home.ftJson", "JSON");
    case "csv":
      return tr("views.home.ftCsv", "CSV");
    case "audio":
      return tr("views.home.ftAudio", "Audio");
    case "video":
      return tr("views.home.ftVideo", "Video");
    case "latex":
      return tr("views.home.ftLatex", "LaTeX");
    default:
      return filePath?.split(".").pop()?.toUpperCase() || tr("views.home.file", "File");
  }
}

function getTextPreviewContent(preview: HomeFilePreviewState): string {
  if (preview.status !== "ready") return "";
  if (preview.fileType === "docx") return normalizePreviewText(stripHtml(preview.content || ""));
  return normalizePreviewText(preview.content);
}

function HomeFilePreview({
  filePath,
  workspacePath,
  fileName,
  isDirectory,
  cloudThumbnailUrl,
}: {
  filePath: string;
  workspacePath?: string;
  fileName: string;
  isDirectory?: boolean;
  cloudThumbnailUrl?: string;
}) {
  const { t } = useI18n();
  const [preview, setPreview] = useState<HomeFilePreviewState>(() =>
    isDirectory ? { status: "error" } : { status: "loading" },
  );

  useEffect(() => {
    let cancelled = false;

    if (isDirectory) {
      setPreview({ status: "error" });
      return () => {
        cancelled = true;
      };
    }

    if (cloudThumbnailUrl) {
      setPreview({
        status: "ready",
        fileType: "image",
        content: cloudThumbnailUrl,
      });
      return () => {
        cancelled = true;
      };
    }

    setPreview({ status: "loading" });

    void window.electronAPI
      .readFileForViewer(filePath, workspacePath, { includeImageContent: true })
      .then((result) => {
        if (cancelled) return;
        if (!result.success || !result.data) {
          setPreview({ status: "error" });
          return;
        }

        const content =
          result.data.fileType === "docx" ? result.data.htmlContent || "" : result.data.content;

        setPreview({
          status: "ready",
          fileType: result.data.fileType,
          content,
          pdfThumbnailDataUrl: result.data.pdfThumbnailDataUrl,
        });
      })
      .catch(() => {
        if (!cancelled) setPreview({ status: "error" });
      });

    return () => {
      cancelled = true;
    };
  }, [cloudThumbnailUrl, filePath, isDirectory, workspacePath]);

  if (isDirectory) {
    return (
      <div className="home-file-thumb-preview home-file-thumb-preview-fallback">
        <FolderOpen size={28} />
        <span>{t("views.home.folder", "Folder")}</span>
      </div>
    );
  }

  if (preview.status === "ready" && preview.fileType === "image" && preview.content) {
    return (
      <div className="home-file-thumb-preview home-file-thumb-preview-media">
        <img src={preview.content} alt={fileName} className="home-file-thumb-preview-image" />
        <span className="home-file-thumb-preview-badge">
          {getPreviewLabel(preview.fileType, filePath)}
        </span>
      </div>
    );
  }

  if (preview.status === "ready" && preview.fileType === "pdf" && preview.pdfThumbnailDataUrl) {
    return (
      <div className="home-file-thumb-preview home-file-thumb-preview-media">
        <img
          src={preview.pdfThumbnailDataUrl}
          alt={`${fileName} preview`}
          className="home-file-thumb-preview-image"
        />
        <span className="home-file-thumb-preview-badge">
          {getPreviewLabel(preview.fileType, filePath)}
        </span>
      </div>
    );
  }

  const textPreview = getTextPreviewContent(preview);
  if (preview.status === "ready" && textPreview) {
    return (
      <div className="home-file-thumb-preview home-file-thumb-preview-text">
        <span className="home-file-thumb-preview-badge">
          {getPreviewLabel(preview.fileType, filePath)}
        </span>
        <p>{textPreview}</p>
      </div>
    );
  }

  return (
    <div className="home-file-thumb-preview home-file-thumb-preview-fallback">
      {preview.status === "loading" ? (
        <>
          <div className="home-file-thumb-preview-skeleton" />
          <div className="home-file-thumb-preview-skeleton home-file-thumb-preview-skeleton-short" />
        </>
      ) : (
        <>
          {filePath.endsWith(".xlsx") || filePath.endsWith(".xls") ? (
            <FileSpreadsheet size={28} />
          ) : filePath.match(/\.(png|jpe?g|gif|webp|svg|bmp|ico)$/i) ? (
            <ImageIcon size={28} />
          ) : filePath.match(/\.(ts|tsx|js|jsx|json|css|html|py|go|rs|java|sh|sql|yml|yaml)$/i) ? (
            <FileCode2 size={28} />
          ) : (
            <FileText size={28} />
          )}
          <span>{getPreviewLabel(undefined, filePath)}</span>
        </>
      )}
    </div>
  );
}

function getTaskStatusInfo(task: Task): { icon: "live" | "complete" | "paused"; label: string } {
  if (isActiveSessionStatus(task.status)) {
    if (task.source === "cron")
      return { icon: "live", label: tr("views.home.statusScheduledRun", "Scheduled run") };
    if (task.source === "improvement" || task.source === "subconscious") {
      return {
        icon: "live",
        label: tr("views.home.statusWorkflowRun", "Workflow Intelligence run"),
      };
    }
    return { icon: "live", label: tr("views.home.statusWorking", "Working") };
  }
  if (task.status === "paused" || task.status === "blocked")
    return { icon: "paused", label: tr("views.home.statusAwaitingReply", "Awaiting reply") };
  const outcome = classifyRunOutcome(task);
  if (outcome.kind === "waiting" && task.terminalStatus === "awaiting_verification") {
    return { icon: "live", label: outcome.label };
  }
  if (task.status === "completed")
    return { icon: "complete", label: tr("views.home.statusComplete", "Complete") };
  if (task.status === "failed")
    return { icon: "paused", label: tr("views.home.statusNeedsAttention", "Needs attention") };
  if (task.status === "cancelled")
    return { icon: "complete", label: tr("views.home.statusCancelled", "Cancelled") };
  return { icon: outcome.successful ? "complete" : "paused", label: outcome.label };
}

function getTaskTone(task: Task): "live" | "queued" | "done" | "attention" {
  const outcome = classifyRunOutcome(task);
  if (outcome.kind === "active" || outcome.nextAction === "wait") return "live";
  if (outcome.kind === "waiting") return "queued";
  return outcome.successful ? "done" : "attention";
}

function getAutomationSender(task: Task): string {
  if (task.heartbeatRunId) return tr("views.home.senderHeartbeat", "Heartbeat");
  if (task.source === "cron") return tr("views.home.senderScheduled", "Scheduled task");
  if (task.source === "improvement" || task.source === "subconscious")
    return tr("views.home.senderWorkflow", "Workflow Intelligence");
  if (task.source === "hook") return tr("views.home.senderEvent", "Event trigger");
  if (task.source === "api") return tr("views.home.senderApi", "API");
  return tr("views.home.senderManual", "Manual");
}

function getAutomationPreview(task: Task): string {
  const text =
    task.resultSummary?.trim() ||
    task.bestKnownOutcome?.resultSummary?.trim() ||
    task.prompt?.trim() ||
    task.userPrompt?.trim() ||
    "";
  if (!text) return tr("views.home.noSummary", "No summary available yet.");
  return text.length > 180 ? `${text.slice(0, 177).trimEnd()}...` : text;
}

function getAutomationTag(task: Task): string {
  if (task.heartbeatRunId) return tr("views.home.tagCompanion", "Companion");
  if (task.source === "cron") return tr("views.home.tagRecurring", "Recurring");
  if (task.source === "improvement" || task.source === "subconscious")
    return tr("views.home.tagWorkflow", "Workflow Intelligence");
  if (task.source === "hook") return tr("views.home.tagTriggered", "Triggered");
  if (task.source === "api") return tr("views.home.tagApi", "API");
  return tr("views.home.tagManual", "Manual");
}

export function HomeDashboard({
  workspace,
  tasks,
  selectedProvider,
  selectedModel,
  providers,
  onOpenTask,
  onCreateTask,
  onNewSession,
  onViewAllTasks,
  onViewAllFiles,
  onOpenScheduledTasks,
  onOpenMissionControl,
  onOpenEventTriggers,
  onOpenSelfImprove,
  onOpenModelSettings,
  automationInboxFocusTick,
}: HomeDashboardProps) {
  const { t } = useI18n();
  const AUTOMATION_VISIBLE_ROWS = 4;
  const AUTOMATION_ROW_HEIGHT = 72;
  const AUTOMATION_ROW_GAP = 8;
  const AUTOMATION_ROW_PITCH = AUTOMATION_ROW_HEIGHT + AUTOMATION_ROW_GAP;
  const AUTOMATION_OVERSCAN = 2;
  const AUTOMATION_BATCH_SIZE = 10;
  const [recentHubFiles, setRecentHubFiles] = useState<RecentHubFile[]>([]);
  const [automationLoadedCount, setAutomationLoadedCount] = useState(AUTOMATION_BATCH_SIZE);
  const [automationScrollTop, setAutomationScrollTop] = useState(0);
  const [knownWorkspaces, setKnownWorkspaces] = useState<Workspace[]>([]);
  const [companionSuggestions, setCompanionSuggestions] = useState<CompanionSuggestion[]>([]);
  const [companionLoading, setCompanionLoading] = useState(false);
  const [companionError, setCompanionError] = useState<string | null>(null);
  const [selectedCompanionItemId, setSelectedCompanionItemId] = useState<string | null>(null);
  const automationInboxRef = useRef<HTMLDivElement>(null);
  const currentWorkspaceName = workspace?.name || "Workspace";
  const selectedProviderName =
    providers.find((provider) => provider.type === selectedProvider)?.name || selectedProvider;
  const modelAccess = getModelAccessDescriptor(selectedProvider);
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const electronApi = window.electronAPI;
        const recent = await electronApi.getRecentHubFiles(8);
        if (cancelled) return;
        setRecentHubFiles(Array.isArray(recent) ? (recent as RecentHubFile[]) : []);
      } catch {
        if (cancelled) return;
        setRecentHubFiles([]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setCompanionLoading(true);
        setCompanionError(null);

        const { workspaces, suggestions } = await loadHomeCompanionInbox(window.electronAPI);

        if (cancelled) return;
        setKnownWorkspaces(workspaces);
        setCompanionSuggestions(suggestions);
      } catch (error) {
        if (cancelled) return;
        setCompanionError(
          error instanceof Error
            ? error.message
            : t("views.home.inboxLoadFailed", "Failed to load inbox"),
        );
        setCompanionSuggestions([]);
      } finally {
        if (!cancelled) setCompanionLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!automationInboxFocusTick) return;
    automationInboxRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  }, [automationInboxFocusTick]);

  const handleDismissCompanionSuggestion = async (id: string) => {
    const suggestion = companionSuggestions.find((item) => item.id === id);
    const workspaceId = suggestion?.workspaceId || workspace?.id;
    if (!workspaceId) return;
    try {
      await window.electronAPI.dismissSuggestion(workspaceId, id);
      setCompanionSuggestions((prev) => prev.filter((s) => s.id !== id));
      setSelectedCompanionItemId((current) => (current === id ? null : current));
    } catch {
      // best-effort
    }
  };

  const handleSnoozeCompanionSuggestion = async (id: string) => {
    const suggestion = companionSuggestions.find((item) => item.id === id);
    const workspaceId = suggestion?.workspaceId || workspace?.id;
    if (!workspaceId) return;
    try {
      await window.electronAPI.snoozeSuggestion(workspaceId, id, Date.now() + 24 * 60 * 60 * 1000);
      setCompanionSuggestions((prev) => prev.filter((s) => s.id !== id));
      setSelectedCompanionItemId((current) => (current === id ? null : current));
    } catch {
      // best-effort
    }
  };

  const handleActOnCompanionSuggestion = async (suggestion: CompanionSuggestion) => {
    const workspaceId = suggestion.workspaceId || workspace?.id;
    if (!workspaceId || !suggestion.actionPrompt) return;
    try {
      const result = await window.electronAPI.actOnSuggestion(workspaceId, suggestion.id);
      const prompt = typeof result === "string" ? result : suggestion.actionPrompt;
      if (prompt) {
        onCreateTask(suggestion.title, prompt);
      }
      setCompanionSuggestions((prev) => prev.filter((s) => s.id !== suggestion.id));
      setSelectedCompanionItemId(null);
    } catch {
      // best-effort
    }
  };

  const workspaceNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of knownWorkspaces) {
      map.set(item.id, item.name);
    }
    if (workspace?.id && workspace.name) {
      map.set(workspace.id, workspace.name);
    }
    return map;
  }, [knownWorkspaces, workspace?.id, workspace?.name]);

  useEffect(() => {
    if (!workspace?.id) return;
    setCompanionSuggestions((prev) =>
      prev.map((item) =>
        item.workspaceName && item.workspaceName !== currentWorkspaceName
          ? item
          : {
              ...item,
              workspaceName: currentWorkspaceName,
            },
      ),
    );
  }, [workspace?.id, currentWorkspaceName]);

  const rootTasks = useMemo(
    () =>
      tasks
        .filter(
          (task) =>
            !task.parentTaskId && !task.pairedComputer && shouldShowTaskInSidebarSessions(task),
        )
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [tasks],
  );

  const activeTasks = useMemo(
    () =>
      rootTasks.filter(
        (task) =>
          isActiveSessionStatus(task.status) ||
          task.status === "paused" ||
          task.status === "blocked",
      ),
    [rootTasks],
  );

  const automatedTasks = useMemo(
    () => rootTasks.filter((task) => isAutomatedSession(task)),
    [rootTasks],
  );

  const completedAutomationInboxItems = useMemo<CompanionTaskResultItem[]>(() => {
    return automatedTasks
      .filter((task) => classifyRunOutcome(task).successful)
      .map((task) => {
        const outputSummary = resolveTaskOutputSummaryFromTask(task);
        const outputLabel = outputSummary ? buildCompletionOutputMessage(outputSummary) : undefined;
        const resultSummary =
          task.resultSummary?.trim() || task.bestKnownOutcome?.resultSummary?.trim() || "";
        const description = resultSummary
          ? resultSummary
          : outputLabel
            ? t("views.home.completedWith", "Completed with {label}.", { label: outputLabel })
            : getAutomationPreview(task);
        const status = getTaskStatusInfo(task);
        return {
          id: `task-result:${task.id}`,
          kind: "task_result" as const,
          title: t("views.home.automationCompleted", "Automation completed: {title}", {
            title: task.title,
          }),
          description,
          createdAt: task.completedAt || task.updatedAt || task.createdAt,
          sourceTaskId: task.id,
          workspaceId: task.workspaceId,
          workspaceName: workspaceNameById.get(task.workspaceId) || currentWorkspaceName,
          sourceEntity: getAutomationSender(task),
          automationTag: getAutomationTag(task),
          terminalLabel: status.label,
          ...(outputLabel ? { outputLabel } : {}),
          ...(outputSummary
            ? { outputLocationLabel: formatOutputLocationLabel(outputSummary) }
            : {}),
          ...(outputSummary?.outputCount ? { outputCount: outputSummary.outputCount } : {}),
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [automatedTasks, currentWorkspaceName, workspaceNameById]);

  const companionInboxItems = useMemo(() => {
    const urgencyRank: Record<NonNullable<CompanionSuggestion["urgency"]>, number> = {
      high: 0,
      medium: 1,
      low: 2,
    };

    return [...companionSuggestions, ...completedAutomationInboxItems].sort((a, b) => {
      const urgencyA = a.kind === "task_result" ? 3 : a.urgency ? urgencyRank[a.urgency] : 3;
      const urgencyB = b.kind === "task_result" ? 3 : b.urgency ? urgencyRank[b.urgency] : 3;
      if (urgencyA !== urgencyB) return urgencyA - urgencyB;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [companionSuggestions, completedAutomationInboxItems]);

  const selectedCompanionItem = useMemo<CompanionInboxItem | null>(() => {
    if (companionInboxItems.length === 0) return null;
    if (!selectedCompanionItemId) return companionInboxItems[0];
    return (
      companionInboxItems.find((item) => item.id === selectedCompanionItemId) ||
      companionInboxItems[0]
    );
  }, [companionInboxItems, selectedCompanionItemId]);

  useEffect(() => {
    if (companionInboxItems.length === 0) {
      if (selectedCompanionItemId !== null) {
        setSelectedCompanionItemId(null);
      }
      return;
    }

    if (
      !selectedCompanionItemId ||
      !companionInboxItems.some((item) => item.id === selectedCompanionItemId)
    ) {
      setSelectedCompanionItemId(companionInboxItems[0].id);
    }
  }, [companionInboxItems, selectedCompanionItemId]);

  useEffect(() => {
    setAutomationLoadedCount(Math.min(automatedTasks.length, AUTOMATION_BATCH_SIZE));
    setAutomationScrollTop(0);
  }, [AUTOMATION_BATCH_SIZE, automatedTasks.length]);

  const automationVisibleStart = Math.max(
    0,
    Math.floor(automationScrollTop / AUTOMATION_ROW_PITCH),
  );
  const automationRenderStart = Math.max(0, automationVisibleStart - AUTOMATION_OVERSCAN);
  const automationRenderEnd = Math.min(
    automationLoadedCount,
    automationVisibleStart + AUTOMATION_VISIBLE_ROWS + AUTOMATION_OVERSCAN,
  );
  const visibleAutomatedTasks = automatedTasks.slice(automationRenderStart, automationRenderEnd);
  const automationTopSpacer = automationRenderStart * AUTOMATION_ROW_PITCH;
  const automationBottomSpacer = Math.max(
    0,
    (automationLoadedCount - automationRenderEnd) * AUTOMATION_ROW_PITCH,
  );

  const recentOutputs = useMemo(() => {
    const items = rootTasks
      .map((task) => {
        const summary = resolveTaskOutputSummaryFromTask(task);
        if (!summary?.primaryOutputPath) return null;
        return {
          taskId: task.id,
          taskTitle: task.title,
          fileName: getFileName(summary.primaryOutputPath),
          filePath: summary.primaryOutputPath,
          updatedAt: task.completedAt || task.updatedAt || task.createdAt,
          outputCount: summary.outputCount,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const seen = new Set<string>();
    return items.filter((item) => {
      if (seen.has(item.filePath)) return false;
      seen.add(item.filePath);
      return true;
    });
  }, [rootTasks]);

  const automationGroups = useMemo(() => {
    const counts = {
      cron: 0,
      improvement: 0,
      hook: 0,
      api: 0,
      heartbeat: 0,
    };
    for (const task of rootTasks) {
      if (!isAutomatedSession(task)) continue;
      if (task.heartbeatRunId) counts.heartbeat += 1;
      else if (task.source === "cron") counts.cron += 1;
      else if (task.source === "improvement" || task.source === "subconscious")
        counts.improvement += 1;
      else if (task.source === "hook") counts.hook += 1;
      else if (task.source === "api") counts.api += 1;
    }
    return counts;
  }, [rootTasks]);

  const displayTasks = activeTasks.filter(isAutomatedSession).slice(0, 4);

  const loadMoreAutomationTasks = (element?: HTMLDivElement | null) => {
    if (automationLoadedCount >= automatedTasks.length) return;
    if (element) {
      const hasOverflow = element.scrollHeight > element.clientHeight + 1;
      const remaining = element.scrollHeight - element.scrollTop - element.clientHeight;
      if (hasOverflow && remaining > 120) return;
    }
    setAutomationLoadedCount((count) =>
      Math.min(automatedTasks.length, count + AUTOMATION_BATCH_SIZE),
    );
  };

  const handleAutomationListScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    setAutomationScrollTop(element.scrollTop);
    loadMoreAutomationTasks(element);
  };

  return (
    <main className="main-content home-main-content">
      <div className="home-dashboard">
        <section className="home-new-task-section">
          <button type="button" className="home-new-task-btn" onClick={onNewSession}>
            <Plus size={20} strokeWidth={2.5} />
            <span>{t("views.home.newTask", "Start a new Task")}</span>
          </button>
          <button
            type="button"
            className="home-model-access"
            onClick={onOpenModelSettings}
            aria-label={t(
              "views.home.manageModelAria",
              "Manage model access. Current route: {provider}, {model}",
              { provider: selectedProviderName, model: selectedModel },
            )}
          >
            <BotGlyph size={17} />
            <span className="home-model-access-copy">
              <strong>{selectedProviderName}</strong>
              <span>{selectedModel}</span>
            </span>
            <span className="home-model-access-kind">
              {translateModelAccessKind(t, modelAccess.kind)}
            </span>
          </button>
        </section>

        {/* Running Tasks */}
        <section className="home-section">
          <div className="home-section-header">
            <h2>{t("views.home.runningTasks", "Running Tasks")}</h2>
            <button type="button" className="home-section-link" onClick={onViewAllTasks}>
              {t("views.home.viewAllTasks", "View all tasks")} <ArrowRight size={14} />
            </button>
          </div>
          <div className="home-task-grid">
            {displayTasks.map((task) => {
              const status = getTaskStatusInfo(task);
              const tone = getTaskTone(task);
              return (
                <button
                  type="button"
                  key={task.id}
                  className={`home-task-card tone-${tone}`}
                  onClick={() => onOpenTask(task.id)}
                >
                  <strong className="home-task-title">{task.title}</strong>
                  <div className="home-task-status-row">
                    <span className="home-task-status">
                      {status.icon === "live" && <CircleDot size={14} />}
                      {status.icon === "complete" && <CheckCircle2 size={14} />}
                      {status.icon === "paused" && <Pause size={14} />}
                      {status.label}
                    </span>
                    <span className="home-task-time">
                      {formatRelativeTime(task.updatedAt || task.createdAt)}
                    </span>
                  </div>
                </button>
              );
            })}
            {displayTasks.length === 0 && (
              <div className="home-empty-state home-empty-wide">
                <FileText size={18} />
                <span>{t("views.home.noRunning", "No running tasks right now.")}</span>
              </div>
            )}
          </div>
        </section>

        {/* Automation */}
        <section className="home-section">
          <div className="home-section-header">
            <h2>{t("views.home.automations", "Automations")}</h2>
          </div>
          <div ref={automationInboxRef} className="home-automation-inbox">
            <div className="home-automation-inbox-header">
              <div>
                <h3>{t("views.home.companionInbox", "Companion Inbox")}</h3>
                <p>
                  {t(
                    "views.home.companionInboxDesc",
                    "Suggestions, summaries, and completed outputs from the automation core.",
                  )}
                </p>
              </div>
              <button
                type="button"
                className="home-section-link"
                onClick={() => {
                  if (automationInboxRef.current) {
                    automationInboxRef.current.scrollIntoView({
                      behavior: scrollBehavior(),
                      block: "start",
                    });
                  }
                }}
              >
                <Mail size={14} /> {t("views.home.openInbox", "Open inbox")}
              </button>
            </div>
            {companionLoading && companionInboxItems.length === 0 ? (
              <div className="home-automation-inbox-empty">
                {t("views.home.loadingInbox", "Loading companion inbox...")}
              </div>
            ) : companionError && companionInboxItems.length === 0 ? (
              <div className="home-automation-inbox-empty">{companionError}</div>
            ) : companionInboxItems.length === 0 ? (
              <div className="home-automation-inbox-empty">
                {t(
                  "views.home.inboxEmpty",
                  "No automation messages yet. When heartbeat, reflection, or memory produce suggestions or completed work, they will surface here like an inbox.",
                )}
              </div>
            ) : (
              <>
                {selectedCompanionItem && (
                  <div className="home-automation-inbox-reader">
                    <div className="home-automation-inbox-reader-header">
                      <div className="home-automation-inbox-reader-from">
                        <span className="home-automation-inbox-pill">
                          {isCompanionTaskResultItem(selectedCompanionItem)
                            ? t("views.home.pillCompleted", "Completed")
                            : selectedCompanionItem.recommendedDelivery === "nudge"
                              ? t("views.home.pillNudge", "Nudge")
                              : selectedCompanionItem.companionStyle === "email"
                                ? t("views.home.pillInbox", "Inbox")
                                : t("views.home.pillCompanion", "Companion")}
                        </span>
                        <div>
                          <strong>
                            {selectedCompanionItem.sourceEntity ||
                              selectedCompanionItem.workspaceName ||
                              t("views.home.senderHeartbeat", "Heartbeat")}
                          </strong>
                          <span>{t("views.home.toYou", "to you")}</span>
                        </div>
                      </div>
                      <span className="home-automation-inbox-time">
                        {formatRelativeTime(selectedCompanionItem.createdAt)}
                      </span>
                    </div>
                    <div className="home-automation-inbox-reader-subject">
                      {t("views.home.subject", "Subject: {title}", {
                        title: selectedCompanionItem.title,
                      })}
                    </div>
                    <div className="home-automation-inbox-reader-body markdown-content">
                      <ReactMarkdown
                        remarkPlugins={inboxMarkdownPlugins}
                        components={markdownTableComponents}
                      >
                        {normalizeMarkdownForCollab(selectedCompanionItem.description || "")}
                      </ReactMarkdown>
                    </div>
                    {!isCompanionTaskResultItem(selectedCompanionItem) &&
                      selectedCompanionItem.actionPrompt && (
                        <div className="home-automation-inbox-reader-box">
                          <span>{t("views.home.suggestedAction", "Suggested action")}</span>
                          <p>{selectedCompanionItem.actionPrompt}</p>
                        </div>
                      )}
                    {isCompanionTaskResultItem(selectedCompanionItem) &&
                      selectedCompanionItem.outputLabel && (
                        <div className="home-automation-inbox-reader-box">
                          <span>{t("views.home.outcome", "What came out of it")}</span>
                          <p>
                            {selectedCompanionItem.outputLabel}
                            {selectedCompanionItem.outputLocationLabel
                              ? t("views.home.inLocation", " in {place}", {
                                  place: selectedCompanionItem.outputLocationLabel,
                                })
                              : ""}
                          </p>
                        </div>
                      )}
                    <div className="home-automation-inbox-meta">
                      <span>
                        {isCompanionTaskResultItem(selectedCompanionItem)
                          ? selectedCompanionItem.terminalLabel
                          : selectedCompanionItem.urgency
                            ? t("views.home.priority", "Priority: {level}", {
                                level: selectedCompanionItem.urgency,
                              })
                            : t("views.home.inboxItem", "Inbox item")}
                      </span>
                      {isCompanionTaskResultItem(selectedCompanionItem) && (
                        <span>{selectedCompanionItem.automationTag}</span>
                      )}
                      <span>
                        {!isCompanionTaskResultItem(selectedCompanionItem) &&
                        selectedCompanionItem.workspaceScope === "all"
                          ? t("views.home.allWorkspaces", "All workspaces")
                          : selectedCompanionItem.workspaceName ||
                            t("views.home.currentWorkspace", "Current workspace")}
                      </span>
                      {isCompanionTaskResultItem(selectedCompanionItem) &&
                        selectedCompanionItem.outputCount && (
                          <span>
                            {selectedCompanionItem.outputCount === 1
                              ? t("views.home.outputOne", "1 output")
                              : t("views.home.outputMany", "{count} outputs", {
                                  count: selectedCompanionItem.outputCount,
                                })}
                          </span>
                        )}
                      {selectedCompanionItem.sourceTaskId && (
                        <span>{t("views.home.relatedTask", "Related task available")}</span>
                      )}
                    </div>
                    <div className="home-automation-inbox-actions">
                      {selectedCompanionItem.sourceTaskId && (
                        <button
                          type="button"
                          className="home-automation-inbox-action"
                          onClick={() => {
                            if (selectedCompanionItem.sourceTaskId) {
                              onOpenTask(selectedCompanionItem.sourceTaskId);
                            }
                          }}
                        >
                          {isCompanionTaskResultItem(selectedCompanionItem)
                            ? t("views.home.openTask", "Open task")
                            : t("views.home.openRelatedTask", "Open related task")}
                        </button>
                      )}
                      {!isCompanionTaskResultItem(selectedCompanionItem) && (
                        <>
                          <button
                            type="button"
                            className="home-automation-inbox-action primary"
                            onClick={() =>
                              void handleActOnCompanionSuggestion(selectedCompanionItem)
                            }
                            disabled={!selectedCompanionItem.actionPrompt}
                          >
                            {t("views.home.act", "Act")}
                          </button>
                          <button
                            type="button"
                            className="home-automation-inbox-action"
                            onClick={() =>
                              void handleSnoozeCompanionSuggestion(selectedCompanionItem.id)
                            }
                          >
                            {t("views.home.snooze", "Snooze")}
                          </button>
                          <button
                            type="button"
                            className="home-automation-inbox-action"
                            onClick={() =>
                              void handleDismissCompanionSuggestion(selectedCompanionItem.id)
                            }
                          >
                            {t("views.home.dismiss", "Dismiss")}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
                <div className="home-automation-inbox-list">
                  {companionInboxItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`home-automation-inbox-item ${
                        selectedCompanionItem?.id === item.id ? "selected" : ""
                      }`}
                      onClick={() => setSelectedCompanionItemId(item.id)}
                    >
                      <div className="home-automation-inbox-item-body">
                        <div className="home-automation-inbox-item-top">
                          <div className="home-automation-inbox-item-sender">
                            <span className="home-automation-inbox-pill">
                              {isCompanionTaskResultItem(item)
                                ? t("views.home.pillCompleted", "Completed")
                                : item.recommendedDelivery === "nudge"
                                  ? t("views.home.pillNudge", "Nudge")
                                  : item.companionStyle === "email"
                                    ? t("views.home.pillInbox", "Inbox")
                                    : t("views.home.pillCompanion", "Companion")}
                            </span>
                            <strong className="home-automation-inbox-item-sender-name">
                              {item.sourceEntity ||
                                item.workspaceName ||
                                t("views.home.senderHeartbeat", "Heartbeat")}
                            </strong>
                          </div>
                          <span className="home-automation-inbox-time">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>
                        <div className="home-automation-inbox-item-subject">{item.title}</div>
                        <p className="home-automation-inbox-preview">{item.description}</p>
                      </div>
                      <div className="home-automation-inbox-meta">
                        <span>
                          {isCompanionTaskResultItem(item)
                            ? item.terminalLabel
                            : item.urgency
                              ? t("views.home.priority", "Priority: {level}", {
                                  level: item.urgency,
                                })
                              : t("views.home.inboxItem", "Inbox item")}
                        </span>
                        {isCompanionTaskResultItem(item) && <span>{item.automationTag}</span>}
                        <span>
                          {!isCompanionTaskResultItem(item) && item.workspaceScope === "all"
                            ? t("views.home.allWorkspaces", "All workspaces")
                            : item.workspaceName ||
                              t("views.home.currentWorkspace", "Current workspace")}
                        </span>
                        {isCompanionTaskResultItem(item) && item.outputLabel && (
                          <span>{item.outputLabel}</span>
                        )}
                        {item.sourceTaskId && (
                          <span>{t("views.home.taskLinked", "Task linked")}</span>
                        )}
                        {!isCompanionTaskResultItem(item) && item.read === false && (
                          <span>{t("views.home.unread", "Unread")}</span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="home-automation-strip">
            <button type="button" className="home-auto-card" onClick={onOpenScheduledTasks}>
              <div className="home-auto-card-icon">
                <TimerReset size={20} />
              </div>
              <div className="home-auto-card-copy">
                <strong>{t("views.home.triggeredWork", "Triggered Work")}</strong>
                <span>
                  {t("views.home.recurring", "{count} recurring", { count: automationGroups.cron })}
                </span>
              </div>
            </button>
            <button type="button" className="home-auto-card" onClick={onOpenMissionControl}>
              <div className="home-auto-card-icon">
                <BotGlyph size={21} />
              </div>
              <div className="home-auto-card-copy">
                <strong>{t("views.home.coreAutomation", "Core automation")}</strong>
                <span>
                  {t("views.home.heartbeatReviews", "{count} heartbeat reviews", {
                    count: automationGroups.heartbeat,
                  })}
                </span>
              </div>
            </button>
            <button type="button" className="home-auto-card" onClick={onOpenEventTriggers}>
              <div className="home-auto-card-icon">
                <Zap size={20} />
              </div>
              <div className="home-auto-card-copy">
                <strong>{t("views.home.triggers", "Triggers")}</strong>
                <span>
                  {t("views.home.triggersCount", "{count} triggers", {
                    count: automationGroups.hook + automationGroups.api,
                  })}
                </span>
              </div>
            </button>
            <button type="button" className="home-auto-card" onClick={onOpenSelfImprove}>
              <div className="home-auto-card-icon">
                <Sparkles size={20} />
              </div>
              <div className="home-auto-card-copy">
                <strong>{t("views.home.workflowIntelligence", "Workflow Intelligence")}</strong>
                <span>
                  {t("views.home.coreRuns", "{count} core runs", {
                    count: automationGroups.improvement,
                  })}
                </span>
              </div>
            </button>
          </div>
          {automatedTasks.length > 0 && (
            <div className="home-automation-panel">
              <div className="home-automation-panel-header">
                <span>
                  {automatedTasks.length === 1
                    ? t("views.home.automatedTaskOne", "1 automated task")
                    : t("views.home.automatedTaskMany", "{count} automated tasks", {
                        count: automatedTasks.length,
                      })}
                </span>
              </div>
              <div className="home-automation-list" onScroll={handleAutomationListScroll}>
                {automationTopSpacer > 0 && (
                  <div
                    aria-hidden="true"
                    style={{ height: `${automationTopSpacer}px`, flexShrink: 0 }}
                  />
                )}
                {visibleAutomatedTasks.map((task) => {
                  const status = getTaskStatusInfo(task);
                  const sender = getAutomationSender(task);
                  const tag = getAutomationTag(task);
                  const preview = getAutomationPreview(task);
                  return (
                    <button
                      type="button"
                      key={task.id}
                      className="home-automation-row home-automation-mail-row"
                      onClick={() => onOpenTask(task.id)}
                    >
                      <div className="home-automation-mail-row-top">
                        <div className="home-automation-mail-row-sender">
                          <span className="home-automation-inbox-pill">{tag}</span>
                          <strong>{sender}</strong>
                        </div>
                        <span className="home-automation-row-time">
                          {formatRelativeTime(task.updatedAt || task.createdAt)}
                        </span>
                      </div>
                      <div className="home-automation-mail-row-subject">{task.title}</div>
                      <div className="home-automation-mail-row-preview">{preview}</div>
                      <div className="home-automation-mail-row-meta">
                        <span>{status.label}</span>
                        {task.resultSummary?.trim() && (
                          <span>{t("views.home.resultReady", "Result ready")}</span>
                        )}
                        {resolveTaskOutputSummaryFromTask(task)?.outputCount ? (
                          <span>
                            {resolveTaskOutputSummaryFromTask(task)?.outputCount === 1
                              ? t("views.home.outputOne", "1 output")
                              : t("views.home.outputMany", "{count} outputs", {
                                  count: resolveTaskOutputSummaryFromTask(task)?.outputCount ?? 0,
                                })}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
                {automationBottomSpacer > 0 && (
                  <div
                    aria-hidden="true"
                    style={{ height: `${automationBottomSpacer}px`, flexShrink: 0 }}
                  />
                )}
              </div>
              <div className="home-automation-panel-footer">
                <span>
                  {t("views.home.openRowHint", "Click a row to open the task in normal task view.")}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Files */}
        <section className="home-section">
          <div className="home-section-header">
            <h2>{t("views.home.files", "Files")}</h2>
            <button
              type="button"
              className="home-section-link"
              onClick={onViewAllFiles}
              disabled={!hasHomeFileTarget(recentHubFiles.length, recentOutputs.length)}
              title={
                hasHomeFileTarget(recentHubFiles.length, recentOutputs.length)
                  ? t("views.home.browseAllFiles", "Browse all files")
                  : t("views.home.noFilesTitle", "No files are available to view yet.")
              }
              aria-label={
                hasHomeFileTarget(recentHubFiles.length, recentOutputs.length)
                  ? t("views.home.viewAllFiles", "View all files")
                  : t(
                      "views.home.viewAllFilesUnavailable",
                      "View all files unavailable: no files are available yet",
                    )
              }
            >
              {t("views.home.viewAllFiles", "View all files")} <ArrowRight size={14} />
            </button>
          </div>
          <div className="home-files-scroll">
            {recentOutputs.slice(0, 6).map((output) => (
              <button
                type="button"
                key={output.filePath}
                className="home-file-thumb"
                onClick={() => onOpenTask(output.taskId)}
              >
                <HomeFilePreview
                  filePath={output.filePath}
                  workspacePath={workspace?.path}
                  fileName={output.fileName}
                />
                <div className="home-file-thumb-label">
                  <strong>{output.fileName}</strong>
                  <span>{output.taskTitle}</span>
                </div>
              </button>
            ))}
            {recentHubFiles.slice(0, 4).map((file) => (
              <button
                type="button"
                key={file.id}
                className="home-file-thumb"
                onClick={() => void window.electronAPI.openFile(file.path, workspace?.path)}
              >
                <HomeFilePreview
                  filePath={file.path}
                  workspacePath={workspace?.path}
                  fileName={file.name}
                  isDirectory={file.isDirectory}
                  cloudThumbnailUrl={file.thumbnailUrl}
                />
                <div className="home-file-thumb-label">
                  <strong>{file.name}</strong>
                  <span>
                    {file.isDirectory
                      ? t("views.home.folder", "Folder")
                      : formatFileSize(file.size)}
                  </span>
                </div>
              </button>
            ))}
            {recentOutputs.length === 0 && recentHubFiles.length === 0 && (
              <div className="home-empty-state home-empty-wide">
                <FileText size={18} />
                <span>
                  {t(
                    "views.home.filesEmpty",
                    "No files yet. Completed sessions with artifacts will show up here.",
                  )}
                </span>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
