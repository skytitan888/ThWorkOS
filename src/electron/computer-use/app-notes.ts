import { SecureSettingsRepository } from "../database/SecureSettingsRepository";

/**
 * Per-app notes (Freefall port). Notes the user leaves for a single app: what the agent should
 * do differently while that app is the computer-use target. They are attached to computer-use
 * tool results only while the noted app is the current target, and never for other apps.
 */

const SETTINGS_KEY = "computer-use-app-notes";
export const MAX_APP_NOTES_APPS = 10;
export const MAX_NOTES_PER_APP = 5;

const MAX_NOTE_LENGTH = 400;
const MAX_APP_NAME_LENGTH = 120;

export interface AppNoteEntry {
  /** The app name as the user wrote it (trimmed, control characters stripped). */
  appName: string;
  notes: string[];
}

function cleanAppName(name: unknown): string {
  const text = typeof name === "string" ? name.replace(/[\u0000-\u001f\u007f]/g, " ").trim() : "";
  return text.slice(0, MAX_APP_NAME_LENGTH);
}

function cleanNote(note: unknown): string {
  const text = typeof note === "string" ? note.replace(/[\u0000-\u001f\u007f]/g, " ").trim() : "";
  return text.slice(0, MAX_NOTE_LENGTH);
}

function normalizeStore(value: unknown): Record<string, AppNoteEntry> {
  const store: Record<string, AppNoteEntry> = {};
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  for (const [key, entry] of Object.entries(raw)) {
    const lower = key.trim().toLowerCase();
    if (!lower) continue;
    const record = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
    const appName = cleanAppName(record.appName) || key;
    const notes = (Array.isArray(record.notes) ? (record.notes as unknown[]) : [])
      .map(cleanNote)
      .filter((note) => note.length > 0)
      .slice(0, MAX_NOTES_PER_APP);
    if (notes.length === 0) continue;
    store[lower] = { appName, notes };
  }
  // Keep at most MAX_APP_NOTES_APPS entries, most recently touched last.
  const keys = Object.keys(store);
  if (keys.length > MAX_APP_NOTES_APPS) {
    for (const key of keys.slice(0, keys.length - MAX_APP_NOTES_APPS)) delete store[key];
  }
  return store;
}

export class ComputerUseAppNotes {
  private static cached: Record<string, AppNoteEntry> | null = null;

  static list(): AppNoteEntry[] {
    return Object.values(this.store());
  }

  /** The notes for one app, matched case-insensitively; empty when the app has none. */
  static notesForApp(appName: unknown): string[] {
    const key = cleanAppName(appName).toLowerCase();
    if (!key) return [];
    const entry = this.store()[key];
    return entry ? [...entry.notes] : [];
  }

  /** Add a note for an app. Newest last; oldest is dropped past MAX_NOTES_PER_APP. */
  static add(appName: unknown, note: unknown): AppNoteEntry[] {
    const key = cleanAppName(appName).toLowerCase();
    const text = cleanNote(note);
    if (!key) throw new Error("An app name is required.");
    if (!text) throw new Error("A note is required.");
    const store = this.store();
    const entry = store[key] ?? { appName: cleanAppName(appName) ?? key, notes: [] };
    if (entry.notes.includes(text)) return this.list();
    const notes = [...entry.notes, text].slice(-MAX_NOTES_PER_APP);
    const next: Record<string, AppNoteEntry> = {};
    // Re-insert the touched key last so the cap drops the oldest untouched app.
    for (const [k, v] of Object.entries(store)) {
      if (k !== key) next[k] = v;
    }
    next[key] = { appName: entry.appName, notes };
    this.save(next);
    return this.list();
  }

  /** Remove one note (exact text match). */
  static remove(appName: unknown, note: unknown): AppNoteEntry[] {
    const key = cleanAppName(appName).toLowerCase();
    const text = cleanNote(note);
    const store = this.store();
    const entry = store[key];
    if (!entry) return this.list();
    const notes = entry.notes.filter((existing) => existing !== text);
    if (notes.length === entry.notes.length) return this.list();
    const next: Record<string, AppNoteEntry> = { ...store };
    if (notes.length === 0) delete next[key];
    else next[key] = { appName: entry.appName, notes };
    this.save(next);
    return this.list();
  }

  /** Remove every note for an app. */
  static clear(appName: unknown): AppNoteEntry[] {
    const key = cleanAppName(appName).toLowerCase();
    const store = this.store();
    if (!store[key]) return this.list();
    const next: Record<string, AppNoteEntry> = { ...store };
    delete next[key];
    this.save(next);
    return this.list();
  }

  private static store(): Record<string, AppNoteEntry> {
    if (this.cached) return this.cached;
    let stored: unknown;
    try {
      stored = SecureSettingsRepository.isInitialized()
        ? SecureSettingsRepository.getInstance().load(SETTINGS_KEY)
        : undefined;
    } catch {
      stored = undefined;
    }
    this.cached = normalizeStore(stored);
    return this.cached;
  }

  private static save(next: Record<string, AppNoteEntry>): void {
    if (!SecureSettingsRepository.isInitialized()) {
      throw new Error("Settings storage is not ready.");
    }
    const keys = Object.keys(next);
    if (keys.length > MAX_APP_NOTES_APPS) {
      for (const key of keys.slice(0, keys.length - MAX_APP_NOTES_APPS)) delete next[key];
    }
    if (!SecureSettingsRepository.getInstance().save(SETTINGS_KEY, { ...next })) {
      throw new Error("The app notes could not be saved.");
    }
    this.cached = next;
  }

  /** Tests only. */
  static resetCacheForTests(): void {
    this.cached = null;
  }
}
