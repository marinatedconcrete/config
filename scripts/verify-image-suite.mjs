import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The `verify-image` suite of `.coverage-thresholds.json` runs the tests of
// `actions/verify-image`. That action landed in #1450 with tests, and this
// module reads the suite so a test can check it.
//
// Only `tests` selects the test files of a suite. The `include` and `exclude`
// patterns control the coverage measurement, and the suite floors stay in
// force for those patterns. The suite must keep the `*.test.mjs` test glob,
// because `actions/verify-image/package.json` runs `node --test *.test.mjs`,
// and the suite must run the same files.
//
// This module uses the glob form of Node. A selection follows the Node rule
// for a pattern without a slash: a dot at the start of a name does not match.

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

// Report whether one pattern selects one file. The form is the Node glob
// form: "*" matches a name in the directory and "**" matches across
// directories.
export function patternMatches(pattern, name) {
  const source = pattern
    .split("**")
    .map((part) =>
      part
        .split("*")
        .map((piece) => piece.replaceAll(/[.+^${}()|[\]\\]/g, "\\$&"))
        .join("[^/]*"),
    )
    .join(".*");
  if (!pattern.includes("/") && name.startsWith(".")) return false;
  return new RegExp(`^${source}$`).test(name);
}

// Report the files that the `tests` globs of a suite select from a list.
export function selected(suite, files) {
  return files.filter((file) =>
    suite.tests.some((pattern) => patternMatches(pattern, file)),
  );
}

// A test list can hold a file name. A name that is not a file in the suite
// directory runs no test, so the suite then runs fewer tests.
export function missingTests(suite, root = repository) {
  const directory = path.join(root, suite.directory);
  return suite.tests.filter((test) =>
    test.includes("*") ? false : !existsSync(path.join(directory, test)),
  );
}
