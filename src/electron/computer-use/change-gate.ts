import { createRequire } from "node:module";

/**
 * ChangeGate — change gating for the live computer-view capture stream.
 *
 * While someone watches a task's computer, the view service captures a frame on
 * every poll tick. Instead of pushing identical frames to the app, the gate
 * keeps a small grayscale thumbnail of the last kept frame and only publishes
 * when the screen changed enough — or when the heartbeat elapsed, so the panel
 * never works from a stale view. Action-driven frames (a tool just captured
 * after its own input) bypass the gate; only the timed poll stream is gated.
 *
 * Ported from Freefall's capture gate (96×60 gray thumbnail, mean absolute
 * difference, heartbeat so the model never works from a stale view).
 */

export const CHANGE_GATE_THUMB_WIDTH = 96;
export const CHANGE_GATE_THUMB_HEIGHT = 60;
/** Mean absolute gray difference (0..255) that counts as "the screen changed". */
export const CHANGE_GATE_THRESHOLD = 1.5;
/** Longest a frame may stay un-republished without an actual change. */
export const CHANGE_GATE_HEARTBEAT_MS = 2_000;

const THUMB_SIZE = CHANGE_GATE_THUMB_WIDTH * CHANGE_GATE_THUMB_HEIGHT;

/**
 * Mean absolute difference of two gray thumbnails, 0..255.
 * A missing or mismatched thumbnail scores 255 (always "changed").
 */
export function diffScore(a: Uint8Array | null, b: Uint8Array): number {
  if (!a || a.length !== b.length) return 255;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i]! - b[i]!);
  return sum / a.length;
}

export interface ChangeGateDecision {
  keep: boolean;
  changed: boolean;
  score: number;
}

export class ChangeGate {
  private lastThumb: Uint8Array | null = null;
  private lastKeptAt: number | null = null;

  constructor(
    readonly threshold: number = CHANGE_GATE_THRESHOLD,
    readonly heartbeatMs: number = CHANGE_GATE_HEARTBEAT_MS,
  ) {}

  /** Returns the gate decision for a thumbnail captured at `atMs`. */
  check(thumb: Uint8Array, atMs: number): ChangeGateDecision {
    const score = diffScore(this.lastThumb, thumb);
    const changed = score >= this.threshold;
    const heartbeat =
      this.lastKeptAt === null || atMs - this.lastKeptAt >= this.heartbeatMs;
    const keep = changed || heartbeat;
    if (keep) {
      this.lastThumb = thumb;
      this.lastKeptAt = atMs;
    }
    return { keep, changed, score };
  }

  reset(): void {
    this.lastThumb = null;
    this.lastKeptAt = null;
  }
}

/**
 * Grayscale thumbnail of a PNG via Electron's nativeImage, lazily loaded so the
 * module (and its tests) work without Electron. Returns null when the PNG
 * cannot be decoded — callers then publish ungated rather than drop frames.
 */
export function thumbnailFromPng(png: Buffer): Uint8Array | null {
  try {
    const { nativeImage } = createRequire(__filename)("electron") as {
      nativeImage?: {
        createFromBuffer(buffer: Buffer): {
          isEmpty(): boolean;
          getSize(): { width: number; height: number };
          resize(options: { width: number; height: number; quality?: string }): unknown;
          getBitmap(): Buffer;
        };
      };
    };
    if (!nativeImage) return null;
    let image = nativeImage.createFromBuffer(png);
    if (image.isEmpty()) return null;
    const size = image.getSize();
    if (size.width !== CHANGE_GATE_THUMB_WIDTH || size.height !== CHANGE_GATE_THUMB_HEIGHT) {
      image = image.resize({
        width: CHANGE_GATE_THUMB_WIDTH,
        height: CHANGE_GATE_THUMB_HEIGHT,
        quality: "good",
      }) as typeof image;
    }
    const bitmap = image.getBitmap();
    if (bitmap.length < THUMB_SIZE * 4) return null;
    const out = new Uint8Array(THUMB_SIZE);
    for (let i = 0; i < THUMB_SIZE; i++) {
      out[i] = Math.round((bitmap[4 * i]! + bitmap[4 * i + 1]! + bitmap[4 * i + 2]!) / 3);
    }
    return out;
  } catch {
    return null;
  }
}