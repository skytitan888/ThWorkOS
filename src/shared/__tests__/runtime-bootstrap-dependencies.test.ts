import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const packageJsonPath = path.resolve(process.cwd(), "package.json");
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8")) as {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
};

describe("runtime bootstrap dependencies", () => {
  it("keeps Electron bootstrap packages pinned for the builder", () => {
    // ThWork keeps electron pinned in dependencies (required by electron-builder); upstream moved it to devDependencies.
    expect(packageJson.devDependencies?.electron || packageJson.dependencies?.electron).toBeTruthy();
    expect(packageJson.dependencies?.["@electron/rebuild"]).toBeTruthy();
  });

  it("keeps the ordinary build independent from the networked Numbat build", () => {
    expect(packageJson.scripts?.build).not.toContain("numbat:build");
    expect(packageJson.scripts?.["build:with-numbat"]).toContain("numbat:build");
    expect(packageJson.scripts?.package).toContain("build:with-numbat");
  });
});
