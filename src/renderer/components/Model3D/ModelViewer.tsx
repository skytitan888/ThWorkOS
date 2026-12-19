import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, Box, Grid3x3, Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { createModelStage, type ModelStage, type ModelStats } from "./model-stage";
import { tr, useI18n } from "../../i18n";

export interface ModelFileSource {
  /** Workspace-relative or absolute path of a .glb / .gltf. */
  path: string;
  workspacePath?: string;
}

/** Clips beyond this many show in a menu instead of as chips. */
const MAX_CLIP_CHIPS = 4;

function copyToArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function formatCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 10_000) return `${Math.round(value / 1000)}k`;
  return value.toLocaleString();
}

function formatSize([x, y, z]: [number, number, number]): string {
  const largest = Math.max(x, y, z);
  const unit = largest < 1 ? { scale: 100, label: "cm" } : { scale: 1, label: "m" };
  const fmt = (value: number) => (value * unit.scale).toFixed(largest < 1 ? 0 : 2);
  return `${fmt(x)} × ${fmt(y)} × ${fmt(z)} ${unit.label}`;
}

export function describeStats(stats: ModelStats): string {
  const parts = [
    `${formatCount(stats.triangles)} ${tr("art.model.triangles", "triangles")}`,
    formatSize(stats.size),
  ];
  if (stats.clips.length) {
    parts.push(
      tr("art.model.animationCount", "{count} animation{s}", {
        count: stats.clips.length,
        s: stats.clips.length === 1 ? "" : "s",
      }),
    );
  }
  return parts.join(" · ");
}

function ToolButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`model-tool${pressed ? " is-on" : ""}`}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/**
 * Loads one model into a three.js stage that fills its frame, with a floating toolbar
 * for animation clips, auto-rotate, wireframe, grid and reset. The stage (and its WebGL
 * context) exists only while this is mounted.
 */
export function ModelViewer({
  source,
  autoRotate = false,
  showStats = true,
  className = "",
  onStats,
}: {
  source: ModelFileSource;
  autoRotate?: boolean;
  /** Show the triangle count and size in the corner (a card shows them in its title). */
  showStats?: boolean;
  className?: string;
  onStats?: (stats: ModelStats) => void;
}) {
  const { t } = useI18n();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<ModelStage | null>(null);
  const onStatsRef = useRef(onStats);
  onStatsRef.current = onStats;
  const [stats, setStats] = useState<ModelStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rotating, setRotating] = useState(autoRotate);
  const [wireframe, setWireframe] = useState(false);
  const [grid, setGrid] = useState(false);
  const [clip, setClip] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    const read = window.electronAPI.readModel3d;
    if (!host) return;
    if (!read) {
      setError(tr("art.model.desktopOnly", "3D models can be viewed in the desktop app."));
      return;
    }
    let cancelled = false;
    const stage = createModelStage(host);
    stageRef.current = stage;
    stage.setAutoRotate(autoRotate);
    setStats(null);
    setError(null);
    setClip(0);
    setPaused(false);
    read({ filePath: source.path, workspacePath: source.workspacePath })
      .then((file) => stage.load(copyToArrayBuffer(file.bytes)))
      .then((loaded) => {
        if (cancelled) return;
        setStats(loaded);
        onStatsRef.current?.(loaded);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        // IPC errors arrive wrapped: "Error invoking remote method 'model3d:read': Error: …"
        setError(message.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, ""));
      });
    return () => {
      cancelled = true;
      stage.dispose();
      stageRef.current = null;
    };
    // autoRotate is applied live below; a change must not reload the model.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source.path, source.workspacePath]);

  useEffect(() => stageRef.current?.setAutoRotate(rotating), [rotating]);
  useEffect(() => stageRef.current?.setWireframe(wireframe), [wireframe, stats]);
  useEffect(() => stageRef.current?.setGrid(grid), [grid]);

  const clips = stats?.clips ?? [];
  const playClip = (next: number) => {
    setClip(next);
    setPaused(false);
    stageRef.current?.playClip(next);
  };

  return (
    <div
      className={`model-viewer ${className}`.trim()}
      data-state={stats ? "ready" : error ? "error" : "loading"}
    >
      <div className="model-viewer-stage" ref={hostRef} />
      {!stats && !error && (
        <div className="model-viewer-status" role="status">
          <span className="model-spinner" aria-hidden="true" />
          <span>{t("art.model.loading", "Loading model")}</span>
        </div>
      )}
      {error && (
        <div className="model-viewer-status model-viewer-status-error" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}
      {stats && showStats && (
        <div
          className="model-viewer-stats"
          title={t(
            "art.model.statsTitle",
            "{vertices} vertices, {meshes} meshes, {materials} materials",
            {
              vertices: stats.vertices.toLocaleString(),
              meshes: stats.meshes,
              materials: stats.materials,
            },
          )}
        >
          {describeStats(stats)}
        </div>
      )}
      {stats && (
        <div
          className="model-viewer-dock"
          role="toolbar"
          aria-label={t("art.model.controls", "3D view controls")}
        >
          {clips.length > 0 && (
            <>
              {clips.length <= MAX_CLIP_CHIPS ? (
                <div
                  className="model-clip-chips"
                  role="radiogroup"
                  aria-label={t("art.model.animation", "Animation")}
                >
                  {clips.map((name, index) => (
                    <button
                      key={`${index}-${name}`}
                      type="button"
                      role="radio"
                      aria-checked={clip === index}
                      className={`model-clip-chip${clip === index ? " is-on" : ""}`}
                      onClick={() => playClip(index)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              ) : (
                <select
                  className="model-clip-select"
                  aria-label={t("art.model.animation", "Animation")}
                  value={clip}
                  onChange={(event) => playClip(Number(event.target.value))}
                >
                  {clips.map((name, index) => (
                    <option key={`${index}-${name}`} value={index}>
                      {name}
                    </option>
                  ))}
                </select>
              )}
              <ToolButton
                label={
                  paused
                    ? t("art.model.playAnimation", "Play animation")
                    : t("art.model.pauseAnimation", "Pause animation")
                }
                onClick={() => {
                  stageRef.current?.setPaused(!paused);
                  setPaused(!paused);
                }}
              >
                {paused ? <Play size={15} /> : <Pause size={15} />}
              </ToolButton>
              <span className="model-dock-divider" aria-hidden="true" />
            </>
          )}
          <ToolButton
            label={t("art.model.autoRotate", "Auto-rotate")}
            pressed={rotating}
            onClick={() => setRotating((on) => !on)}
          >
            <RotateCw size={15} />
          </ToolButton>
          <ToolButton
            label={t("art.model.wireframe", "Wireframe")}
            pressed={wireframe}
            onClick={() => setWireframe((on) => !on)}
          >
            <Box size={15} />
          </ToolButton>
          <ToolButton
            label={t("art.model.grid", "Grid")}
            pressed={grid}
            onClick={() => setGrid((on) => !on)}
          >
            <Grid3x3 size={15} />
          </ToolButton>
          <ToolButton
            label={t("art.model.resetView", "Reset view")}
            onClick={() => stageRef.current?.resetView()}
          >
            <RotateCcw size={15} />
          </ToolButton>
        </div>
      )}
    </div>
  );
}
