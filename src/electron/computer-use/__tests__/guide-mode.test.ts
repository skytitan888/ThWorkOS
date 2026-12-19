import { describe, it, expect } from "vitest";
import {
  GUIDE_MODE_ALLOWED_TOOLS,
  GUIDE_MODE_PROMPT_NOTE,
  guideModeRefusal,
  guideModeRefusedTools,
  isGuideModeToolAllowed,
} from "../guide-mode";

describe("guide mode (Freefall port)", () => {
  it("allows screenshot, wait, label_point and list_elements", () => {
    expect(GUIDE_MODE_ALLOWED_TOOLS).toEqual([
      "screenshot",
      "wait",
      "label_point",
      "list_elements",
    ]);
    expect(isGuideModeToolAllowed("screenshot")).toBe(true);
    expect(isGuideModeToolAllowed("wait")).toBe(true);
    expect(isGuideModeToolAllowed("label_point")).toBe(true);
    expect(isGuideModeToolAllowed("list_elements")).toBe(true);
  });

  it("refuses every acting tool (fail-closed whitelist)", () => {
    for (const tool of [
      "click",
      "double_click",
      "move_mouse",
      "drag",
      "scroll",
      "type_text",
      "keypress",
    ]) {
      expect(isGuideModeToolAllowed(tool)).toBe(false);
    }
  });

  it("refuses unknown, empty and unlisted future tools", () => {
    expect(isGuideModeToolAllowed("some_future_tool")).toBe(false);
    expect(isGuideModeToolAllowed("")).toBe(false);
    expect(isGuideModeToolAllowed("not a tool")).toBe(false);
  });

  it("guideModeRefusedTools lists all acting tools when nothing is allowed", () => {
    expect(guideModeRefusedTools(["screenshot", "wait"])).toEqual([
      "click",
      "double_click",
      "move_mouse",
      "drag",
      "scroll",
      "type_text",
      "keypress",
    ]);
    expect(guideModeRefusedTools(["click"])).toEqual([
      "double_click",
      "move_mouse",
      "drag",
      "scroll",
      "type_text",
      "keypress",
    ]);
  });

  it("refusal message teaches the model the whole lesson", () => {
    const refusal = guideModeRefusal("click");
    expect(refusal).toContain("guide_mode_refused");
    expect(refusal).toContain("click");
    expect(refusal).toContain("Guide mode");
    expect(refusal).toContain("screenshot");
    expect(refusal).toContain("Do not retry");
    expect(refusal).toContain("Settings");
  });

  it("prompt note states the mode before the first refusal", () => {
    expect(GUIDE_MODE_PROMPT_NOTE).toContain("Mode: guide");
    expect(GUIDE_MODE_PROMPT_NOTE).toContain("screenshot");
  });
});
