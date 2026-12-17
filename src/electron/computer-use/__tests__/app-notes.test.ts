import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SecureSettingsRepository } from "../../database/SecureSettingsRepository";
import {
  ComputerUseAppNotes,
  MAX_APP_NOTES_APPS,
  MAX_NOTES_PER_APP,
} from "../app-notes";

vi.mock("electron", () => ({}));

describe("ComputerUseAppNotes", () => {
  let stored: unknown;
  beforeEach(() => {
    stored = undefined;
    ComputerUseAppNotes.resetCacheForTests();
    vi.spyOn(SecureSettingsRepository, "isInitialized").mockReturnValue(true);
    vi.spyOn(SecureSettingsRepository, "getInstance").mockReturnValue({
      load: () => stored,
      save: (_key: string, value: unknown) => {
        stored = JSON.parse(JSON.stringify(value));
        return true;
      },
    } as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it("adds notes for an app and reads them back case-insensitively", () => {
    ComputerUseAppNotes.add("Mail", "Archive newsletters without opening them.");
    ComputerUseAppNotes.add("Safari", "Prefer the reader view.");
    expect(ComputerUseAppNotes.notesForApp("MAIL")).toEqual([
      "Archive newsletters without opening them.",
    ]);
    expect(ComputerUseAppNotes.notesForApp("safari")).toEqual(["Prefer the reader view."]);
    expect(ComputerUseAppNotes.notesForApp("Calendar")).toEqual([]);
    expect(ComputerUseAppNotes.list()).toHaveLength(2);
  });

  it("keeps at most five notes per app, dropping the oldest", () => {
    for (let i = 0; i < MAX_NOTES_PER_APP + 2; i += 1) {
      ComputerUseAppNotes.add("Mail", `note ${i}`);
    }
    const notes = ComputerUseAppNotes.notesForApp("Mail");
    expect(notes).toHaveLength(MAX_NOTES_PER_APP);
    expect(notes[0]).toBe("note 2");
    expect(notes.at(-1)).toBe(`note ${MAX_NOTES_PER_APP + 1}`);
  });

  it("does not duplicate an identical note", () => {
    ComputerUseAppNotes.add("Mail", "same");
    ComputerUseAppNotes.add("MAIL", "same");
    expect(ComputerUseAppNotes.notesForApp("Mail")).toEqual(["same"]);
  });

  it("keeps at most ten apps, dropping the oldest untouched", () => {
    for (let i = 0; i < MAX_APP_NOTES_APPS + 2; i += 1) {
      ComputerUseAppNotes.add(`App${i}`, `note ${i}`);
    }
    expect(ComputerUseAppNotes.list()).toHaveLength(MAX_APP_NOTES_APPS);
    expect(ComputerUseAppNotes.notesForApp("App0")).toEqual([]);
    expect(ComputerUseAppNotes.notesForApp(`App${MAX_APP_NOTES_APPS + 1}`)).toEqual([
      `note ${MAX_APP_NOTES_APPS + 1}`,
    ]);
  });

  it("removes one note and clears an app", () => {
    ComputerUseAppNotes.add("Mail", "one");
    ComputerUseAppNotes.add("Mail", "two");
    ComputerUseAppNotes.remove("Mail", "one");
    expect(ComputerUseAppNotes.notesForApp("Mail")).toEqual(["two"]);
    ComputerUseAppNotes.clear("mail");
    expect(ComputerUseAppNotes.notesForApp("Mail")).toEqual([]);
    expect(ComputerUseAppNotes.list()).toEqual([]);
  });

  it("rejects empty names and notes", () => {
    expect(() => ComputerUseAppNotes.add("  ", "x")).toThrow(/app name/i);
    expect(() => ComputerUseAppNotes.add("Mail", " ")).toThrow(/note/i);
  });

  it("repairs a corrupted store", () => {
    stored = {
      "": { appName: "", notes: ["x"] },
      Mail: { appName: "Mail", notes: ["", "  real  ", "too long ".repeat(100)] },
      Broken: null,
      Empty: { appName: "Empty", notes: [] },
    };
    ComputerUseAppNotes.resetCacheForTests();
    const list = ComputerUseAppNotes.list();
    expect(list.map((entry) => entry.appName)).toEqual(["Mail"]);
    expect(ComputerUseAppNotes.notesForApp("Mail")[0]).toBe("real");
  });
});