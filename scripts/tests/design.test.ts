import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  BUN_INSTALL,
  BUN_VERSION,
  NODE_INSTALL,
  isStale,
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
