import { Camera, Globe2, MapPin, Mic, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { tr, useI18n } from "../../i18n";

export type BrowserPermissionPromptRequest = {
  requestId: string;
  tabId: string;
  origin: string;
  permissions: string[];
  externalUrl?: string;
};

export type BrowserPermissionChoice = "allow-once" | "allow-always" | "block" | "dismiss";

/** How often open prompts are checked against the main process while any are shown. */
export const PERMISSION_PROMPT_SYNC_MS = 5_000;

/**
 * Prompts still worth showing: the ones the main process is still waiting on
 * (it drops them on its timeout or when the page's process goes away), minus
 * those already answered here and those of tabs that no longer exist.
 */
export function livePermissionRequests<T extends BrowserPermissionPromptRequest>(
  pending: readonly T[],
  answeredRequestIds: ReadonlySet<string>,
  tabIds: ReadonlySet<string>,
): T[] {
  return pending.filter(
    (request) => !answeredRequestIds.has(request.requestId) && tabIds.has(request.tabId),
  );
}

const PERMISSION_ICONS: Record<string, LucideIcon> = {
  camera: Camera,
  microphone: Mic,
  geolocation: MapPin,
};

function permissionLabel(permission: string): string {
  switch (permission) {
    case "camera":
      return tr("zl8.permissionprompt.camera", "use your camera");
    case "microphone":
      return tr("zl8.permissionprompt.microphone", "use your microphone");
    case "geolocation":
      return tr("zl8.permissionprompt.geolocation", "know your location");
    case "notifications":
      return tr("zl8.permissionprompt.notifications", "show notifications");
    case "clipboard-read":
      return tr(
        "zl8.permissionprompt.clipboardRead",
        "see text and images copied to the clipboard",
      );
    case "midi":
      return tr("zl8.permissionprompt.midi", "use your MIDI devices");
    case "midiSysex":
      return tr("zl8.permissionprompt.midiSysex", "control and reprogram your MIDI devices");
    case "hid":
      return tr("zl8.permissionprompt.hid", "connect to HID devices");
    case "serial":
      return tr("zl8.permissionprompt.serial", "connect to serial ports");
    case "usb":
      return tr("zl8.permissionprompt.usb", "connect to USB devices");
    case "pointerLock":
      return tr("zl8.permissionprompt.pointerLock", "lock and use your mouse pointer");
    case "keyboardLock":
      return tr("zl8.permissionprompt.keyboardLock", "capture your keyboard");
    case "openExternal":
      return tr("zl8.permissionprompt.openExternal", "open an external application");
    case "fileSystem":
      return tr("zl8.permissionprompt.fileSystem", "edit files on your device");
    default:
      return permission;
  }
}

function describePermissionRequest(permissions: string[]): string {
  const labels = permissions.map((permission) => permissionLabel(permission));
  if (labels.length <= 1)
    return labels[0] || tr("zl8.permissionprompt.devicePermission", "use a device permission");
  return `${labels.slice(0, -1).join(", ")} ${tr(
    "zl8.permissionprompt.andJoin",
    "and",
  )} ${labels[labels.length - 1]}`;
}

function originLabel(origin: string): string {
  try {
    return new URL(origin).host || origin;
  } catch {
    return origin;
  }
}

/** Site permission prompt docked at the top of the tab that asked. */
export function PermissionPrompt({
  request,
  onRespond,
  docked = false,
}: {
  request: BrowserPermissionPromptRequest;
  onRespond: (requestId: string, choice: BrowserPermissionChoice) => void;
  /** Native tab engine: shown in the strip above the page instead of floating over it. */
  docked?: boolean;
}) {
  const { t } = useI18n();
  const Icon = PERMISSION_ICONS[request.permissions[0]] || Globe2;
  return (
    <div
      className={`browser-workbench-permission ${docked ? "is-docked" : ""}`}
      role="dialog"
      aria-label={t("zl8.permissionprompt.aria", "Site permission request")}
    >
      <Icon className="browser-workbench-permission-icon" size={16} aria-hidden="true" />
      <div className="browser-workbench-permission-text">
        <strong>{originLabel(request.origin)}</strong>{" "}
        {t("zl8.permissionprompt.wantsTo", "wants to")}{" "}
        {describePermissionRequest(request.permissions)}
        {request.externalUrl ? (
          <span className="browser-workbench-permission-detail" title={request.externalUrl}>
            {request.externalUrl}
          </span>
        ) : null}
      </div>
      <div className="browser-workbench-permission-actions">
        <button type="button" onClick={() => onRespond(request.requestId, "block")}>
          {t("zl8.permissionprompt.never", "Never allow")}
        </button>
        <button type="button" onClick={() => onRespond(request.requestId, "allow-once")}>
          {t("zl8.permissionprompt.allowOnce", "Allow this time")}
        </button>
        <button
          type="button"
          className="is-primary"
          onClick={() => onRespond(request.requestId, "allow-always")}
        >
          {t("zl8.permissionprompt.allowAlways", "Always allow")}
        </button>
      </div>
      <button
        type="button"
        className="browser-workbench-permission-close"
        aria-label={t("zl8.permissionprompt.dismiss", "Dismiss permission request")}
        onClick={() => onRespond(request.requestId, "dismiss")}
      >
        <X size={13} aria-hidden="true" />
      </button>
    </div>
  );
}
