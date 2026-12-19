import { tr } from "../../i18n";
import { useEffect, useState } from "react";
import {
  ArrowUpLeftIcon,
  ArrowUpRightIcon,
  ChartBarIcon,
  ChatCircleTextIcon,
  ClockCounterClockwiseIcon,
  FileTextIcon,
  FolderOpenIcon,
  PauseCircleIcon,
  PlayCircleIcon,
  ShieldCheckIcon,
} from "@phosphor-icons/react";
import {
  formatHomeSessionTime,
  type HomeSessions,
  type HomeSessionSummary,
  type HomeWorkRow,
} from "../../utils/home-sessions";
import { formatHomeDate, homeGreeting } from "../../utils/home-today";
import "./work-home.css";

export function HomeHeading({ name, returning }: { name?: string; returning: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <header className="work-home-heading">
      <span className="work-home-mark" aria-hidden="true" />
      <div>
        <p>{formatHomeDate(now)}</p>
        <h1>
          {returning || name?.trim()
            ? homeGreeting(now, name)
            : tr("zl11.workhome.workOnQuestion", "What would you like to work on?")}
        </h1>
      </div>
    </header>
  );
}

// These starters are stable and editable. None requires a connection or starts a task.
const starters = [
  {
    icon: ChartBarIcon,
    get title() {
      return tr("zl11.workhome.analyzeSpreadsheet", "Analyze a spreadsheet");
    },
    get detail() {
      return tr(
        "zl11.workhome.analyzeSpreadsheetDetail",
        "Find changes and explain what drove them",
      );
    },
    get prompt() {
      return tr(
        "zl11.workhome.analyzeSpreadsheetPrompt",
        "Compare the periods in the attached spreadsheet. Check the totals, explain the biggest changes and make a chart I can share.",
      );
    },
  },
  {
    icon: FileTextIcon,
    get title() {
      return tr("zl11.workhome.writeBrief", "Write a brief");
    },
    get detail() {
      return tr("zl11.workhome.writeBriefDetail", "Turn rough notes into a decision");
    },
    get prompt() {
      return tr(
        "zl11.workhome.writeBriefPrompt",
        "Turn my notes into a one-page brief. Lead with the decision, compare the options and flag any missing evidence.\n\n",
      );
    },
  },
  {
    icon: FolderOpenIcon,
    get title() {
      return tr("zl11.workhome.organizeFolder", "Organize a folder");
    },
    get detail() {
      return tr("zl11.workhome.organizeFolderDetail", "Review a plan before anything moves");
    },
    get prompt() {
      return tr(
        "zl11.workhome.organizeFolderPrompt",
        "Look through this folder and suggest a clearer structure. Show me which files you would move or rename and wait for my approval before making changes.",
      );
    },
  },
];

function WorkRow({
  row,
  onOpen,
  now,
}: {
  row: HomeWorkRow | HomeSessionSummary;
  onOpen: (taskId: string) => void;
  now: number;
}) {
  const recent = "state" in row ? row : null;
  const Icon = recent
    ? recent.state === "active"
      ? PlayCircleIcon
      : recent.file
        ? FileTextIcon
        : ClockCounterClockwiseIcon
    : row.attention === "Approval needed"
      ? ShieldCheckIcon
      : row.attention === "Response needed"
        ? ChatCircleTextIcon
        : PauseCircleIcon;
  const label =
    recent?.state === "finished"
      ? (recent.file ?? recent.folder)
      : (recent?.label ?? row.attention);
  const description = [row.title, recent?.folder, recent?.file, recent?.label ?? row.attention]
    .filter(Boolean)
    .join(" · ");
  return (
    <button
      type="button"
      className="work-home-row"
      data-state={recent?.state ?? "waiting"}
      onClick={() => onOpen(row.id)}
      title={tr("zl11.workhome.openSession", "Open session · {description}", { description })}
      aria-label={tr("zl11.workhome.openSession", "Open session · {description}", { description })}
    >
      <Icon aria-hidden="true" size={19} />
      <span className="work-home-title">{row.title}</span>
      <span className="work-home-state">{label}</span>
      <span className="work-home-time">{formatHomeSessionTime(row.updatedAt, now)}</span>
      <ArrowUpRightIcon aria-hidden="true" size={15} className="work-home-open" />
    </button>
  );
}

export function HomeWork({
  sessions,
  onOpen,
  onExamples,
  onDraft,
  hasToday,
  hasDraft,
}: {
  sessions: HomeSessions;
  onOpen: (taskId: string) => void;
  onExamples: () => void;
  onDraft: (prompt: string) => void;
  /** Calm already has detailed decision cards and a list of handled work. */
  hasToday: boolean;
  hasDraft: boolean;
}) {
  const [now, setNow] = useState(Date.now);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const waiting = hasToday ? [] : sessions.needsYou;
  const recent = sessions.recent;
  const empty = !hasToday && !waiting.length && !recent.length;
  const examples = (
    <button type="button" className="work-home-link" onClick={onExamples}>
      {tr("zl11.workhome.browseExamples", "Browse examples")}
    </button>
  );
  return (
    <div className="work-home-activity">
      {waiting.length > 0 && (
        <section aria-label={tr("zl11.workhome.needsYou", "Needs you")}>
          <div className="work-home-section">
            <h2>{tr("zl11.workhome.needsYou", "Needs you")}</h2>
            {waiting.length > 2 && (
              <button
                type="button"
                className="work-home-link"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded
                  ? tr("zl11.workhome.showFewer", "Show fewer")
                  : tr("zl11.workhome.showMore", "Show more")}
              </button>
            )}
            {!recent.length && waiting.length <= 2 && examples}
          </div>
          {waiting.slice(0, expanded ? undefined : 2).map((row) => (
            <WorkRow key={row.id} row={row} onOpen={onOpen} now={now} />
          ))}
        </section>
      )}
      {recent.length > 0 && (
        <section aria-label={tr("zl11.workhome.recentWork", "Recent work")}>
          <div className="work-home-section">
            <h2>{tr("zl11.workhome.recentWork", "Recent work")}</h2>
            {examples}
          </div>
          {recent.map((row) => (
            <WorkRow key={row.id} row={row} onOpen={onOpen} now={now} />
          ))}
        </section>
      )}
      {!recent.length && (hasToday || waiting.length > 2 || (empty && hasDraft)) && examples}
      {empty && !hasDraft && (
        <section aria-label={tr("zl11.workhome.startWithDraft", "Start with a draft")}>
          <div className="work-home-section">
            <h2>{tr("zl11.workhome.startWithDraft", "Start with a draft")}</h2>
            {examples}
          </div>
          {starters.map(({ icon: Icon, title, detail, prompt }) => (
            <button
              type="button"
              key={title}
              className="work-home-row work-home-starter"
              onClick={() => onDraft(prompt)}
              title={prompt}
            >
              <Icon size={20} aria-hidden="true" />
              <span className="work-home-title">{title}</span>
              <span className="work-home-detail">{detail}</span>
              <ArrowUpLeftIcon aria-hidden="true" size={16} />
            </button>
          ))}
        </section>
      )}
    </div>
  );
}
