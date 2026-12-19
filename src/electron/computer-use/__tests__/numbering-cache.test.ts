import { describe, expect, it, beforeEach } from "vitest";
import {
  NUMBERING_MAX_AGE_MS,
  clearNumbering,
  currentNumbering,
  rememberNumbering,
} from "../numbering-cache";

const elements = [
  { n: 1, name: "Save", x: 100, y: 200 },
  { n: 2, name: "Open", x: 300, y: 200 },
];

describe("numbering-cache", () => {
  beforeEach(() => {
    clearNumbering();
  });

  it("returns the remembered numbering for the same window", () => {
    rememberNumbering({ pid: 42, windowId: 7, elements });
    expect(currentNumbering(42, 7, 1_000)).toEqual(elements);
  });

  it("ignores a windowId mismatch", () => {
    rememberNumbering({ pid: 42, windowId: 7, elements });
    expect(currentNumbering(42, 8, 1_000)).toBeUndefined();
  });

  it("matches any window when the query has no windowId", () => {
    rememberNumbering({ pid: 42, windowId: 7, elements });
    expect(currentNumbering(42, undefined, 1_000)).toEqual(elements);
  });

  it("ignores a pid mismatch", () => {
    rememberNumbering({ pid: 42, windowId: 7, elements });
    expect(currentNumbering(43, 7, 1_000)).toBeUndefined();
  });

  it("expires stale numbering", () => {
    rememberNumbering({ pid: 42, windowId: 7, elements, atMs: 1_000 });
    expect(currentNumbering(42, 7, 1_000 + NUMBERING_MAX_AGE_MS)).toEqual(elements);
    expect(currentNumbering(42, 7, 1_000 + NUMBERING_MAX_AGE_MS + 1)).toBeUndefined();
  });

  it("a newer numbering replaces the previous one", () => {
    rememberNumbering({ pid: 42, windowId: 7, elements });
    rememberNumbering({ pid: 42, windowId: 7, elements: [{ n: 1, name: "Done", x: 1, y: 2 }] });
    expect(currentNumbering(42, 7, Date.now())).toEqual([{ n: 1, name: "Done", x: 1, y: 2 }]);
  });

  it("is empty before anything is remembered", () => {
    expect(currentNumbering(42, 7, 1_000)).toBeUndefined();
  });
});
