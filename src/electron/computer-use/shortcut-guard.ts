import { createRequire } from "node:module";
/**
 * ShortcutGuard — blocks dangerous system shortcuts during CUA sessions.
 *
 * Registers Electron globalShortcut intercepts for key combos that could
 * disrupt a computer use session. The guard is enabled when the CUA session
 * starts and disabled when the session ends.
 *
 * Escape can briefly outlive a session: after the first press aborts the
 * computer action, the session manager keeps it registered for the second
 * press that cancels the whole task. During that linger window the other
 * intercepted shortcuts are released.
 *
 * Limitation: Electron's globalShortcut cannot intercept all macOS system
 * shortcuts (e.g. Cmd+Tab, Cmd+Space are handled by the OS before Electron
 * sees them). For those, the ComputerUseTools blocklist in keypress
 * provides a secondary safety net.
 */

import type { GlobalShortcut } from "electron";

function getGlobalShortcut(): GlobalShortcut | null {
  try {
    const electron = createRequire(__filename)("electron") as { globalShortcut?: GlobalShortcut };
    return electron.globalShortcut ?? null;
  } catch {
    return null;
  }
}

/**
 * Accelerators that Electron *can* register on macOS.
 * Cmd+Tab and Cmd+Space are OS-level and cannot be intercepted.
 */
const INTERCEPTABLE_SHORTCUTS = [
  "CommandOrControl+Q", // Quit foreground app
  "CommandOrControl+H", // Hide foreground app
  "CommandOrControl+M", // Minimize
  "CommandOrControl+W", // Close window
  "CommandOrControl+Option+Escape", // Force Quit dialog
];

export interface DisableShortcutGuardOptions {
  /** Keep only Escape registered so a second press can trigger the task killswitch. */
  keepEscape?: boolean;
}

export class ShortcutGuard {
  private registeredAccelerators: string[] = [];
  private _active = false;
  private escapeRegistered = false;
  private onEscapePress: (() => void) | null = null;

  get isActive(): boolean {
    return this._active;
  }

  /**
   * Start intercepting dangerous shortcuts. Calling enable again while only the
   * Escape killswitch listener lingers upgrades it back to the full session guard.
   * @param onEscape - Called when Escape is pressed (abort computer use / emergency stop).
   */
  enable(onEscape?: () => void): void {
    this._active = true;
    this.onEscapePress = onEscape ?? null;
    const globalShortcut = getGlobalShortcut();
    if (!globalShortcut) return;

    for (const accelerator of INTERCEPTABLE_SHORTCUTS) {
      if (this.registeredAccelerators.includes(accelerator)) continue;
      try {
        const registered = globalShortcut.register(accelerator, () => {
          // Intentionally swallowed — prevents accidental app actions during CUA
        });
        if (registered) {
          this.registeredAccelerators.push(accelerator);
        }
      } catch {
        // Some accelerators may not be registerable on certain OS versions — skip
      }
    }

    if (this.onEscapePress && !this.escapeRegistered) {
      try {
        const ok = globalShortcut.register("Escape", () => {
          this.onEscapePress?.();
        });
        if (ok) {
          this.escapeRegistered = true;
          this.registeredAccelerators.push("Escape");
        }
      } catch {
        // Escape may fail to register if another app reserved it
      }
    }
  }

  /**
   * Stop intercepting shortcuts and restore normal behavior.
   * With `keepEscape`, release the dangerous shortcuts but leave Escape active
   * for the short second-press window.
   */
  disable(options: DisableShortcutGuardOptions = {}): void {
    if (!this._active) return;
    const keepEscape = options.keepEscape === true && this.escapeRegistered;
    const globalShortcut = getGlobalShortcut();

    if (globalShortcut) {
      for (const accelerator of this.registeredAccelerators) {
        if (keepEscape && accelerator === "Escape") continue;
        try {
          globalShortcut.unregister(accelerator);
        } catch {
          // Best-effort cleanup
        }
      }
    }

    if (keepEscape) {
      this.registeredAccelerators = ["Escape"];
      return;
    }

    this._active = false;
    this.onEscapePress = null;
    this.escapeRegistered = false;
    this.registeredAccelerators = [];
  }
}
