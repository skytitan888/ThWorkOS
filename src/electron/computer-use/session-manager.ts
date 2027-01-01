/**
 * Single active computer-use session with minimal guards:
 * - one task owns computer use at a time (macOS has one cursor and one focus)
 * - other tasks wait their turn in order, for a bounded time, instead of failing
 * - Esc aborts the active session; Esc twice within one second also cancels the task
 * - no per-app approval, overlay, or isolation layer
 */

import type { BrowserWindow } from "electron";
import { EscapeKillSwitch, ESCAPE_KILL_WINDOW_MS } from "./escape-kill-switch";
import { ShortcutGuard } from "./shortcut-guard";
import { COMPUTER_USE_WAIT_MS } from "../../shared/computer-use-contract";

export type ComputerUseSessionEndReason = "completed" | "aborted" | "manual";

export type ComputerUseSessionEvent =
  | { type: "session_started"; taskId: string }
  | { type: "session_waiting"; taskId: string; holderTaskId: string }
  | {
      type: "session_ended";
      taskId: string;
      reason: ComputerUseSessionEndReason;
    };

/** Minimal daemon surface to avoid circular imports with AgentDaemon. */
export interface ComputerUseDaemonLike {
  requestApproval(
    taskId: string,
    approvalType: string,
    description: string,
    details: Record<string, unknown>,
    opts?: { allowAutoApprove?: boolean },
  ): Promise<boolean>;
  logEvent(taskId: string, eventType: string, payload: Record<string, unknown>): void;
  /** Present on AgentDaemon; optional so lightweight test doubles remain valid. */
  cancelTask?(taskId: string): Promise<void>;
}

export class ComputerUseSessionManager {
  private static instance: ComputerUseSessionManager | null = null;

  static getInstance(): ComputerUseSessionManager {
    if (!ComputerUseSessionManager.instance) {
      ComputerUseSessionManager.instance = new ComputerUseSessionManager();
    }
    return ComputerUseSessionManager.instance;
  }

  static resetForTesting(): void {
    const current = ComputerUseSessionManager.instance;
    if (current) {
      current.clearEscapeTimer();
      current.killSwitch.reset();
      current.escapeOwner = null;
      current.shortcutGuard.disable();
    }
    ComputerUseSessionManager.instance = null;
  }

  private activeTaskId: string | null = null;
  private daemon: ComputerUseDaemonLike | null = null;
  private readonly shortcutGuard = new ShortcutGuard();
  private aborted = false;
  private readonly killSwitch = new EscapeKillSwitch();
  private killTimer: ReturnType<typeof setTimeout> | null = null;
  private escapeOwner: { taskId: string; daemon: ComputerUseDaemonLike } | null = null;
  private mainWindowGetter: (() => BrowserWindow | null) | null = null;
  private notifyHandler: ((e: ComputerUseSessionEvent) => void) | null = null;
  private readonly endListeners = new Set<
    (taskId: string, reason: ComputerUseSessionEndReason) => void
  >();
  /** Tasks waiting for the computer, first come first served. */
  private waiters: Array<{
    taskId: string;
    daemon: ComputerUseDaemonLike;
    options: { background?: boolean };
    resolve: () => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }> = [];

  private constructor() {}

  setMainWindowGetter(getter: () => BrowserWindow | null): void {
    this.mainWindowGetter = getter;
  }

  setNotifyHandler(handler: ((e: ComputerUseSessionEvent) => void) | null): void {
    this.notifyHandler = handler;
  }

  /** Runs as soon as a session ends, before another task can take the computer. */
  onSessionEnded(
    listener: (taskId: string, reason: ComputerUseSessionEndReason) => void,
  ): () => void {
    this.endListeners.add(listener);
    return () => this.endListeners.delete(listener);
  }

  /** Lets the agent press Escape without that key stopping its own session. */
  async whileSendingEscape<T>(run: () => Promise<T>): Promise<T> {
    return await this.shortcutGuard.withoutEscape(run);
  }

  getActiveTaskId(): string | null {
    return this.activeTaskId;
  }

