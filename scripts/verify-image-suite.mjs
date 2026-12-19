import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The `verify-image` suite of `.coverage-thresholds.json` runs the tests of
// `actions/verify-image`. That action landed in #1450 with tests, and this
// module reads the suite so a test can check it.
//
// Only `tests` selects the test files of a suite. The `include` and `exclude`
// patterns control the coverage measurement, and the suite floors stay in
// force for those patterns. The suite must select the file that holds the
// action inputs test, because `actions/verify-image/package.json` runs
// `node --test *.test.mjs` and the suite must run the same files.
//
// This module uses `fs.globSync`, so it selects files by the Node glob rule
// and not by a copy of the rule.

export const repository = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

// Read the one suite of the gate with a name.
export function findSuite(name, root = repository) {
  const thresholds = JSON.parse(
    readFileSync(path.join(root, ".coverage-thresholds.json"), "utf8"),
  );
  const suite = thresholds.node.find((entry) => entry.name === name);
  if (!suite) throw new Error(`The gate has no "${name}" suite.`);
  return suite;
}

// Report the files in the suite directory that the `tests` globs of a suite
// select. Node takes the same globs as the `--test` arguments of the gate, so
// this list is the set of test files that the suite runs.
export function selected(suite, root = repository) {
  return globSync(suite.tests, { cwd: path.join(root, suite.directory) });
}
