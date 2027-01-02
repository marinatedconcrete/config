// Check the Renovate configuration for mistakes that renovate-config-validator can accept.
// The validator finds a missing preset only in a packageRules entry.
//
// Rule 1: Each regex custom manager must match at least one file in the repository.
// The manager must also find a match for at least one of its matchStrings in a file that it reads.
// Rule 2: Each extends entry that starts with github>marinatedconcrete/config// or
// local>marinatedconcrete/config// must name a file that exists. The check reads the
// extends entries at all levels of the file. It does not check other forms of entry.
// Rule 3: Each exact matchFileNames entry in a packageRules list must name a file that
// the repository tracks. The check reads the lists at every level of the file, because a
// rule object can hold another packageRules list. It reads a glob as a pattern, so it
// reports an exact name only. A rename that leaves the old name behind is silent: the
// rule then matches no file.
//
// Usage: node scripts/renovate-checks.mjs
// Run the script from the repository root. The script reads the files that git tracks.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const CONFIG_FILES_PATTERN = /^(renovate\.json|renovate\/[^/]+\.json)$/;
export const REPOSITORY = "marinatedconcrete/config";

// A shared preset can hold a manager for files that only other repositories have.
// The check skips a manager that this list names. Each entry needs the file, the
// complete matchStrings of the manager, and the reason. A manager that has other
// matchStrings is not skipped, also when it reads the same files.
export const CONSUMER_ONLY_MANAGERS = [
  {
    file: "renovate/marinatedconcrete.json",
    matchStrings: [
      "- https://github\\.com/marinatedconcrete/config/releases/download/(?<currentValue>.*?)/",
      "- https://github\\.com/marinatedconcrete/config/?\\?ref=(?<currentValue>.+?)$",
    ],
    reason:
      "The manager reads release URLs in kustomization files of consumer repositories. This repository uses local component paths.",
  },
];

// A shared preset can also hold a package rule for a file that only consumer
// repositories have. The check skips a rule that this list names. Each entry
// needs the file, one matchFileNames value of the rule, and the reason.
export const CONSUMER_ONLY_RULE_NAMES = [
  {
    file: "renovate/devcontainer.json",
    matchFileNames: ".devcontainer/Dockerfile",
    reason:
      "The devcontainer build file was named Dockerfile before this repository renamed it. A consumer that uses the old name keeps the versioning rule after a preset upgrade.",
  },
];