  getAppPermissionManagerOrNull(): null {
    return null;
  }

  isAborted(): boolean {
    return this.aborted;
  }

  acquire(
    taskId: string,
    daemon: ComputerUseDaemonLike,
    options: { background?: boolean } = {},
  ): void {
    if (this.activeTaskId && this.activeTaskId !== taskId) {
      throw new Error(
        "Computer use is already active for another task. Finish or cancel that task first.",
      );
    }

    if (this.activeTaskId) {
      return;
    }

    this.activeTaskId = taskId;
    this.daemon = daemon;
    this.aborted = false;
    this.clearEscapeTimer();
    this.killSwitch.reset();
    this.escapeOwner = options.background ? null : { taskId, daemon };
    if (options.background) this.shortcutGuard.disable();
    void (this.mainWindowGetter?.() ?? null);

    if (!options.background) {
      this.shortcutGuard.enable(() => {
        void this.handleEscapePress(taskId);
      });
    }

    daemon.logEvent(taskId, "computer_use_session_started", { mode: "helper_runtime" });
    this.emitNotify({ type: "session_started", taskId });
  }

  /**
   * Takes the computer for this task, waiting in line while another task has it. Rejects when
   * the wait runs out or the task ends while waiting.
   */
  async acquireOrWait(
    taskId: string,
    daemon: ComputerUseDaemonLike,
    options: { background?: boolean; waitMs?: number } = {},
  ): Promise<void> {
    if (!this.activeTaskId || this.activeTaskId === taskId) {
      this.acquire(taskId, daemon, options);
      return;
    }
    const holderTaskId = this.activeTaskId;
    const waitMs = Math.max(0, options.waitMs ?? COMPUTER_USE_WAIT_MS);
    daemon.logEvent(taskId, "computer_use_waiting", {
      holderTaskId,
      position: this.waiters.length + 1,
      waitMs,
    });
    this.emitNotify({ type: "session_waiting", taskId, holderTaskId });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.removeWaiter(taskId, timer);
        reject(
          new Error(
            `This computer is busy with another task. Waited ${Math.round(waitMs / 1000)} seconds; ` +
              "try again later, or work without the computer.",
          ),
        );
      }, waitMs);
      this.waiters.push({ taskId, daemon, options, resolve, reject, timer });
    });
  }

  /** Stops a task from waiting for the computer (it ended or was cancelled). */
  cancelWaiting(taskId: string): void {
    for (const waiter of this.waiters.filter((entry) => entry.taskId === taskId)) {
      this.removeWaiter(taskId, waiter.timer);
      waiter.reject(new Error("The task ended while waiting for the computer."));
    }
  }

  getWaitingTaskIds(): string[] {
    return this.waiters.map((waiter) => waiter.taskId);
  }

  private removeWaiter(taskId: string, timer: ReturnType<typeof setTimeout>): void {
    clearTimeout(timer);
    this.waiters = this.waiters.filter(
      (waiter) => !(waiter.taskId === taskId && waiter.timer === timer),
    );
  }

  /** Hands the computer to the next waiting task, so no other caller can take it in between. */
  private wakeNextWaiter(): void {
    while (!this.activeTaskId && this.waiters.length > 0) {
      const next = this.waiters.shift()!;
      clearTimeout(next.timer);
      try {
        this.acquire(next.taskId, next.daemon, next.options);
        next.resolve();
      } catch (error) {
        next.reject(error instanceof Error ? error : new Error(String(error)));
      }
    }
  }

  updateActionStatus(_label: string): void {}

  checkNotAborted(): void {
    if (this.aborted) {
      throw new Error("Computer use was stopped (Esc). Start a new action when ready.");
    }
  }

  async refreshIsolation(): Promise<void> {}

  async onAppPermissionGranted(): Promise<void> {}

  endSessionIfOwner(taskId: string, reason: ComputerUseSessionEndReason = "completed"): void {
    if (this.activeTaskId !== taskId) return;
    void this.cleanupInternal(taskId, reason);
  }

  private async handleEscapePress(taskId: string): Promise<void> {
    const owner = this.escapeOwner;
    if (!owner || owner.taskId !== taskId) return;

    if (!this.killSwitch.press(Date.now())) {
      // Preserve the existing single-Esc behavior: stop the current computer action now.
      await this.abortSession(taskId);
      return;
    }

    this.clearEscapeTimer();
    this.killSwitch.trigger();
    this.shortcutGuard.disable();
    owner.daemon.logEvent(taskId, "computer_use_killswitch_triggered", {
      reason: "escape_twice_within_1s",
    });

    // Reject tasks waiting for this computer so the stop cannot hand control to them.
    const waiting = this.waiters.splice(0);
    const taskIds = new Set<string>([taskId]);
    for (const waiter of waiting) {
      clearTimeout(waiter.timer);
      taskIds.add(waiter.taskId);
      waiter.reject(new Error("Computer use emergency stop cancelled the waiting task."));
    }

    await this.abortSession(taskId);
    await Promise.all(
      [...taskIds].map(async (id) => {
        try {
          await owner.daemon.cancelTask?.(id);
        } catch {
          // Cancellation is best-effort for already-finished tasks; never make the
          // emergency-stop handler reject into the global shortcut callback.
        }
      }),
    );
    this.escapeOwner = null;
  }

  private scheduleEscapeLinger(): void {
    this.clearEscapeTimer();
    this.killTimer = setTimeout(() => {
      this.killTimer = null;
      if (this.killSwitch.isStopped || !this.killSwitch.isArmed) return;
      this.killSwitch.reset();
      this.escapeOwner = null;
      this.shortcutGuard.disable();
      // No second press: restore normal queue handoff after the brief safety pause.
      this.wakeNextWaiter();
    }, ESCAPE_KILL_WINDOW_MS);
    this.killTimer.unref?.();
  }

  private clearEscapeTimer(): void {
    if (this.killTimer !== null) clearTimeout(this.killTimer);
    this.killTimer = null;
  }

  async abortSession(taskId: string): Promise<void> {
    if (this.activeTaskId !== taskId) return;
    this.aborted = true;
    this.daemon?.logEvent(taskId, "computer_use_session_aborted", { reason: "escape_or_manual" });
    await this.cleanupInternal(taskId, "aborted");
  }

  async endSessionManual(): Promise<void> {
    if (!this.activeTaskId) return;
    const taskId = this.activeTaskId;
    this.daemon?.logEvent(taskId, "computer_use_session_ended", { reason: "manual" });
    await this.cleanupInternal(taskId, "manual");
  }

  private emitNotify(event: ComputerUseSessionEvent): void {
    try {
      this.notifyHandler?.(event);
    } catch {
      // ignore renderer IPC failures
    }
  }

  private async cleanupInternal(
    taskId: string,
    reason: ComputerUseSessionEndReason,
  ): Promise<void> {
    if (this.activeTaskId !== taskId) return;

    const keepEscape =
      reason === "aborted" &&
      this.killSwitch.isArmed &&
      !this.killSwitch.isStopped &&
      this.escapeOwner?.taskId === taskId;
    this.shortcutGuard.disable({ keepEscape });

    this.activeTaskId = null;
    const daemon = this.daemon;
    this.daemon = null;
    for (const listener of this.endListeners) listener(taskId, reason);

    if (reason === "completed") {
      daemon?.logEvent(taskId, "computer_use_session_ended", { reason: "task_finished" });
    }

    this.emitNotify({ type: "session_ended", taskId, reason });
    // Keep blocking the aborted tool's post-await steps until a new session acquires.
    if (reason !== "aborted") this.aborted = false;
    if (keepEscape) {
      // Keep the original task as the second-press owner and hold the queue briefly.
      this.scheduleEscapeLinger();
    } else {
      this.clearEscapeTimer();
      this.escapeOwner = null;
      if (!this.killSwitch.isStopped) this.killSwitch.reset();
      this.wakeNextWaiter();
    }
  }
}
