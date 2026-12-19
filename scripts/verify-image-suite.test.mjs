import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  findSuite,
  missingTests,
  patternMatches,
  selected,
} from "./verify-image-suite.mjs";

// The `verify-image` suite runs every test file of `actions/verify-image`.
// `action-yaml.test.mjs` landed in #1450 and runs through the `*.test.mjs`
// test glob. Only `tests` selects a test file, so a test list with one file
// can skip a new test file and these checks fail on it.

test("the verify-image suite runs every test file of the action", () => {
  const suite = findSuite("verify-image");
  assert.equal(suite.directory, "actions/verify-image");
  const tests = [
    "action-yaml.test.mjs",
    "renovate-manager.test.mjs",
    "verify.test.mjs",
  ];
  assert.deepEqual(selected(suite, tests), tests);
  assert.deepEqual(selected(suite, ["action-yaml.test.mjs"]), [
    "action-yaml.test.mjs",
  ]);
  assert.deepEqual(
    selected(suite, ["action.yml", "package.json", "verify.sh"]),
    [],
    "the suite selects an action source file as a test",
  );
});

test("a pattern matches a name in the directory only", () => {
  assert.ok(patternMatches("*.test.mjs", "verify.test.mjs"));
  assert.ok(!patternMatches("*.test.mjs", "actions/verify.test.mjs"));
  assert.ok(patternMatches("node_modules/**", "node_modules/x/y.js"));
  assert.ok(!patternMatches("*.test.mjs", ".hidden.test.mjs"));
});

test("a test list with a name that is not a file reports the name", () => {
  const suite = findSuite("verify-image");
  assert.deepEqual(missingTests(suite), []);
  assert.deepEqual(
    missingTests({ ...suite, tests: ["verify.test.mjs", "action-yaml.mjs"] }),
    ["action-yaml.mjs"],
  );
});

test("findSuite throws for a name that the gate has no suite for", () => {
  assert.throws(
    () => findSuite("no-such-suite"),
    /The gate has no "no-such-suite" suite\./,
  );
});

test("findSuite reads the suite from another repository root", () => {
  const root = mkdtempSync(path.join(tmpdir(), "verify-image-root-"));
  try {
    writeFileSync(
      path.join(root, ".coverage-thresholds.json"),
      JSON.stringify({
        node: [{ name: "unit", directory: "x", tests: ["*.test.mjs"] }],
      }),
    );
    assert.equal(findSuite("unit", root).directory, "x");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
