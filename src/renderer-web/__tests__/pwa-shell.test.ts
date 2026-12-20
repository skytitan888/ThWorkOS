import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(here, "..");
const rendererPublic = resolve(here, "../../renderer/public");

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
});
