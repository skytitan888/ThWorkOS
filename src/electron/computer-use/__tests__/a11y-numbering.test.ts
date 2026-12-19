import { describe, it, expect } from "vitest";
import {
  MAX_NUMBERED_ELEMENTS,
  findByNumber,
  findByName,
  isNumberableElement,
  numberElements,
  type NumberableElement,
} from "../a11y-numbering";

function element(
  overrides: Partial<NumberableElement> & { x: number; y: number },
): NumberableElement {
  return { role: "AXButton", name: `Button ${overrides.x}`, ...overrides };
}

describe("a11y auto-numbering (roadmap T4)", () => {
  it("accepts interactive roles and click-like actions", () => {
    expect(isNumberableElement({ x: 0, y: 0, role: "push button" })).toBe(true);
    expect(isNumberableElement({ x: 0, y: 0, role: "menu item" })).toBe(true);
    expect(isNumberableElement({ x: 0, y: 0, role: "text field" })).toBe(true);
    expect(isNumberableElement({ x: 0, y: 0, actions: ["press"] })).toBe(true);
    expect(isNumberableElement({ x: 0, y: 0, actions: ["Pick", "show"] })).toBe(true);
    expect(isNumberableElement({ x: 0, y: 0, role: "static text", actions: ["scroll"] })).toBe(
      false,
    );
    expect(isNumberableElement({ x: 0, y: 0 })).toBe(false);
  });

  it("numbers 1..n sorted top-to-bottom then left-to-right", () => {
    const numbered = numberElements([
      element({ x: 200, y: 120, name: "Right" }),
      element({ x: 40, y: 120, name: "Left" }),
      element({ x: 100, y: 20, name: "Top" }),
    ]);
    expect(numbered.map((e) => e.name)).toEqual(["Top", "Left", "Right"]);
    expect(numbered.map((e) => e.n)).toEqual([1, 2, 3]);
  });

  it("dedupes same name and rounded center", () => {
    const numbered = numberElements([
      element({ x: 100, y: 100, name: "Save" }),
      element({ x: 100.4, y: 100.2, name: " save " }),
      element({ x: 100, y: 100, name: "Cancel" }),
    ]);
    expect(numbered).toHaveLength(2);
    expect(numbered.map((e) => e.name)).toEqual(["Save", "Cancel"]);
  });

  it("drops non-finite points and non-numberable elements", () => {
    const numbered = numberElements([
      element({ x: Number.NaN, y: 10 }),
      element({ x: 10, y: Number.POSITIVE_INFINITY }),
      { x: 10, y: 20, role: "static text", actions: ["scroll"] },
      element({ x: 30, y: 40, name: "Ok" }),
    ]);
    expect(numbered.map((e) => e.name)).toEqual(["Ok"]);
  });

  it("caps at the requested maximum", () => {
    const many: NumberableElement[] = Array.from({ length: 40 }, (_, i) =>
      element({ x: i * 30, y: 10, name: `Item ${i}` }),
    );
    expect(numberElements(many, 5)).toHaveLength(5);
    expect(MAX_NUMBERED_ELEMENTS).toBe(32);
    expect(numberElements(many)).toHaveLength(MAX_NUMBERED_ELEMENTS);
  });

  it("finds by number and by exact name (case- and whitespace-insensitive)", () => {
    const numbered = numberElements([
      element({ x: 10, y: 10, name: "Save" }),
      element({ x: 10, y: 60, name: "Cancel" }),
    ]);
    expect(findByNumber(numbered, 2)?.name).toBe("Cancel");
    expect(findByNumber(numbered, 9)).toBeUndefined();
    expect(findByName(numbered, "  save ")?.n).toBe(1);
    expect(findByName(numbered, "CANCEL")?.n).toBe(2);
    expect(findByName(numbered, "Open")).toBeUndefined();
    expect(findByName(numbered, "   ")).toBeUndefined();
  });
});
