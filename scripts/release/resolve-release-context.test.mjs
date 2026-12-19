import assert from "node:assert/strict";
import test from "node:test";

import { resolveReleaseContext, verifyReleaseCheckout } from "./resolve-release-context.mjs";

const sha = "a".repeat(40);
const object = (type, value) => ({ type, sha: value });

test("resolves an annotated tag through nested tag objects to its commit", async () => {
  const requested = [];
  const context = await resolveReleaseContext({
    eventName: "workflow_dispatch",
    inputTag: "v0.5.65-thwork.7",
    repository: "owner/repo",
    token: "test",
    fetchImpl: async (url) => {
      requested.push(String(url));
      const body = String(url).includes("/git/ref/tags/")
        ? { object: object("tag", "b".repeat(40)) }
        : String(url).includes(`/git/tags/${"b".repeat(40)}`)
          ? { object: object("tag", "c".repeat(40)) }
          : { object: object("commit", sha.toUpperCase()) };
      return new Response(JSON.stringify(body), { status: 200 });
    },
  });
  assert.deepEqual(context, {
    tag: "v0.5.65-thwork.7",
    sha,
    npmVersion: "0.5.65-thwork.7",
  });
  assert.equal(requested.length, 3);
  assert.match(requested[0], /v0\.5\.65-thwork\.7$/);
});

test("resolves a tag push from the ref name and ignores dispatch input", async () => {
  const requested = [];
  const context = await resolveReleaseContext({
    eventName: "push",
    refType: "tag",
    pushTag: "v1.2.3",
    inputTag: "v9.9.9",
    repository: "owner/repo",
    token: "test",
    fetchImpl: async (url) => {
      requested.push(String(url));
      return new Response(JSON.stringify({ object: object("commit", sha.toUpperCase()) }), {
        status: 200,
      });
    },
  });
  assert.deepEqual(context, { tag: "v1.2.3", sha, npmVersion: "1.2.3" });
  assert.equal(requested.length, 1);
  assert.match(requested[0], /\/git\/ref\/tags\/v1\.2\.3$/);
});

test("uses the pushed tag and rejects a branch push or malformed dispatch tag", async () => {
  await assert.rejects(
    resolveReleaseContext({ eventName: "push", refType: "branch", pushTag: "main" }),
    /tag ref/,
  );
  await assert.rejects(
    resolveReleaseContext({
      eventName: "workflow_dispatch",
      inputTag: "main",
      repository: "owner/repo",
      token: "test",
    }),
    /release tag/,
  );
});

test("rejects a tag that does not resolve to a commit", async () => {
  await assert.rejects(
    resolveReleaseContext({
      eventName: "push",
      refType: "tag",
      pushTag: "v1.2.3",
      repository: "owner/repo",
      token: "test",
      fetchImpl: async () =>
        new Response(JSON.stringify({ object: object("blob", sha) }), { status: 200 }),
    }),
    /commit/,
  );
});

test("checkout verification accepts the exact commit and matching package version", () => {
  const context = verifyReleaseCheckout({
    tag: "v1.2.3",
    expectedSha: sha,
    readHead: () => sha,
    readPackage: () => "1.2.3",
  });
  assert.equal(context.sha, sha);
});

test("checkout verification rejects a dispatch-branch SHA and version mismatch", () => {
  assert.throws(
    () =>
      verifyReleaseCheckout({
        tag: "v1.2.3",
        expectedSha: sha,
        readHead: () => "b".repeat(40),
        readPackage: () => "1.2.3",
      }),
    /checkout does not match/,
  );
  assert.throws(
    () =>
      verifyReleaseCheckout({
        tag: "v1.2.3",
        expectedSha: sha,
        readHead: () => sha,
        readPackage: () => "1.2.4",
      }),
    /tag\/package\.json mismatch/,
  );
});
