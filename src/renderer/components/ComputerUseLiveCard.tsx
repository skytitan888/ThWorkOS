import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Hand, Maximize2, Minus, Monitor, X } from "lucide-react";
import { useI18n } from "../i18n";
import type { ComputerViewFrame, ComputerViewState } from "../../shared/computer-view";
import { useComputerView } from "../hooks/useComputerView";
import { usePageVisible } from "../hooks/usePageVisible";
import { ModalDialog } from "./ModalDialog";
import "./computer-use-live-card.css";

const COLLAPSED_KEY = "computer-use-live-collapsed";
/** A frame older than this no longer counts as live. */
const LIVE_FRAME_MAX_AGE_MS = 4_000;
/** Windows it used before stay stacked behind the live one. */
const MAX_FRAMES_BEHIND = 2;

export interface StackedFrame {
  dataUrl: string;
  label?: string;
}

/** The windows to keep behind the live one when the task moves to another window. */
export function nextFramesBehind(
  behind: StackedFrame[],
  previous: ComputerViewFrame | undefined,
  next: ComputerViewFrame | undefined,
): StackedFrame[] {
  if (!previous || !next || previous.label === next.label) return behind;
  const left = { dataUrl: previous.dataUrl, label: previous.label };
  return [left, ...behind.filter((frame) => frame.label !== next.label)].slice(
    0,
    MAX_FRAMES_BEHIND,
  );
}

/** Shown while a task uses this computer: waiting for it, working on it, or paused for you. */
export function isComputerUseLiveActive(state: ComputerViewState | null): boolean {
  if (!state || state.surface !== "this_computer") return false;
  if (state.status === "waiting" || state.status === "held") return true;
  return state.status === "working" && Boolean(state.frame);
}
/** Freefall's cursor polygon, drawn at the last point this lane commanded. */
const GHOST_CURSOR_POINTS = "0,0 0,17 4,13 7,20 10,19 7,12 12,12";

/** Decorative ghost cursor pinned to a normalized (0..1) point on a live frame. */
export function GhostCursor({ cursor }: { cursor: { x: number; y: number } }) {
  return (
    <span
      className="computer-use-live-ghost-cursor"
      style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 12 20" width="12" height="20">
        <polygon points={GHOST_CURSOR_POINTS} fill="#ffffff" stroke="#1f2328" strokeWidth="1.2" />
      </svg>
    </span>
  );
}

