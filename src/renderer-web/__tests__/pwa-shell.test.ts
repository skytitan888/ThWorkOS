import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(here, "..");
const rendererPublic = resolve(here, "../../renderer/public");
const rendererLocales = resolve(here, "../../renderer/i18n/locales");

function read(rel: string): string {
  return readFileSync(rel, "utf8");
}

describe("PWA shell", () => {
  it("wires the manifest and service worker into the web index", () => {
    const index = read(resolve(webRoot, "index.html"));
    assert.match(index, /<link rel="manifest" href="\.\/manifest\.webmanifest"/);
    assert.match(index, /serviceWorker\.register\("\.\/sw\.js"/);
    assert.match(index, /<meta name="theme-color"/);
    // The app shell must be installable with a standalone display.
    assert.doesNotMatch(index, /<title>CoWork OS<\/title>/);
    assert.match(index, /<title>ThWork OS<\/title>/);
  });

  it("emits a valid installable PWA manifest", () => {
    const manifest = JSON.parse(read(resolve(rendererPublic, "manifest.webmanifest")));
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.id, "com.thwork-os.app");
    assert.ok(manifest.name && manifest.short_name);
    assert.ok(manifest.start_url && manifest.scope);
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 1);
    const purposeAny = manifest.icons.find((i: { purpose?: string }) =>
      String(i.purpose ?? "").includes("any"),
    );
    assert.ok(purposeAny, "manifest must advertise at least one 'any' icon");
  });

  it("ships a service worker that caches the shell and leaves API traffic live", () => {
    const sw = read(resolve(rendererPublic, "sw.js"));
    assert.match(sw, /addEventListener\("fetch"/);
    assert.match(sw, /addEventListener\("install"/);
    // Static same-origin files are cached; API paths are excluded so live
    // task/approval data is never served stale.
    assert.match(sw, /api/);
    assert.match(sw, /navigate/);
  });

  it("offers a dismissible install prompt for installable browsers", () => {
    const prompt = read(resolve(webRoot, "pwa-install-prompt.tsx"));
    assert.match(prompt, /beforeinstallprompt/);
    assert.match(prompt, /appinstalled/);
    assert.match(prompt, /\.prompt\(\)/);
    assert.match(prompt, /thwork-pwa-install-dismissed/);
    assert.match(prompt, /thwork-pwa-install-installed/);
    assert.match(prompt, /settingsx\.webaccess\.pwaInstall/);

    const entry = read(resolve(webRoot, "browser-entry.tsx"));
    assert.match(entry, /import \{ PwaInstallPrompt \} from "\.\/pwa-install-prompt"/);
    assert.match(entry, /<PwaInstallPrompt \/>/);
    assert.match(entry, /<span>ThWork OS<\/span>/);

    const zhSettings = read(resolve(rendererLocales, "zh-frag-settings.ts"));
    assert.match(zhSettings, /"settingsx\.webaccess\.pwaInstall":/);
    assert.match(zhSettings, /"settingsx\.webaccess\.pwaInstallDesc":/);
    assert.match(zhSettings, /"settingsx\.webaccess\.pwaLater":/);

    const css = read(resolve(webRoot, "browser-entry.css"));
    assert.match(css, /\.pwa-install-pill \{/);
    assert.match(css, /@media \(max-width: 640px\)/);
  });

  it("wires web push and the offline task cache into the PWA", () => {
    const sw = read(resolve(rendererPublic, "sw.js"));
    assert.match(sw, /addEventListener\("push"/);
    assert.match(sw, /addEventListener\("notificationclick"/);
    assert.match(sw, /showNotification/);

    const push = read(resolve(webRoot, "pwa-push.ts"));
    assert.match(push, /push\/subscribe/);
    assert.match(push, /applicationServerKey/);

    const pushUi = read(resolve(webRoot, "pwa-push-ui.tsx"));
    assert.match(pushUi, /PwaPushToggle/);
    assert.match(pushUi, /PwaOfflineBanner/);

    const entry = read(resolve(webRoot, "browser-entry.tsx"));
    assert.match(entry, /pushVapidPublicKey/);
    assert.match(entry, /PwaPushToggle/);
    assert.match(entry, /PwaOfflineBanner/);

    const hostPush = read(resolve(webRoot, "../host/web/web-push.ts"));
    assert.match(hostPush, /generateVapidKeys/);
    assert.match(hostPush, /aes128/);

    const contracts = read(resolve(webRoot, "../shared/host-api/contracts.ts"));
    assert.match(contracts, /pushVapidPublicKey/);

    const cache = read(resolve(webRoot, "../renderer/host/web-task-cache.ts"));
    assert.match(cache, /OFFLINE_TASK_CACHE_LIMIT/);
    assert.match(cache, /loadCachedTaskList/);
  });

  it("ships a Capacitor skeleton for the native app shell", () => {
    const config = JSON.parse(read(resolve(webRoot, "../../capacitor.config.json")));
    assert.equal(config.appId, "com.thwork-os.app");
    assert.equal(config.appName, "ThWork OS");
    assert.equal(config.webDir, "dist/web");
    assert.equal(config.server.androidScheme, "https");

    const native = read(resolve(webRoot, "native-env.ts"));
    assert.match(native, /isNativeApp/);
    assert.match(native, /normalizeHostUrl/);
    assert.match(native, /thwork-host-url/);
    assert.match(native, /subscribeVisibility/);

    const entry = read(resolve(webRoot, "browser-entry.tsx"));
    assert.match(entry, /nativeEnv/);
    assert.match(entry, /nativeHostForm/);
    assert.match(entry, /native-host-address/);

    const nativeTests = read(resolve(webRoot, "__tests__/native-env.test.ts"));
    assert.match(nativeTests, /describe\("native-env"/);
  });
});
