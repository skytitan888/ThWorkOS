// Real Electron first-run journey: default Chinese, explicit language persistence,
// draft protection, no-AI entry, safety acknowledgement and the pre-task home.
// This uses a disposable profile and never contacts a model provider.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright";
import { closeDisposableDesktop, launchCoworkDesktop } from "./electron-launch.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const artifacts = path.resolve(
  process.env.COWORK_E2E_ARTIFACTS || path.join(root, "artifacts", "first-run-language"),
);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "thwork-first-run-e2e-"));
fs.mkdirSync(artifacts, { recursive: true });

const env = {
  ...process.env,
  NODE_ENV: "production",
  COWORK_USER_DATA_DIR: profile,
  COWORK_DISABLE_OS_KEYCHAIN: "1",
  COWORK_DISABLE_UPDATE_CHECK: "1",
  COWORK_BACKGROUND_AUTOSTART: "0",
  COWORK_DEV_LOG_CAPTURE: "0",
};

let app;
let page;
let launchCount = 0;
const rendererErrors = [];

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function visible(locator) {
  return (await locator.count()) > 0 && locator.first().isVisible().catch(() => false);
}

async function bodyText() {
  return page.locator("body").innerText();
}

async function capture(name) {
  await page.screenshot({ path: path.join(artifacts, `${name}.png`), fullPage: true }).catch(() => {});
  fs.writeFileSync(path.join(artifacts, `${name}.txt`), await bodyText().catch(() => ""), "utf8");
}

async function launch() {
  launchCount += 1;
  app = await launchCoworkDesktop(electron, {
    root,
    cwd: root,
    env,
    timeout: 120_000,
    args: [
      `--user-data-dir=${profile}`,
      "--no-import-env-settings",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost",
    ],
  });

  const deadline = Date.now() + 90_000;
  while (!page && Date.now() < deadline) {
    page = app.windows().find((window) => window.url().includes("/index.html"));
    if (!page) await delay(100);
  }
  assert(page, "Electron did not open a renderer window");
  page.setDefaultTimeout(20_000);
  page.on("pageerror", (error) => rendererErrors.push(error.message));
  await page.locator(".onboarding-language-btn").waitFor({ state: "visible", timeout: 90_000 });
  await page.emulateMedia({ reducedMotion: "reduce" }).catch(() => {});
  await page.setViewportSize({ width: 1440, height: 1000 }).catch(() => {});
}

async function close() {
  if (!app) return;
  const current = app;
  app = null;
  page = null;
  await closeDisposableDesktop(current);
}

async function assertChineseOnboarding(stage) {
  await page.locator(".onboarding-language-btn").waitFor({ state: "visible" });
  assert.equal(await page.locator("html").getAttribute("lang"), "zh", `${stage}: language tag`);
  const text = await bodyText();
  assert.match(text, /你想|开始任务|跳过 onboarding|跳过|稍后/, `${stage}: Chinese onboarding`);
  assert.doesNotMatch(text, /What would you like to get done\?/, `${stage}: English heading leaked`);
}

async function continueWithoutAi() {
  // Onboarding can expose the no-AI action directly or behind Skip, depending on
  // the first-task draft and provider step. Never click a provider/account action.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const accept = page.locator(".disclaimer-accept");
    if (await visible(accept)) return;

    if (await visible(page.locator(".welcome-view"))) return;

    const withoutAi = page.getByRole("button", {
      name: /Explore without AI|Continue without AI|暂无 AI|不连接 AI|不使用 AI|稍后探索|先逛逛/i,
    }).first();
    if (await visible(withoutAi)) {
      await withoutAi.click();
      await delay(1200);
      continue;
    }

    const skip = page.locator(".onboarding-skip-btn");
    if (await visible(skip)) {
      await skip.click();
      await delay(1200);
      continue;
    }

    await delay(500);
  }

  const accept = page.locator(".disclaimer-accept");
  if (await visible(accept)) return;
  await page.locator(".welcome-view").waitFor({ state: "visible", timeout: 15_000 });
}

try {
  await launch();
  await assertChineseOnboarding("fresh install");
  await capture("01-fresh-chinese");

  const draft = page.locator(".onboarding-content textarea").first();
  const draftText = "E2E 草稿：切换语言后不要覆盖我。";
  if (await visible(draft)) await draft.fill(draftText);

  await page.locator(".onboarding-language-btn").click();
  await page.waitForFunction(() => document.documentElement.lang === "en");
  await page.getByText("What would you like to get done?", { exact: false }).first().waitFor();
  assert.match(await bodyText(), /Skip onboarding|Start task/);
  if (await visible(draft)) assert.equal(await draft.inputValue(), draftText, "language switch preserved draft");
  await capture("02-english");

  await close();
  await launch();
  assert.equal(await page.locator("html").getAttribute("lang"), "en", "English persisted after restart");
  assert.match(await bodyText(), /What would you like to get done\?|Connect AI access/);
  await page.locator(".onboarding-language-btn").click();
  await page.waitForFunction(() => document.documentElement.lang === "zh");
  await assertChineseOnboarding("switch back to Chinese");
  await capture("03-chinese-after-restart");

  await continueWithoutAi();

  const accept = page.locator(".disclaimer-accept");
  if (await visible(accept)) {
    const safety = await bodyText();
    assert.match(safety, /安全须知|开始之前/, "Chinese safety notice");
    assert.doesNotMatch(safety, /Before you start/, "English safety heading leaked");
    await capture("04-chinese-safety");
    await accept.click();
    await accept.waitFor({ state: "hidden" });
  }

  await page.locator(".welcome-view").waitFor({ state: "visible", timeout: 45_000 });
  const homeText = await bodyText();
  assert.match(homeText, /从草稿开始|开始一个草稿|开始任务/, "Chinese pre-task home");
  assert.doesNotMatch(homeText, /Tell me what you want to make or solve\./, "Old English home hero");

  const wordmarks = await page.locator("img").evaluateAll((images) => images
    .filter((image) => /thwork-os-wordmark/.test(image.src))
    .map((image) => ({
      src: image.src,
      loaded: image.complete && image.naturalWidth > 0,
      visible: image.getBoundingClientRect().width > 0 && image.getBoundingClientRect().height > 0,
    })));
  assert(wordmarks.some((image) => image.loaded), "ThWork wordmark did not load");
  await capture("05-home-chinese-wordmark");

  assert.deepEqual(rendererErrors, [], "Renderer emitted uncaught page errors");
  console.log(JSON.stringify({
    ok: true,
    launches: launchCount,
    wordmarks: wordmarks.length,
    artifacts,
    profile,
  }));
} catch (error) {
  if (page) await capture("failure").catch(() => {});
  console.error(`FIRST_RUN_LANGUAGE_E2E_FAILED: ${error.stack || error}`);
  console.error(`Artifacts: ${artifacts}`);
  process.exitCode = 1;
} finally {
  await close().catch((error) => console.error(`Desktop cleanup failed: ${error.message}`));
  if (!process.exitCode) {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  } else {
    console.error(`Preserved disposable profile for diagnosis: ${profile}`);
  }
}
