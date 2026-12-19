import { ALL_WORKSPACES_ID } from "./useMissionControlData";
import type { MissionControlData, MCTab } from "./useMissionControlData";
import { hasHostMethod, hasHostMethods } from "../../host/browser-capabilities";
import { useI18n } from "../../i18n";

const TEAM_PANEL_METHODS = [
  "listTeams",
  "listTeamMembers",
  "listTeamRuns",
  "listTeamItems",
  "onTeamRunEvent",
  "createTeam",
  "updateTeam",
  "deleteTeam",
  "addTeamMember",
  "removeTeamMember",
  "updateTeamMember",
  "reorderTeamMembers",
  "createTeamRun",
  "resumeTeamRun",
  "pauseTeamRun",
  "cancelTeamRun",
  "createTeamItem",
  "updateTeamItem",
  "deleteTeamItem",
  "moveTeamItem",
] as const;

const CORE_HARNESS_METHODS = [
  "listCoreFailureRecords",
  "listCoreFailureClusters",
  "listCoreEvalCases",
  "listCoreExperiments",
  "listCoreLearnings",
] as const;

interface MCTopBarProps {
  data: MissionControlData;
  onOpenAgents?: () => void;
  /** The agents link's label: "Bots" (formerly Agents Hub), or "Team" in Calm. */
  agentsLabel?: string;
}

const TABS: { id: MCTab; labelKey: string; label: string; requiresCompany?: boolean }[] = [
  { id: "overview", labelKey: "mc.topbar.tab.brief", label: "Brief" },
  { id: "board", labelKey: "mc.topbar.tab.work", label: "Work" },
  { id: "intelligence", labelKey: "mc.topbar.tab.intelligence", label: "Intelligence" },
  { id: "feed", labelKey: "mc.topbar.tab.feed", label: "Evidence Feed" },
  { id: "ops", labelKey: "mc.topbar.tab.ops", label: "Operations", requiresCompany: true },
];

