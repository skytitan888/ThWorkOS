import { useEffect, useState } from "react";
import { useI18n } from "../renderer/i18n";
import { pwaPushStatus, pwaPushSubscribe, pwaPushUnsubscribe } from "./pwa-push";

/**
 * Compact push-notification toggle for the PWA companion, anchored bottom-left.
 * Renders nothing when the host offers no VAPID key or the browser lacks Web
 * Push. The subscribed state survives per origin via the localStorage flag
 * in pwa-push.
 */
export function PwaPushToggle(props: { publicKey?: string; csrfToken?: string }) {
  const { t } = useI18n();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!props.publicKey) return;
    const status = pwaPushStatus();
    if (!status.supported) return;
    setVisible(true);
    setEnabled(status.subscribed || status.permission === "granted");
  }, [props.publicKey]);

  if (!props.publicKey || !props.csrfToken || !visible) return null;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (enabled) {
        await pwaPushUnsubscribe(props.csrfToken);
        setEnabled(false);
      } else {
        const ok = await pwaPushSubscribe(props.publicKey, props.csrfToken);
        setEnabled(ok);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={`pwa-push-chip${enabled ? " pwa-push-chip-on" : ""}`}
      disabled={busy}
      onClick={() => void toggle()}
      aria-pressed={enabled}
      aria-label={
        enabled
          ? t("settingsx.webaccess.pwaNotifyOn", "Notifications are on")
          : t("settingsx.webaccess.pwaNotify", "Enable notifications")
      }
      title={t(
        "settingsx.webaccess.pwaNotifyDesc",
        "Get reminded on this device when tasks finish, approvals are requested or schedules fire.",
      )}
    >
      <span aria-hidden="true">{enabled ? "\u{1F514}" : "\u{1F514}\u{FE0E}"}</span>
      <span>
        {enabled
          ? t("settingsx.webaccess.pwaNotifyOn", "Notifications on")
          : t("settingsx.webaccess.pwaNotify", "Enable notifications")}
      </span>
    </button>
  );
}

/** Banner shown over the workbench while the device itself has no network. */
export function PwaOfflineBanner() {
  const { t } = useI18n();
  const [offline, setOffline] = useState(() =>
    typeof navigator === "undefined" ? false : !navigator.onLine,
  );

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  if (!offline) return null;
  return (
    <div className="pwa-offline-banner" role="status">
      {t("settingsx.webaccess.pwaOffline", "Offline — showing your recently cached tasks.")}
    </div>
  );
}
