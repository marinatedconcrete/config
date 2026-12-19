import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The `verify-image` suite of `.coverage-thresholds.json` runs the tests of
// `actions/verify-image`. That action landed in #1450 with tests, and this
// module reads the suite so a test can check it.
//
// Only `tests` selects the test files of a suite. The `include` and `exclude`
// patterns control the coverage measurement, and the suite floors stay in
// force for those patterns. The suite must select every test file of the
// action, because `actions/verify-image/package.json` runs
// `node --test *.test.mjs` and the suite must run the same files. A test list
// that names one file at a time selects the same files today, so this module
// counts the files rather than comparing pattern text.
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

// Report the files that the `tests` globs of a suite select in the suite
// directory. Node takes the same globs as the `--test` arguments of the gate,
// so this list is the set of test files that the suite runs.
export function selected(suite, root = repository) {
  return globSync(suite.tests, { cwd: path.join(root, suite.directory) });
}

// Report the selection of a suite as problems. The suite must select the
// action inputs test and every test file of the directory. The count reads
// the files that Node selects, so a test list that drops a file fails and an
// equivalent pattern such as `./*.test.mjs` passes.
export function selectionProblems(suite, root = repository) {
  const cwd = path.join(root, suite.directory);
  const selected = globSync(suite.tests, { cwd });
  const every = globSync("**/*.test.mjs", { cwd }).filter(
    (file) => !file.startsWith("node_modules/"),
  );
  const problems = [];
  if (!selected.includes("action-yaml.test.mjs")) {
    problems.push(
      `The suite does not select action-yaml.test.mjs. It selects ${JSON.stringify(selected)}.`,
    );
  }
  const missing = every.filter((file) => !selected.includes(file));
  if (missing.length > 0) {
    problems.push(
      `The suite does not select every test file. It misses ${JSON.stringify(missing)}.`,
    );
  }
  return problems;
}