/** Numbered badge overlay (opensky's "show numbers"): what the model pointed at, by number. */
export function NumberedLabels({
  labels,
}: {
  labels: { n: number; x: number; y: number; text?: string }[];
}) {
  return (
    <>
      {labels.map((label) => (
        <span
          key={label.n}
          className="computer-use-live-label"
          style={{ left: `${label.x * 100}%`, top: `${label.y * 100}%` }}
          title={label.text}
          aria-hidden="true"
        >
          <span className="computer-use-live-label-dot">{label.n}</span>
          {label.text ? <span className="computer-use-live-label-text">{label.text}</span> : null}
        </span>
      ))}
    </>
  );
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCollapsed(collapsed: boolean): void {
  try {
    if (collapsed) localStorage.setItem(COLLAPSED_KEY, "1");
    else localStorage.removeItem(COLLAPSED_KEY);
  } catch {
    // Unavailable storage just forgets the choice.
  }
}

export interface ComputerUseLiveCardViewProps {
  state: ComputerViewState;
  behind: StackedFrame[];
  live: boolean;
  enlarged: boolean;
  collapsed: boolean;
  busy: boolean;
  error: string | null;
  agentName: string;
  onEnlarge: (enlarged: boolean) => void;
  onCollapse: (collapsed: boolean) => void;
  onTakeOver: () => void;
  onHandBack: () => void;
}

/** What the agent is doing on this computer, live, at the top of the right sidebar. */
export function ComputerUseLiveCardView({
  state,
  behind,
  live,
  enlarged,
  collapsed,
  busy,
  error,
  agentName,
  onEnlarge,
  onCollapse,
  onTakeOver,
  onHandBack,
}: ComputerUseLiveCardViewProps) {
  const { t } = useI18n();
  const held = state.status === "held";
  const waiting = state.status === "waiting";
  const request = !held ? state.takeoverRequest : undefined;
  const frame = state.frame;
  const where = frame?.label || t("zl8.culive.thisComputer", "this computer");
  const tone = held || request ? "attention" : waiting ? "waiting" : live ? "live" : "quiet";
  const status = held
    ? t("zl8.culive.youControl", "You have control")
    : request
      ? t("zl8.culive.needsYou", "{agent} needs you", { agent: agentName })
      : waiting
        ? t("zl8.culive.waiting", "Waiting for this computer")
        : where;
  const dot = <span className={`computer-use-live-dot is-${tone}`} aria-hidden="true" />;
  const control = held ? (
    <button
      type="button"
      className="computer-use-live-text-button"
      onClick={onHandBack}
      disabled={busy}
    >
      {t("zl8.culive.handBack", "Hand back")}
    </button>
  ) : (
    <button
      type="button"
      className={`computer-use-live-icon-button${request ? " is-primary" : ""}`}
      onClick={onTakeOver}
      disabled={busy || waiting}
      title={t(
        "zl8.culive.takeOverTitle",
        "Take over: {agent} stops using this computer until you hand it back",
        {
          agent: agentName,
        },
      )}
      aria-label={t("zl8.culive.takeOver", "Take over")}
    >
      <Hand size={13} />
    </button>
  );

  if (collapsed) {
    return (
      <button
        type="button"
        className="computer-use-live-trigger"
        onClick={() => onCollapse(false)}
        title={t("zl8.culive.showTitle", "Show what {agent} is doing", { agent: agentName })}
      >
        {dot}
        <Monitor size={12} aria-hidden="true" />
        <span className="computer-use-live-trigger-text">{status}</span>
      </button>
    );
  }

  return (
    <section
      className={["computer-use-live", held && "is-held", frame && behind.length > 0 && "has-stack"]
        .filter(Boolean)
        .join(" ")}
      aria-label={t("zl8.culive.aria", "What {agent} is doing on this computer", {
        agent: agentName,
      })}
    >
      <div className="computer-use-live-bar">
        {dot}
        <span className="computer-use-live-status" title={frame?.label || status}>
          {status}
        </span>
        <div className="computer-use-live-actions">
          {control}
          {frame ? (
            <button
              type="button"
              className="computer-use-live-icon-button"
              onClick={() => onEnlarge(true)}
              title={t("zl8.culive.makeLarger", "Make larger")}
              aria-label={t("zl8.culive.makeLargerAria", "Make larger")}
            >
              <Maximize2 size={13} />
            </button>
          ) : null}
          <button
            type="button"
            className="computer-use-live-icon-button"
            onClick={() => onCollapse(true)}
            title={t("zl8.culive.minimize", "Minimize")}
            aria-label={t("zl8.culive.minimizeAria", "Minimize")}
          >
            <Minus size={13} />
          </button>
        </div>
      </div>
      {frame ? (
        <div className="computer-use-live-stage">
          {behind.map((each, index) => (
            <img
              key={`${each.label ?? ""}-${index}`}
              className={`computer-use-live-behind is-${index + 1}`}
              src={each.dataUrl}
              alt=""
              aria-hidden="true"
            />
          ))}
          <button
            type="button"
            className="computer-use-live-screen"
            onClick={() => onEnlarge(true)}
            title={t("zl8.culive.makeLarger", "Make larger")}
          >
            <img
              src={frame.dataUrl}
              alt={t("zl8.culive.liveViewAlt", "Live view of {where}", { where })}
            />
            {frame.cursor ? <GhostCursor cursor={frame.cursor} /> : null}
            {frame.labels && frame.labels.length > 0 ? (
              <NumberedLabels labels={frame.labels} />
            ) : null}
          </button>
        </div>
      ) : null}
      {request ? <p className="computer-use-live-note">{request.reason}</p> : null}
      {error ? (
        <p className="computer-use-live-note" role="status">
          {error}
        </p>
      ) : null}
      {enlarged && frame
        ? createPortal(
            <ModalDialog
              className="computer-use-live-overlay"
              aria-label={t("zl8.culive.liveViewAria", "Live view of {where}", { where })}
              onClose={() => onEnlarge(false)}
              onClick={(event) => {
                if (event.target === event.currentTarget) onEnlarge(false);
              }}
            >
              <div className="computer-use-live-overlay-panel">
                <div className="computer-use-live-bar">
                  {dot}
                  <span className="computer-use-live-status" title={frame.label || status}>
                    {status}
                  </span>
                  <div className="computer-use-live-actions">
                    {control}
                    <button
                      type="button"
                      className="computer-use-live-icon-button"
                      onClick={() => onEnlarge(false)}
                      title={t("zl8.culive.close", "Close")}
                      aria-label={t("zl8.culive.closeAria", "Close")}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
                <div className="computer-use-live-overlay-stage">
                  <img
                    className="computer-use-live-overlay-image"
                    src={frame.dataUrl}
                    alt={t("zl8.culive.liveViewAlt", "Live view of {where}", { where })}
                  />
                  {frame.cursor ? <GhostCursor cursor={frame.cursor} /> : null}
                  {frame.labels && frame.labels.length > 0 ? (
                    <NumberedLabels labels={frame.labels} />
                  ) : null}
                </div>
              </div>
            </ModalDialog>,
            document.body,
          )
        : null}
    </section>
  );
}

/**
 * While a task works in an app on this computer in the background, the window it controls
 * stays visible, live, at the top of the right sidebar.
 */
export function ComputerUseLiveCard({ taskId, agentName }: { taskId: string; agentName: string }) {
  const visible = usePageVisible();
  const { state, busy, error, takeOver, handBack } = useComputerView(taskId, visible);
  const [enlarged, setEnlarged] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [behind, setBehind] = useState<StackedFrame[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const lastFrame = useRef<ComputerViewFrame | undefined>(undefined);
  const active = isComputerUseLiveActive(state);
  const frame = state?.frame;

  useEffect(() => {
    setBehind([]);
    setEnlarged(false);
    lastFrame.current = undefined;
  }, [taskId]);

  useEffect(() => {
    if (!frame) return;
    const previous = lastFrame.current;
    lastFrame.current = frame;
    setBehind((current) => nextFramesBehind(current, previous, frame));
  }, [frame]);

  // Ticks only while it shows a working task, so a stalled frame stops reading as live.
  useEffect(() => {
    if (!active || state?.status !== "working") return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [active, state?.status]);

  if (!state || !active) return null;
  const live =
    state.status === "working" && Boolean(frame && now - frame.capturedAt < LIVE_FRAME_MAX_AGE_MS);

  return (
    <ComputerUseLiveCardView
      state={state}
      behind={behind}
      live={live}
      enlarged={enlarged}
      collapsed={collapsed}
      busy={busy}
      error={error}
      agentName={agentName}
      onEnlarge={setEnlarged}
      onCollapse={(next) => {
        setCollapsed(next);
        writeCollapsed(next);
      }}
      onTakeOver={() => void takeOver()}
      onHandBack={() => void handBack()}
    />
  );
}