export function MCTopBar({ data, onOpenAgents, agentsLabel = "Bots" }: MCTopBarProps) {
  const {
    workspaces,
    selectedWorkspaceId,
    setSelectedWorkspaceId,
    selectedCompanyId,
    activeAgentsCount,
    totalTasksInQueue,
    pendingMentionsCount,
    queueStatusState,
    runtimeRunningCount,
    runtimeQueuedCount,
    runtimeMaxConcurrent,
    isRefreshing,
    handleManualRefresh,
    selectedWorkspace,
    setTeamsOpen,
    activeTab,
    setActiveTab,
    selectedCompany,
    currentTime,
    agentContext,
  } = data;
  const { t } = useI18n();
  const supportsTeams = hasHostMethods(...TEAM_PANEL_METHODS);
  const unavailableBrowserWorkflows =
    typeof window !== "undefined" && window.coworkBrowserHost === true
      ? [
          ...(!supportsTeams ? [t("mc.topbar.cap.teams", "Team management")] : []),
          ...(!hasHostMethod("getCommandCenterSummary")
            ? [t("mc.topbar.cap.summaries", "Command center summaries")]
            : []),
          ...(!hasHostMethods("getPlannerConfig", "updatePlannerConfig")
            ? [t("mc.topbar.cap.plannerSettings", "Planner settings")]
            : []),
          ...(!hasHostMethod("runPlanner")
            ? [t("mc.topbar.cap.plannerExecution", "Planner execution")]
            : []),
          ...(!hasHostMethod("listPlannerRuns")
            ? [t("mc.topbar.cap.plannerHistory", "Planner run history")]
            : []),
          ...(!hasHostMethods(...CORE_HARNESS_METHODS)
            ? [t("mc.topbar.cap.harnessData", "Core harness review data")]
            : []),
        ]
      : [];
  const runtimeStatusValue =
    queueStatusState === "ready"
      ? runtimeMaxConcurrent
        ? `${runtimeRunningCount}/${runtimeMaxConcurrent}`
        : String(runtimeRunningCount)
      : "—";
  const runtimeStatusLabel =
    queueStatusState === "loading"
      ? t("mc.topbar.runtimeLoading", "global runtime loading")
      : queueStatusState === "unavailable" || queueStatusState === "error"
        ? t("mc.topbar.runtimeUnavailable", "global runtime unavailable")
        : runtimeQueuedCount > 0
          ? t("mc.topbar.runtimeWaiting", "global runtime +{waiting} waiting", {
              waiting: runtimeQueuedCount,
            })
          : t("mc.topbar.runtimeIdle", "global runtime");

  return (
    <>
      {/* Top Bar */}
      <header className="mc-v2-topbar">
        <div className="mc-v2-topbar-left">
          <h1>{agentContext.getUiCopy("mcTitle")}</h1>
          <div className="mc-v2-selector">
            <span className="mc-v2-selector-label">
              {agentContext.getUiCopy("mcWorkspaceLabel")}
            </span>
            <select
              value={selectedWorkspaceId || ""}
              onChange={(e) => setSelectedWorkspaceId(e.target.value)}
            >
              <option value={ALL_WORKSPACES_ID}>
                {t("mc.topbar.allWorkspaces", "All Workspaces")}
              </option>
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mc-v2-stats">
          <span
            className="mc-v2-stat-pill"
            title={t(
              "mc.topbar.statAgentsTitle",
              "Agents enabled for Heartbeat monitoring or automation. They may be idle and are not necessarily running a task.",
            )}
          >
            <strong>{activeAgentsCount}</strong> {t("mc.topbar.statAgentsUnit", "heartbeat agents")}
          </span>
          <span
            className="mc-v2-stat-pill"
            title={t(
              "mc.topbar.statQueueTitle",
              "Global tasks currently running or waiting for an execution slot. This matches the runtime queue shown in chat.",
            )}
          >
            <strong>{runtimeStatusValue}</strong>
            {runtimeStatusLabel}
          </span>
          <span
            className="mc-v2-stat-pill"
            title={t(
              "mc.topbar.statBoardTitle",
              "Open work items tracked on the Mission Control board. This can differ from the live runtime queue.",
            )}
          >
            <strong>{totalTasksInQueue}</strong> {t("mc.topbar.statBoardUnit", "board work")}
          </span>
          <span
            className="mc-v2-stat-pill"
            title={t(
              "mc.topbar.statMentionsTitle",
              "Mentions waiting for acknowledgement, follow-up, or completion.",
            )}
          >
            <strong>{pendingMentionsCount}</strong> {t("mc.topbar.statMentionsUnit", "mentions")}
          </span>
        </div>
        <div className="mc-v2-topbar-right">
          <button
            className="mc-v2-icon-btn"
            onClick={handleManualRefresh}
            disabled={(!selectedWorkspaceId && !selectedCompanyId) || isRefreshing}
          >
            {isRefreshing
              ? t("mc.topbar.refreshing", "Refreshing...")
              : t("mc.topbar.refresh", "Refresh")}
          </button>
          <button
            className="mc-v2-icon-btn"
            onClick={() => setTeamsOpen(true)}
            disabled={!selectedWorkspace || !supportsTeams}
            title={
              !selectedWorkspace
                ? t(
                    "mc.topbar.chooseWorkspace",
                    "Choose a workspace before opening team management.",
                  )
                : !supportsTeams
                  ? t(
                      "mc.topbar.teamsUnavailable",
                      "Team management is not available in this browser session yet.",
                    )
                  : undefined
            }
          >
            {/* Not "Teams": in Calm the next button is "Team", the roster of agents. */}
            {t("mc.topbar.agentTeams", "Agent teams")}
          </button>
          <button className="mc-v2-icon-btn" onClick={onOpenAgents}>
            {agentsLabel}
          </button>
          <span className="mc-v2-clock">
            {currentTime.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          </span>
          <span
            className="mc-v2-online-dot"
            title={agentContext.getUiCopy("mcStatusOnline")}
          ></span>
        </div>
      </header>

      {unavailableBrowserWorkflows.length > 0 && (
        <p className="mc-v2-capability-notice" role="status">
          {unavailableBrowserWorkflows.join(", ")}{" "}
          {unavailableBrowserWorkflows.length === 1
            ? t(
                "mc.topbar.unavailableSingular",
                "is unavailable because this browser host does not expose the required services yet.",
              )
            : t(
                "mc.topbar.unavailablePlural",
                "are unavailable because this browser host does not expose the required services yet.",
              )}
        </p>
      )}

      {/* Tab Bar */}
      <nav className="mc-v2-tabbar">
        {TABS.map((tab) => {
          if (tab.requiresCompany && !selectedCompany) return null;
          return (
            <button
              key={tab.id}
              className={`mc-v2-tab ${activeTab === tab.id ? "active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {t(tab.labelKey, tab.label)}
            </button>
          );
        })}
      </nav>
    </>
  );
}