// Convert a glob to a regular expression. Renovate uses minimatch for a glob. The result
// can differ from minimatch, for example for "[...]" or for "**" inside a directory name.
// Renovate ignores case in a glob, so the expression ignores case too.
function globToRegExp(glob) {
  let source = "";
  let braceDepth = 0;
  for (let i = 0; i < glob.length; i++) {
    const char = glob[i];
    if (char === "*" && glob[i + 1] === "*") {
      const slash = glob[i + 2] === "/";
      source += slash ? "(?:.*/)?" : ".*";
      i += slash ? 2 : 1;
    } else if (char === "*") source += "[^/]*";
    else if (char === "?") source += "[^/]";
    else if (char === "{") {
      braceDepth++;
      source += "(?:";
    } else if (char === "}" && braceDepth > 0) {
      braceDepth--;
      source += ")";
    } else if (char === "," && braceDepth > 0) source += "|";
    else source += char.replace(/[.+^$()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`, "i");
}

// Renovate reads a value that starts with / and ends with / or /i as a regular
// expression. Both the literal-path check and patternToRegExp read this one shape,
// so a value that smuggles a file name into the body cannot hide behind the skip.
export function isRegExpExpression(value) {
  return /^\/(.+)\/(i?)$/s.test(value);
}

// Renovate reads a pattern that starts with / or !/ and ends with / or /i as a regular
// expression. A "!" at the start negates the expression. Renovate reads any other
// pattern as a glob. This check does not support a pattern that starts with "!".
// It reads the pattern as a glob, and it reads the "!" as a literal character.
export function patternToRegExp(pattern) {
  const form = isRegExpExpression(pattern)
    ? /^\/(.+)\/(i?)$/s.exec(pattern)
    : null;
  return form ? new RegExp(form[1], form[2]) : globToRegExp(pattern);
}

function describeManager(file, index, manager) {
  const label = manager.description ? ` (${manager.description})` : "";
  return `${file}: customManagers[${index}]${label} with managerFilePatterns ${JSON.stringify(manager.managerFilePatterns)}`;
}

// config: the parsed contents of one Renovate file. files: the repository paths.
// readFile: a function that returns the text of a path.
// The result is a list of failure messages. The check skips a manager that is not a
// regex manager or that the allowed list names.
export function findDeadManagers({
  file,
  config,
  files,
  readFile,
  allowed = CONSUMER_ONLY_MANAGERS,
}) {
  const failures = [];
  (config.customManagers ?? []).forEach((manager, index) => {
    if (manager.customType !== "regex") return;
    const strings = JSON.stringify(manager.matchStrings ?? []);
    if (
      allowed.some(
        (a) => a.file === file && JSON.stringify(a.matchStrings) === strings,
      )
    )
      return;
    const name = describeManager(file, index, manager);
    let patterns;
    let matchers;
    try {
      patterns = [manager.managerFilePatterns ?? []]
        .flat()
        .map(patternToRegExp);
      matchers = (manager.matchStrings ?? []).map(
        (source) => new RegExp(source, "g"),
      );
    } catch (error) {
      failures.push(
        `${name} has a pattern that does not compile: ${error.message}`,
      );
      return;
    }
    const candidates = files.filter((path) =>
      patterns.some((pattern) => pattern.test(path)),
    );
    if (candidates.length === 0) {
      failures.push(`${name} matches no file in the repository.`);
      return;
    }
    const found = candidates.some((path) => {
      const text = readFile(path);
      return matchers.some((matcher) => {
        matcher.lastIndex = 0;
        return matcher.test(text);
      });
    });
    if (!found) {
      failures.push(
        `${name} matches ${candidates.length} file(s), but no matchStrings entry matches in any of them.`,
      );
    }
  });
  return failures;
}

// Return the repository file that an extends entry points at, or null.
// The entry must start with github>marinatedconcrete/config// or
// local>marinatedconcrete/config//.
// Renovate uses an explicit .json, .jsonc, or .json5 extension as written.
// An entry with no extension names a .json file.
export function presetPath(entry) {
  const form = new RegExp(
    `^(?:github|local)>${REPOSITORY}//([^#:]+?)(\\.json[c5]?)?(?:#.*)?$`,
  ).exec(entry);
  return form ? `${form[1]}${form[2] ?? ".json"}` : null;
}

// Renovate reads extends at the top level and in nested objects, for example in a
// packageRules entry. A string value is one entry.
function extendsEntries(node) {
  if (Array.isArray(node)) return node.flatMap(extendsEntries);
  if (node === null || typeof node !== "object") return [];
  return Object.entries(node).flatMap(([key, value]) =>
    key === "extends" ? [value].flat() : extendsEntries(value),
  );
}

export function findMissingPresets({ file, config, files }) {
  const known = new Set(files);
  return extendsEntries(config).flatMap((entry) => {
    const path = presetPath(entry);
    if (path === null || known.has(path)) return [];
    return [
      `${file}: extends entry "${entry}" needs ${path}, which does not exist.`,
    ];
  });
}

// A matchFileNames value that holds one of these characters is a glob. The check compares
// only a plain name with the list of tracked files.
const GLOB_CHARACTERS = ["*", "?", "{", "[", "!"];

// A matchFileNames value that holds one of these two-character sequences is an extended
// glob. bash and minimatch read it as one pattern, such as "@(a|b)". The check skips the
// value before the literal lookup, so an extended glob cannot fail as a missing file.
const EXTENDED_GLOB_MARKERS = ["@(", "?(", "+(", "!(", "*("];

function hasExtendedGlobMarker(name) {
  return EXTENDED_GLOB_MARKERS.some((marker) => name.includes(marker));
}

// Each packageRules list of one config, in the order of the file. Renovate reads each list
// on its own, so a rule object can hold another list. The check reads every list that it
// finds, and it reads the rules of a list for another list as well.
export function matchFileNamesLists(config) {
  const found = [];
  const walk = (node) => {
    if (node === null || typeof node !== "object") return;
    for (const [name, value] of Object.entries(node)) {
      if (name !== "packageRules" || !Array.isArray(value)) {
        walk(value);
        continue;
      }
      found.push(value);
      for (const rule of value) walk(rule);
    }
  };
  walk(config);
  return found;
}

// Read the matchFileNames values of the packageRules objects in a config. A value that is
// not a string is skipped, because Renovate rejects it in the validator. The function reads
// every packageRules list at every level of the config, and it keeps the order of the file.
export function matchFileNamesEntries(config) {
  return matchFileNamesLists(config).flatMap((rules) =>
    rules.flatMap((rule) => {
      const value = rule?.matchFileNames;
      if (typeof value === "string") return [value];
      if (!Array.isArray(value)) return [];
      return value.filter((name) => typeof name === "string");
    }),
  );
}

// A name that holds a glob character or that is a regular expression is a pattern, so the
// check compares only an exact name with the list of tracked files. A pattern stays outside
// the check, because the script has no way to read the files that a pattern selects. A name
// that CONSUMER_ONLY_RULE_NAMES lists stays outside the check, because a shared preset can
// name a file that only consumer repositories have.
//
// files: the paths that git tracks. The comparison ignores case, because Renovate matches a
// plain path with nocase: true. The failure keeps the spelling that the rule holds.
export function findUntrackedFileNames({
  file,
  config,
  files,
  allowed = CONSUMER_ONLY_RULE_NAMES,
}) {
  const known = new Set(files.map((path) => path.toLowerCase()));
  return matchFileNamesEntries(config)
    .filter(
      (name) =>
        !known.has(name.toLowerCase()) &&
        !isRegExpExpression(name) &&
        !allowed.some((a) => a.file === file && a.matchFileNames === name) &&
        !GLOB_CHARACTERS.some((char) => name.includes(char)) &&
        !hasExtendedGlobMarker(name),
    )
    .map(
      (name) =>
        `${file}: packageRules matchFileNames entry "${name}" names a file that the repository does not track. Fix it or remove it.`,
    );
}

export function checkRenovateConfig({ configs, files, readFile }) {
  return configs.flatMap(({ file, config }) => [
    ...findDeadManagers({ file, config, files, readFile }),
    ...findMissingPresets({ file, config, files }),
    ...findUntrackedFileNames({ file, config, files }),
  ]);
}

function main() {
  const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
  const configs = files
    .filter((path) => CONFIG_FILES_PATTERN.test(path))
    .map((file) => ({ file, config: JSON.parse(readFileSync(file, "utf8")) }));
  const failures = checkRenovateConfig({
    configs,
    files,
    readFile: (path) => readFileSync(path, "utf8"),
  });
  for (const failure of failures) console.error(`FAIL: ${failure}`);
  if (failures.length > 0) process.exit(1);
  if (configs.length === 0) {
    console.error(
      "FAIL: No Renovate file found. Run the script from the repository root.",
    );
    process.exit(2);
  }
  console.log(`Checked ${configs.length} Renovate file(s). No problems found.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
