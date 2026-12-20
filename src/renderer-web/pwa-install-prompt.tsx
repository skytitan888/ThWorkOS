import { useEffect, useRef, useState } from "react";
import { useI18n } from "../renderer/i18n";

/**
 * Dismissible install pill for the ThWork PWA companion.
 *
 * Chromium exposes `beforeinstallprompt` on installable origins; we capture it
 * and surface our own compact pill instead of the default browser UI. Choosing
 * "maybe later" or a successful install is remembered per origin so the pill
 * never pesters again. On browsers without the event (Safari, unsupported
 * desktops) the component renders nothing — "Add to Home Screen" is still
 * available natively.
 */

type BeforeInstallPromptDetail = {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type BeforeInstallPromptEvent = Event & { detail: BeforeInstallPromptDetail };

const DISMISSED_KEY = "thwork-pwa-install-dismissed";
const INSTALLED_KEY = "thwork-pwa-install-installed";

function readFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(key: string): void {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Storage may be unavailable (private mode); the pill may reappear.
  }
}

export function PwaInstallPrompt() {
  const { t } = useI18n();
  const pendingRef = useRef<BeforeInstallPromptEvent | null>(null);
  const [installable, setInstallable] = useState(false);
  const [hidden, setHidden] = useState(() => readFlag(DISMISSED_KEY) || readFlag(INSTALLED_KEY));

  useEffect(() => {
    const onBeforeInstallPrompt = (event: Event) => {
      // Keep the browser's default install UI out of the way; we trigger it.
      event.preventDefault();
      pendingRef.current = event as BeforeInstallPromptEvent;
      setInstallable(true);
    };
    const onAppInstalled = () => {
      writeFlag(INSTALLED_KEY);
      pendingRef.current = null;
      setInstallable(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const install = async () => {
    const pending = pendingRef.current;
    if (!pending) return;
    pendingRef.current = null;
    setInstallable(false);
    const result = await pending.prompt().catch(() => null);
    if (result?.outcome === "accepted") writeFlag(INSTALLED_KEY);
    else writeFlag(DISMISSED_KEY);
  };

  const dismiss = () => {
    writeFlag(DISMISSED_KEY);
    pendingRef.current = null;
    setInstallable(false);
    setHidden(true);
  };

  if (!installable || hidden) return null;

  return (
    <div className="pwa-install-pill" aria-label="Install ThWork OS">
      <span className="pwa-install-pill-text">
        {t("settingsx.webaccess.pwaInstall", "Install ThWork OS")}
      </span>
      <span className="pwa-install-pill-desc">
        {t(
          "settingsx.webaccess.pwaInstallDesc",
          "Add ThWork OS to this device to open tasks, approvals and artifacts like an app.",
        )}
      </span>
      <button type="button" onClick={() => void install()}>
        {t("settingsx.webaccess.pwaInstall", "Install ThWork OS")}
      </button>
      <button type="button" className="pwa-install-pill-later" onClick={dismiss}>
        {t("settingsx.webaccess.pwaLater", "Maybe later")}
      </button>
    </div>
  );
}
