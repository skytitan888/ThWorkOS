#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const SHA = /^[0-9a-f]{40}$/i;

const fail = (message) => {
  throw new Error(message);
};

function assertTag(tag) {
  if (typeof tag !== "string" || !tag.startsWith("v") || !VERSION.test(tag.slice(1))) {
    fail("release tag must be vX.Y.Z or a valid prerelease/tag build version");
  }
  return tag;
}

async function githubJson(path, { repository, token, fetchImpl = globalThis.fetch }) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository || "")) {
    fail("invalid GitHub repository");
  }
  if (!token) fail("GH_TOKEN is required");
  const response = await fetchImpl(`https://api.github.com/repos/${repository}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "ThWorkOS-release-context",
    },
  });
  if (response.status !== 200) fail(`GitHub tag lookup returned HTTP ${response.status}`);
  try {
    return await response.json();
  } catch {
    fail("GitHub tag lookup returned malformed JSON");
  }
}

/** Resolve a lightweight or annotated tag to the exact commit being released. */
export async function resolveReleaseContext({
  eventName = process.env.GITHUB_EVENT_NAME,
  refType = process.env.GITHUB_REF_TYPE,
  pushTag = process.env.GITHUB_REF_NAME,
  inputTag = process.env.INPUT_RELEASE_TAG,
  repository = process.env.GITHUB_REPOSITORY,
  token = process.env.GH_TOKEN,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (eventName !== "push" && eventName !== "workflow_dispatch") {
    fail(`unsupported release event: ${eventName}`);
  }
  if (eventName === "push" && refType !== "tag") fail("push releases require a tag ref");
  const tag = assertTag(eventName === "workflow_dispatch" ? inputTag : pushTag);

  const ref = await githubJson(`/git/ref/tags/${encodeURIComponent(tag)}`, {
    repository,
    token,
    fetchImpl,
  });
  let object = ref?.object;
  for (let depth = 0; object?.type === "tag" && depth < 5; depth++) {
    if (!SHA.test(object.sha || "")) fail("invalid annotated tag object SHA");
    object = (await githubJson(`/git/tags/${object.sha}`, { repository, token, fetchImpl })).object;
  }
  if (object?.type !== "commit" || !SHA.test(object.sha || "")) {
    fail("release tag does not resolve to a commit");
  }
  return { tag, sha: object.sha.toLowerCase(), npmVersion: tag.slice(1) };
}

/** Validate the actual checkout and package version before any build or publication. */
export function verifyReleaseCheckout({
  tag = process.env.RELEASE_TAG,
  expectedSha = process.env.RELEASE_SHA,
  cwd = process.cwd(),
  readPackage = () => JSON.parse(readFileSync(join(cwd, "package.json"), "utf8")).version,
  readHead = () => execFileSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8" }).trim(),
} = {}) {
  assertTag(tag);
  if (!SHA.test(expectedSha || "")) fail("invalid expected release SHA");
  const head = readHead();
  if (!SHA.test(head) || head.toLowerCase() !== expectedSha.toLowerCase()) {
    fail(`checkout does not match release commit: expected ${expectedSha}, got ${head}`);
  }
  const npmVersion = readPackage();
  if (npmVersion !== tag.slice(1)) {
    fail(`tag/package.json mismatch: ${tag} expects ${tag.slice(1)}, found ${npmVersion}`);
  }
  return { tag, sha: head.toLowerCase(), npmVersion };
}

function appendOutput(name, value) {
  const file = process.env.GITHUB_OUTPUT;
  if (!file) return;
  // Values are constrained to tag/SHA/version syntax and cannot inject another output line.
  appendFileSync(file, `${name}=${value}\n`);
}

async function main(argv) {
  const command = argv[0];
  if (command === "resolve") {
    const context = await resolveReleaseContext();
    appendOutput("release_tag", context.tag);
    appendOutput("release_sha", context.sha);
    console.log(`Resolved ${context.tag} to ${context.sha}`);
    return;
  }
  if (command === "check") {
    const context = verifyReleaseCheckout();
    appendOutput("release_tag", context.tag);
    appendOutput("release_sha", context.sha);
    appendOutput("npm_version", context.npmVersion);
    console.log(`Verified ${context.tag} at ${context.sha}`);
    return;
  }
  fail("usage: resolve-release-context.mjs resolve|check");
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] || "")).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
