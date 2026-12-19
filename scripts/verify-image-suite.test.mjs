import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  findSuite,
  selected,
  selectionProblems,
} from "./verify-image-suite.mjs";

// The `verify-image` suite runs every test file of `actions/verify-image`.
// `action-yaml.test.mjs` landed in #1450 and holds the action inputs test.
// Only `tests` selects a test file, so a test list that drops that file runs
// no failure of its own. These checks read the files that Node selects from
// the suite directory, so they fail for a dropped file and a dropped name in
// a test list, and they pass for an equivalent pattern.

test("the verify-image suite selects the action inputs test", () => {
  const problems = selectionProblems(findSuite("verify-image"));
  assert.deepEqual(problems, []);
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

test("selectionProblems reports a dropped test file and accepts an equivalent pattern", () => {
  const root = mkdtempSync(path.join(tmpdir(), "verify-image-root-"));
  try {
    mkdirSync(path.join(root, "x"));
    for (const file of ["action-yaml.test.mjs", "other.test.mjs", "b.mjs"]) {
      writeFileSync(path.join(root, "x", file), "");
    }
    const base = { name: "unit", directory: "x" };
    assert.deepEqual(
      selectionProblems({ ...base, tests: ["action-yaml.test.mjs"] }, root),
      [
        `The suite does not select every test file. It misses ["other.test.mjs"].`,
      ],
    );
    assert.deepEqual(
      selectionProblems({ ...base, tests: ["other.test.mjs"] }, root),
      [
        `The suite does not select action-yaml.test.mjs. It selects ["other.test.mjs"].`,
        `The suite does not select every test file. It misses ["action-yaml.test.mjs"].`,
      ],
    );
    assert.deepEqual(
      selectionProblems({ ...base, tests: ["./*.test.mjs"] }, root),
      [],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
