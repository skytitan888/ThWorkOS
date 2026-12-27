import { useState } from "react";
import { Circle, Hand, Monitor } from "lucide-react";
import { BOT_WORKS_ON_OPTIONS, type BotWorksOn } from "../../shared/bot-computer";
import { describeComputerViewStatus } from "../../shared/computer-view";
import { useComputerView } from "../hooks/useComputerView";
import { formatFileSize, useBotDesktopFiles } from "../hooks/useBotDesktopFiles";
import { formatTaughtTaskLength, useTaughtTasks } from "../hooks/useTaughtTasks";
import { hasHostMethod, isBrowserHost } from "../host/browser-capabilities";
import { TAUGHT_TASK_NAME_MAX_LENGTH } from "../../shared/bot-computer";
import { useI18n } from "../i18n";

export interface BotComputerSectionProps {
  taskId: string;
  botName: string;
  worksOn: BotWorksOn;
  /** The SSH host its own desktop runs on, if not this computer. */
  desktopHost?: string;
  /** The shared desktop it uses with other bots, if any. */
  desktopGroup?: string;
}

/** Where the bot works, a live view of what it is doing there, and take-over. */
export function BotComputerSection({
  taskId,
  botName,
  worksOn,
  desktopHost,
  desktopGroup,
}: BotComputerSectionProps) {
  const { t } = useI18n();
  const off = worksOn === "off";
  const ownDesktop = worksOn === "own_desktop";
  const { state, busy, error, takeOver, handBack, openDesktop, stopDesktop } = useComputerView(
    taskId,
    !off,
  );
  const worksOnLabel = BOT_WORKS_ON_OPTIONS.find((option) => option.value === worksOn)?.label;
  const environment = state?.environment;
  const held = state?.status === "held";
  const request = !held ? state?.takeoverRequest : undefined;
  const frame = state?.frame;
  // Its work folder: refreshed with each new still, since that is when it may have changed.
  const { files, reveal } = useBotDesktopFiles(
    taskId,
    ownDesktop && !environment,
    frame?.capturedAt,
  );
  // Teach a task: you record doing it once on its desktop; the bot can replay it later.
  const teaching = useTaughtTasks(taskId, ownDesktop && !environment);
  const [taskName, setTaskName] = useState("");
  // It may still be running after the bot's turn ends (it stops after an hour without use).
  const desktopRunning = state?.surface === "own_desktop";

  // On its own desktop, taking over opens the desktop for you to use; handing back makes the
  // open view read-only again.
  const takeOverNow = async () => {
    await takeOver();
    if (ownDesktop) await openDesktop();
  };
  const handBackNow = async () => {
    await handBack();
    // In a browser the open view is a dialog that follows control by itself.
    if (ownDesktop && !isBrowserHost()) await openDesktop();
  };

  return (
    <section
      className="bot-details-section bot-computer"
      aria-label={t("zl7.botcomputer.computer", "Computer")}
    >
      <h3 className="bot-details-section-heading">
        <Monitor size={13} />
        <span>{t("zl7.botcomputer.computer", "Computer")}</span>
      </h3>
      <div className="bot-computer-summary">
        <span>
          {t("zl7.botcomputer.worksOn", "Works on {label}", {
            label: worksOnLabel ?? t("zl7.botcomputer.auto", "Auto"),
          })}
          {worksOn === "own_desktop" && desktopGroup
            ? t("zl7.botcomputer.shared", " (shared: {group})", { group: desktopGroup })
            : ""}
          {worksOn === "own_desktop" && desktopHost
            ? t("zl7.botcomputer.host", " on {host}", { host: desktopHost })
            : ""}
        </span>
        {!off ? (
          <span className={`bot-details-status${held || request ? " busy" : ""}`}>
            {describeComputerViewStatus(state)}
          </span>
        ) : null}
      </div>

      {environment ? (
        <p className="bot-computer-note" role="status">
          {environment.backend === "cua"
            ? "Cua Space"
            : t("zl7.botcomputer.envDedicated", "Dedicated Linux computer")}{" "}
          ·{" "}
          {environment.lifetime === "task"
            ? t("zl7.botcomputer.lifetimeTask", "Fresh for this task")
            : t("zl7.botcomputer.lifetimeBot", "Kept for this bot")}{" "}
          {environment.state}
          {environment.error ? ` — ${environment.error}` : ""}
        </p>
      ) : null}
      {request ? (
        <div className="bot-computer-request" role="status">
          <strong>{t("zl7.botcomputer.needsYou", "{botName} needs you", { botName })}</strong>
          <span>{request.reason}</span>
        </div>
      ) : null}

      {held ? (
        <p className="bot-computer-note">
          {t(
            "zl7.botcomputer.heldNote",
            "{botName} won't use the computer or browser until you hand it back.",
            { botName },
          )}
        </p>
      ) : null}

      {frame && !held ? (
        <figure className="bot-computer-frame">
          <img
            src={frame.dataUrl}
            alt={frame.label || t("zl7.botcomputer.seesAlt", "What the bot sees")}
          />
          {frame.label ? <figcaption title={frame.label}>{frame.label}</figcaption> : null}
        </figure>
      ) : null}

      {!off ? (
        <div className="bot-computer-actions">
          {held ? (
            <button
              type="button"
              className="bot-computer-button"
              onClick={() => void handBackNow()}
              disabled={busy || teaching.recording}
              title={
                teaching.recording
                  ? t("zl7.botcomputer.saveFirst", "Save or discard the recording first")
                  : undefined
              }
            >
              {t("zl7.botcomputer.handBack", "Hand back")}
            </button>
          ) : (
            <button
              type="button"
              className={`bot-computer-button${request ? " primary" : ""}`}
              onClick={() => void takeOverNow()}
              disabled={busy}
            >
              <Hand size={13} />
              {t("zl7.botcomputer.takeOver", "Take over")}
            </button>
          )}
          {ownDesktop ? (
            <button
              type="button"
              className="bot-computer-button"
              onClick={() => void openDesktop()}
              disabled={busy}
            >
              {t("zl7.botcomputer.openDesktop", "Open desktop")}
            </button>
          ) : null}
          {ownDesktop && !environment && held && !teaching.recording ? (
            <button
              type="button"
              className="bot-computer-button"
              onClick={() => void teaching.startRecording()}
              disabled={busy || teaching.busy}
            >
              <Circle size={11} />
              {t("zl7.botcomputer.recordTask", "Record a task")}
            </button>
          ) : null}
          {ownDesktop && !environment && desktopRunning && !held ? (
            <button
              type="button"
              className="bot-computer-button"
              onClick={() => void stopDesktop()}
              disabled={busy}
            >
              {t("zl7.botcomputer.stopDesktop", "Stop desktop")}
            </button>
          ) : null}
        </div>
      ) : null}
      {teaching.recording ? (
        <form
          className="bot-computer-recording"
          onSubmit={(event) => {
            event.preventDefault();
            if (taskName.trim()) {
              void teaching.finishRecording(taskName.trim()).then(() => setTaskName(""));
            }
          }}
        >
          <strong>{t("zl7.botcomputer.recording", "Recording")}</strong>
          <span>
            {t(
              "zl7.botcomputer.recordHint",
              "Do the task once on {botName}\u2019s desktop. Everything you type is recorded, so don't type passwords.",
              { botName },
            )}
          </span>
          <input
            type="text"
            value={taskName}
            maxLength={TAUGHT_TASK_NAME_MAX_LENGTH}
            placeholder={t(
              "zl7.botcomputer.taskPlaceholder",
              "Name this task, like Download the invoice",
            )}
            aria-label={t("zl7.botcomputer.taskNameAria", "Task name")}
            onChange={(event) => setTaskName(event.target.value)}
          />
          <div className="bot-computer-actions">
            <button
              type="submit"
              className="bot-computer-button primary"
              disabled={teaching.busy || !taskName.trim()}
            >
              {t("zl7.botcomputer.stopSave", "Stop and save")}
            </button>
            <button
              type="button"
              className="bot-computer-button"
              disabled={teaching.busy}
              onClick={() => void teaching.finishRecording(null).then(() => setTaskName(""))}
            >
              {t("zl7.botcomputer.discard", "Discard")}
            </button>
          </div>
        </form>
      ) : null}
      {ownDesktop && teaching.tasks.length > 0 ? (
        <div className="bot-computer-files">
          <span className="bot-computer-files-heading">
            {t("zl7.botcomputer.taughtHeading", "Taught tasks")}
          </span>
          <ul>
            {teaching.tasks.map((task) => (
              <li key={task.id}>
                <span className="bot-computer-file-name" title={task.name}>
                  {task.name}
                </span>
                <span className="bot-computer-file-size">
                  {formatTaughtTaskLength(task.durationMs)}
                </span>
                <button
                  type="button"
                  className="bot-details-link"
                  disabled={teaching.busy}
                  onClick={() => void teaching.deleteTask(task.id)}
                >
                  {t("zl7.botcomputer.delete", "Delete")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {ownDesktop && files.length > 0 ? (
        <div className="bot-computer-files">
          <span className="bot-computer-files-heading">
            {t("zl7.botcomputer.filesHeading", "Files on its desktop")}
          </span>
          <ul>
            {files.slice(0, 6).map((file) => (
              <li key={file.path}>
                <span className="bot-computer-file-name" title={`~/work/${file.path}`}>
                  {file.path}
                </span>
                <span className="bot-computer-file-size">{formatFileSize(file.size)}</span>
                {!desktopHost && hasHostMethod("revealBotDesktopFile") ? (
                  <button
                    type="button"
                    className="bot-details-link"
                    onClick={() => reveal(file.path)}
                  >
                    {t("zl7.botcomputer.show", "Show")}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {error || teaching.error ? (
        <p className="bot-computer-error">{error ?? teaching.error}</p>
      ) : null}
    </section>
  );
}
