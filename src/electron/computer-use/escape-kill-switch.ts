/**
 * Pure Esc-twice emergency-stop timing gate, ported from Freefall's KillSwitch.
 *
 * The first press only arms the window; a second press inside the window triggers once.
 * There is no OS input monitoring here: ShortcutGuard supplies the key events and the
 * session manager decides what to stop. Keeping this logic pure makes the timing and
 * boundary behavior testable without Electron.
 */
export const ESCAPE_KILL_WINDOW_MS = 1_000;

export class EscapeKillSwitch {
  private lastEscapeAt: number | null = null;
  private stopped = false;

  constructor(private readonly windowMs: number = ESCAPE_KILL_WINDOW_MS) {}

  /** Feed an Esc key-down at `atMs`; true when this press triggers the emergency stop. */
  press(atMs: number): boolean {
    if (this.stopped) return false;
    const previous = this.lastEscapeAt;
    if (previous !== null) {
      const delta = atMs - previous;
      if (delta >= 0 && delta <= this.windowMs) {
        this.trigger();
        this.lastEscapeAt = null;
        return true;
      }
    }
    this.lastEscapeAt = atMs;
    return false;
  }

  trigger(): void {
    this.stopped = true;
  }

  reset(): void {
    this.lastEscapeAt = null;
    this.stopped = false;
  }

  get isArmed(): boolean {
    return this.lastEscapeAt !== null && !this.stopped;
  }

  get isStopped(): boolean {
    return this.stopped;
  }
}
