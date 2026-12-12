import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync, cpSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  BUN_INSTALL,
  BUN_VERSION,
  IDENTIFIER,
  NODE_INSTALL,
  installDir,
  isStale,
  devAppConfig,
  localAppConfig,
  nextAgentIcons,
  replaceApp,
  withoutAppleSigning,
  swiftNeedsShim,
  toolchainProblems,
} from "../design.mjs";

describe("toolchainProblems", () => {
  it("accepts Node 24 and the pinned Bun", () => {
    assert.deepEqual(toolchainProblems({ nodeVersion: "24.22.0", bunVersion: BUN_VERSION }), []);
  });

  it("names the install command for each missing or wrong tool", () => {
    assert.deepEqual(toolchainProblems({ nodeVersion: "22.1.0", bunVersion: null }), [
      NODE_INSTALL,
      BUN_INSTALL,
    ]);
    assert.deepEqual(toolchainProblems({ nodeVersion: "24.0.0", bunVersion: "1.3.0" }), [BUN_INSTALL]);
    assert.match(BUN_INSTALL, /bun-v1\.4\.4/);
  });
});

describe("swiftNeedsShim", () => {
  it("is true from Swift 6.4", () => {
    assert.equal(swiftNeedsShim("Apple Swift version 6.4.2 (swiftlang-6.4.2.1.9)"), true);
    assert.equal(swiftNeedsShim("Apple Swift version 7.0 (x)"), true);
  });

  it("is false for older or unknown compilers", () => {
    assert.equal(swiftNeedsShim("Apple Swift version 6.3.1"), false);
    assert.equal(swiftNeedsShim(null), false);
  });
});

describe("isStale", () => {
  it("is stale without a stamp or when the inputs changed", () => {
    assert.equal(isStale(null, "a"), true);
    assert.equal(isStale("a", "b"), true);
    assert.equal(isStale("a", "a"), false);
  });
});

describe("localAppConfig", () => {
  it("builds our app beside an installed OpenPencil, with the Next Agent icons and without upstream's signing", () => {
    const config = localAppConfig("/repo");
    assert.equal(config.identifier, IDENTIFIER);
    assert.equal(config.productName, "Next Agent Design");
    assert.deepEqual(config.bundle, {
      targets: ["app"],
      createUpdaterArtifacts: false,
      macOS: { signingIdentity: "-" },
      icon: nextAgentIcons("/repo"),
    });
  });

  it("make design uses the same identifier and icons", () => {
    assert.deepEqual(devAppConfig("/repo"), { identifier: IDENTIFIER, bundle: { icon: nextAgentIcons("/repo") } });
  });
});

describe("nextAgentIcons", () => {
  it("names every icon file the Next Agent app ships, and each exists in this checkout", () => {
    const icons = nextAgentIcons();
    assert.deepEqual(
      icons.map((path) => path.split("/").slice(-4).join("/")),
      ["32x32.png", "128x128.png", "128x128@2x.png", "icon.icns", "icon.ico"].map(
        (name) => `desktop/src-tauri/icons/${name}`,
      ),
    );
    for (const path of icons) assert.ok(existsSync(path), path);
  });
});

describe("installDir", () => {
  it("prefers /Applications and falls back to ~/Applications", () => {
    assert.equal(installDir(() => true), "/Applications");
    assert.equal(installDir(() => false), join(homedir(), "Applications"));
  });
});

describe("withoutAppleSigning", () => {
  it("drops Apple signing and notarization settings and keeps the rest", () => {
    assert.deepEqual(
      withoutAppleSigning({ APPLE_ID: "x", APPLE_SIGNING_IDENTITY: "y", PATH: "/bin", HOME: "/h" }),
      { PATH: "/bin", HOME: "/h" },
    );
  });
});

describe("replaceApp", () => {
  const copy = (from: string, to: string) => cpSync(from, to, { recursive: true, verbatimSymlinks: true });

  function bundle(dir: string, text: string) {
    mkdirSync(join(dir, "Contents"), { recursive: true });
    writeFileSync(join(dir, "Contents", "file"), text);
    symlinkSync("file", join(dir, "Contents", "link"));
  }

  it("swaps in the new bundle and keeps its symlinks", () => {
    const root = mkdtempSync(join(tmpdir(), "design-app-"));
    try {
      bundle(join(root, "built.app"), "new");
      bundle(join(root, "App.app"), "old");
      replaceApp(join(root, "built.app"), join(root, "App.app"), copy);
      assert.equal(readFileSync(join(root, "App.app", "Contents", "file"), "utf8"), "new");
      assert.equal(readlinkSync(join(root, "App.app", "Contents", "link")), "file");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("leaves the old app in place when the copy fails", () => {
    const root = mkdtempSync(join(tmpdir(), "design-app-"));
    try {
      bundle(join(root, "App.app"), "old");
      assert.throws(() =>
        replaceApp(join(root, "built.app"), join(root, "App.app"), () => {
          throw new Error("disk full");
        }),
      );
      assert.equal(readFileSync(join(root, "App.app", "Contents", "file"), "utf8"), "old");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
