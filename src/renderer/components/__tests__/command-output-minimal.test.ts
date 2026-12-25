import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { isSameDirectory } from "../CommandOutput";

const componentPath = fileURLToPath(new URL("../CommandOutput.tsx", import.meta.url));
const stylesPath = fileURLToPath(new URL("../../styles/index.css", import.meta.url));

describe("CommandOutput minimal variant", () => {
  const source = readFileSync(componentPath, "utf8");

  // Source-contract assertions should survive formatting and CRLF checkouts;
  // they still require the same elements, order and branches.
  const compact = (value: string) => value.replace(/\s+/g, " ").trim();
  const expectCompactToContain = (actual: string, expected: string) => {
    expect(compact(actual)).toContain(compact(expected));
  };
  const getMinimalBranch = () => {
    const start = source.indexOf("if (isMinimal) {");
    const end = source.indexOf('className="command-output-container"', start);
    if (start === -1 || end === -1) {
      throw new Error("Could not locate the minimal and classic CommandOutput branches");
    }
    return source.slice(start, end);
  };

  it("defaults to the classic terminal window", () => {
    expect(source).toContain('variant = "terminal"');
    expect(source).toContain('const isMinimal = variant === "minimal"');
  });

  it("renders a shell card with the command pinned above scrolling output", () => {
    const minimalBranch = getMinimalBranch();

    expect(minimalBranch).toContain("command-output-minimal command-shell");
    expect(minimalBranch).not.toContain("command-window-dot");
    expect(minimalBranch).not.toContain("command-prompt-glyph");
    // The command sits outside the scroller, so only the output scrolls.
    const commandAt = minimalBranch.indexOf('className="command-shell-command"');
    const scrollAt = minimalBranch.indexOf("command-shell-scroll");
    expect(commandAt).toBeGreaterThan(-1);
    expect(scrollAt).toBeGreaterThan(commandAt);
    expect(minimalBranch).toContain("ref={outputRef}");
  });

  it("labels the card with the command it ran and folds it from that label", () => {
    const minimalBranch = getMinimalBranch();

    const summaryAt = minimalBranch.indexOf('className="command-shell-summary"');
    expect(summaryAt).toBeGreaterThan(-1);
    expect(summaryAt).toBeLessThan(minimalBranch.indexOf('className="command-shell-card"'));
    expectCompactToContain(
      minimalBranch,
      '{isRunning ? t("zl6.commandOutput.runningShort", "Running") : t("zl6.commandOutput.ran", "Ran")}',
    );
    expectCompactToContain(minimalBranch, "aria-expanded={!shellCollapsed}");
    expect(source).toContain("useState(true);");
  });

  it("names the folder only when it is not the workspace, and leaves cutting it to the style", () => {
    expect(isSameDirectory("/work/app/", "/work/app")).toBe(true);
    expect(isSameDirectory("/work/app", "/work/other")).toBe(false);
    expect(isSameDirectory("/work/app", undefined)).toBe(false);
    expect(source).toMatch(
      /!isSameDirectory\(cwd, workspacePath\) && \(\s*<span className="command-shell-cwd" title=\{cwd\}>\s*\{fullDirName\}/,
    );
  });

  it("lets the command and the output be copied separately", () => {
    const minimalBranch = getMinimalBranch();

    expectCompactToContain(source, "navigator.clipboard.writeText(text)");
    expectCompactToContain(
      minimalBranch,
      '<CopyTextButton text={command} label={t("zl6.commandOutput.copyCommand", "Copy command")} />',
    );
    expectCompactToContain(
      minimalBranch,
      '<CopyTextButton text={shell.text} label={t("zl6.commandOutput.copyOutput", "Copy output")} />',
    );
  });

  it("keeps stop and stdin controls available while a command runs", () => {
    const minimalBranch = getMinimalBranch();

    expect(minimalBranch).toContain("killCommand");
    expect(minimalBranch).toContain("forceKillCommand");
    expect(minimalBranch).toContain("command-shell-stdin-input");
  });

  it("caps the output body height and scrolls it", () => {
    const styles = readFileSync(stylesPath, "utf8");
    const block = styles.slice(styles.indexOf(".command-output-minimal {"));
    const scrollRule = block.slice(block.indexOf(".command-shell-scroll {"));

    expect(scrollRule).toMatch(/max-height: \d+px;/);
    expect(scrollRule).toContain("overflow: auto;");
    expect(block).toContain(".command-shell-copy::after");
  });
});
