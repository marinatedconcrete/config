import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { findSuite, selected } from "./verify-image-suite.mjs";

// The `verify-image` suite runs every test file of `actions/verify-image`.
// `action-yaml.test.mjs` landed in #1450 and holds the action inputs test.
// Only `tests` selects a test file, so a test list that drops that file runs
// no failure of its own. This check reads the files that Node selects from
// the suite directory, so it fails for a dropped file and passes for an
// equivalent pattern.

test("the verify-image suite selects the action inputs test", () => {
  const suite = findSuite("verify-image");
  assert.equal(suite.directory, "actions/verify-image");
  const files = selected(suite);
  assert.ok(
    files.includes("action-yaml.test.mjs"),
    `The verify-image suite does not select action-yaml.test.mjs. It selects ${JSON.stringify(files)}.`,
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

test("selected lists the test files of the suite directory", () => {
  const root = mkdtempSync(path.join(tmpdir(), "verify-image-root-"));
  try {
    mkdirSync(path.join(root, "x"));
    writeFileSync(path.join(root, "x", "a.test.mjs"), "");
    writeFileSync(path.join(root, "x", "b.mjs"), "");
    const suite = { name: "unit", directory: "x", tests: ["*.test.mjs"] };
    assert.deepEqual(selected(suite, root), ["a.test.mjs"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
