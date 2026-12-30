import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CONSUMER_ONLY_MANAGERS,
  CONSUMER_ONLY_RULE_NAMES,
  checkRenovateConfig,
  findDeadManagers,
  findMissingPresets,
  isRegExpExpression,
  findUntrackedFileNames,
  matchFileNamesEntries,
  patternToRegExp,
  presetPath,
} from "./renovate-checks.mjs";

const manager = (overrides) => ({
  customType: "regex",
  managerFilePatterns: ["/^a\\.yml$/"],
  matchStrings: ["version: (?<currentValue>.+)"],
  ...overrides,
});
const run = (customManagers, contents) =>
  findDeadManagers({
    file: "renovate.json",
    config: { customManagers },
    files: Object.keys(contents),
    readFile: (path) => contents[path],
  });

test("a regex string matches a path like Renovate does", () => {
  assert.ok(patternToRegExp("/^actions/.*\\.sh$/").test("actions/x/run.sh"));
  assert.ok(!patternToRegExp("/^actions/.*\\.sh$/").test("images/run.sh"));
  assert.ok(patternToRegExp("/readme/i").test("docs/README.md"));
});

test("a plain string is a glob", () => {
  assert.ok(patternToRegExp("**/*.yml").test("a/b/c.yml"));
  assert.ok(patternToRegExp("**/*.yml").test("c.yml"));
  assert.ok(!patternToRegExp("*.yml").test("a/c.yml"));
  assert.ok(patternToRegExp("a/{b,c}.json").test("a/c.json"));
  assert.ok(!patternToRegExp("a/{b,c}.json").test("a/d.json"));
  assert.ok(!patternToRegExp("a?.json").test("a.json"));
});

// A "**" that no "/" follows is the last part of a glob. Renovate reads it as
// any remaining text, so the part before it must match the whole path up to
// that point. renovate.json uses the form in ignorePaths: "**/node_modules/**".
// A "**/" inside a glob is not this form, so the test reads both forms.
test("a glob that ends in ** matches files at any depth", () => {
  assert.ok(patternToRegExp("**/node_modules/**").test("a/b/node_modules/x"));
  assert.ok(patternToRegExp("**/node_modules/**").test("node_modules/a/b"));
  assert.ok(!patternToRegExp("node_modules/**").test("a/node_modules/x"));
  assert.ok(patternToRegExp("node_modules/**").test("node_modules/a/b"));
});

// The script runs only when Node starts the file, so a test that calls
// checkRenovateConfig() would still pass if the block stopped calling main().
// Start the script in a temporary repository that has one Renovate file and
// no custom manager. The success message and exit 0 need the whole run, so the
// test covers the git file list, the JSON parse, and the final line together.
test("a run in a repository with one clean Renovate file reports it and exits 0", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "renovate-entry-"));
  try {
    const git = (...args) =>
      execFileSync("git", ["-C", dir, ...args], {
        encoding: "utf8",
        stdio: "pipe",
      });
    git("init", "--quiet");
    writeFileSync(path.join(dir, "renovate.json"), '{"customManagers":[]}\n');
    // Stage the file without committing. The check reads the tracked files
    // with git ls-files, and a staged file is listed, so the test does not
    // need a commit. That keeps it working when Git commit signing is on.
    git("add", "renovate.json");
    const result = spawnSync(
      process.execPath,
      [fileURLToPath(new URL("./renovate-checks.mjs", import.meta.url))],
      { cwd: dir, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.equal(
      result.stdout,
      "Checked 1 Renovate file(s). No problems found.\n",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The same fixture also proves that the CLI reads a matched file with
// readFileSync. A custom manager that matches a tracked a.yml passes only if
// the run reads that file and finds the text. The test controls the input, so
// the success does not depend on the preset names in the repository's
// renovate.json.
test("a run in a repository with a matching custom manager reports it and exits 0", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "renovate-entry-"));
  try {
    const git = (...args) =>
      execFileSync("git", ["-C", dir, ...args], {
        encoding: "utf8",
        stdio: "pipe",
      });
    git("init", "--quiet");
    writeFileSync(path.join(dir, "a.yml"), "version: 1\n");
    writeFileSync(
      path.join(dir, "renovate.json"),
      JSON.stringify({
        customManagers: [
          {
            customType: "regex",
            managerFilePatterns: ["/^a\\.yml$/"],
            matchStrings: ["version: (?<currentValue>.+)"],
          },
        ],
      }) + "\n",
    );
    git("add", "a.yml", "renovate.json");
    const result = spawnSync(
      process.execPath,
      [fileURLToPath(new URL("./renovate-checks.mjs", import.meta.url))],
      { cwd: dir, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.equal(
      result.stdout,
      "Checked 1 Renovate file(s). No problems found.\n",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a manager that finds a file and a match passes", () => {
  assert.deepEqual(run([manager({})], { "a.yml": "version: 1" }), []);
});

test("a manager whose patterns match no file fails and is named", () => {
  const [failure] = run([manager({ description: "Update tools" })], {
    "b.yml": "version: 1",
  });
  assert.match(failure, /renovate\.json: customManagers\[0\] \(Update tools\)/);
  assert.match(failure, /matches no file/);
});

// A manager that names no managerFilePatterns matches no file, because an
// empty list gives an empty set of candidates. The name has no managerFilePatterns
// value, as the script writes it, so the message shows the omitted value.
test("a manager with no managerFilePatterns matches no file", () => {
  const [failure] = run(
    [manager({ description: "Update tools", managerFilePatterns: undefined })],
    { "b.yml": "version: 1" },
  );
  assert.match(failure, /managerFilePatterns undefined/);
  assert.match(failure, /matches no file/);
  assert.doesNotMatch(failure, /matches \d+ file\(s\)/);
});

test("a manager that reads a glob with no slash after ** finds the file", () => {
  const contents = { "a.yml": "version: 1" };
  const managers = [
    manager({ managerFilePatterns: ["**/a.yml"] }),
    manager({ managerFilePatterns: ["**"] }),
  ];
  assert.deepEqual(run(managers, contents), []);
});

test("a manager whose matchStrings match no text fails", () => {
  const [failure] = run([manager({})], { "a.yml": "nothing here" });
  assert.match(failure, /customManagers\[0\]/);
  assert.match(failure, /no matchStrings entry matches/);
});

test("a manager with no matchStrings matches no text", () => {
  const [failure] = run([manager({ matchStrings: undefined })], {
    "a.yml": "version: 1",
  });
  assert.match(
    failure,
    /matches 1 file\(s\), but no matchStrings entry matches/,
  );
});

test("one matching matchStrings entry is enough", () => {
  const strings = ["zzz(?<currentValue>.+)", "version: (?<currentValue>.+)"];
  assert.deepEqual(
    run([manager({ matchStrings: strings })], { "a.yml": "version: 1" }),
    [],
  );
});

test("two managers with the same patterns both pass", () => {
  const contents = { "a.yml": "version: 1", "b.yml": "version: 2" };
  const both = manager({ managerFilePatterns: ["/\\.yml$/"] });
  assert.deepEqual(run([both, both], contents), []);
});

test("a pattern that does not compile fails", () => {
  const [failure] = run([manager({ matchStrings: ["("] })], {
    "a.yml": "x",
  });
  assert.match(failure, /does not compile/);
});

test("a manager on the consumer-only list is skipped", () => {
  const allowed = [
    {
      file: "renovate.json",
      matchStrings: ["version: (?<currentValue>.+)"],
      reason: "Test.",
    },
  ];
  const check = (file) =>
    findDeadManagers({
      file,
      config: { customManagers: [manager({})] },
      files: ["a.yml"],
      readFile: () => "nothing",
      allowed,
    });
  assert.deepEqual(check("renovate.json"), []);
  assert.equal(check("renovate/other.json").length, 1);
});

test("a second manager that reads the same files is not skipped", () => {
  const allowed = [
    {
      file: "renovate.json",
      matchStrings: ["version: (?<currentValue>.+)"],
      reason: "Test.",
    },
  ];
  const failures = findDeadManagers({
    file: "renovate.json",
    config: {
      customManagers: [manager({}), manager({ matchStrings: ["never"] })],
    },
    files: ["a.yml"],
    readFile: () => "nothing",
    allowed,
  });
  assert.equal(failures.length, 1);
  assert.match(failures[0], /customManagers\[1\]/);
  assert.match(failures[0], /no matchStrings entry matches/);
});

test("the real consumer-only list names real managers", () => {
  for (const { file, matchStrings, reason } of CONSUMER_ONLY_MANAGERS) {
    const config = JSON.parse(
      readFileSync(new URL(`../${file}`, import.meta.url), "utf8"),
    );
    assert.ok(
      config.customManagers.some(
        (m) => JSON.stringify(m.matchStrings) === JSON.stringify(matchStrings),
      ),
      `${file} has no manager with these matchStrings: ${matchStrings}`,
    );
    assert.ok(reason.length > 0);
  }
});

// The real list must name a rule that the preset file really holds. A list entry
// that names no rule would keep the check quiet without protecting a consumer.
test("the real consumer-only rule list names real rules", () => {
  for (const { file, matchFileNames, reason } of CONSUMER_ONLY_RULE_NAMES) {
    const config = JSON.parse(
      readFileSync(new URL(`../${file}`, import.meta.url), "utf8"),
    );
    assert.ok(
      (config.packageRules ?? []).some(
        (r) =>
          Array.isArray(r.matchFileNames) &&
          r.matchFileNames.includes(matchFileNames),
      ),
      `${file} has no packageRule with matchFileNames ${matchFileNames}`,
    );
    assert.ok(reason.length > 0);
  }
});

// A shared preset keeps a file name that only consumer repositories may have.
// The check skips the name when the list names it, and it still fails on another
// untracked name in the same file.
test("a consumer-only rule name is skipped and another name still fails", () => {
  const allowed = [
    {
      file: "renovate/devcontainer.json",
      matchFileNames: "a/Dockerfile",
      reason: "Test.",
    },
  ];
  const check = (file) =>
    findUntrackedFileNames({
      file,
      config: {
        packageRules: [{ matchFileNames: ["a/Dockerfile", "a/Gonefile"] }],
      },
      files: ["renovate.json"],
      allowed,
    });
  const failures = check("renovate/devcontainer.json");
  assert.equal(failures.length, 1);
  assert.match(failures[0], /a\/Gonefile/);
  assert.doesNotMatch(failures[0], /a\/Dockerfile/);
  assert.equal(check("renovate.json").length, 2);
});

test("a glob ignores case and a regular expression does not", () => {
  assert.ok(patternToRegExp("**/containerfile").test("images/a/Containerfile"));
  assert.ok(patternToRegExp("/^a\\.yml$/").test("a.yml"));
  assert.equal(patternToRegExp("/^a\\.yml$/").test("A.yml"), false);
});

test("a managerFilePatterns value that is a string is read as one pattern", () => {
  const [failure] = findDeadManagers({
    file: "renovate.json",
    config: {
      customManagers: [manager({ managerFilePatterns: "/^a\\.yml$/" })],
    },
    files: ["a.yml"],
    readFile: () => "nothing",
  });
  assert.match(failure, /no matchStrings entry matches/);
  assert.deepEqual(
    findDeadManagers({
      file: "renovate.json",
      config: {
        customManagers: [manager({ managerFilePatterns: "/^a\\.yml$/" })],
      },
      files: ["a.yml"],
      readFile: () => "version: 1",
    }),
    [],
  );
});

// The run checks the failures before it checks for a config. A repository that
// has a file with a dead manager exits 1 and names the manager. A repository
// with no Renovate file exits 2 at the next check, so the first check runs.
test("a run that finds a dead manager fails and names it", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "renovate-dead-"));
  try {
    const file = path.join(dir, "renovate.json");
    const config = {
      customManagers: [manager({ managerFilePatterns: ["/^missing\\.yml$/"] })],
    };
    writeFileSync(file, `${JSON.stringify(config)}\n`);
    execFileSync("git", ["-C", dir, "init", "--quiet"], { stdio: "pipe" });
    execFileSync("git", ["-C", dir, "add", "renovate.json"], { stdio: "pipe" });
    const result = spawnSync(
      process.execPath,
      [fileURLToPath(new URL("./renovate-checks.mjs", import.meta.url))],
      { cwd: dir, encoding: "utf8" },
    );
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^FAIL: /);
    assert.match(result.stderr, /matches no file in the repository\.\n$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a run that finds no Renovate file fails", () => {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./renovate-checks.mjs", import.meta.url))],
    { cwd: here, encoding: "utf8" },
  );
  assert.equal(result.status, 2);
  assert.match(result.stderr, /No Renovate file found/);
});

test("a manager of another type is ignored", () => {
  assert.deepEqual(run([manager({ customType: "jsonata" })], {}), []);
});

test("an entry for this repository gives a path", () => {
  const base = "marinatedconcrete/config//renovate/recommended";
  assert.equal(
    presetPath(`github>${base}#renovate-config-2.9.0`),
    "renovate/recommended.json",
  );
  assert.equal(presetPath(`local>${base}`), "renovate/recommended.json");
  assert.equal(
    presetPath(`github>${base}.json#tag`),
    "renovate/recommended.json",
  );
  assert.equal(
    presetPath(`github>${base}.json5#tag`),
    "renovate/recommended.json5",
  );
  assert.equal(
    presetPath(`github>${base}.jsonc`),
    "renovate/recommended.jsonc",
  );
});

test("other presets give no path", () => {
  assert.equal(presetPath(":semanticCommitScope(package)"), null);
  assert.equal(presetPath("helpers:pinGitHubActionDigestsToSemver"), null);
  assert.equal(presetPath("github>other/config//renovate/x#v1"), null);
  assert.equal(presetPath("marinatedconcrete/config//renovate/x"), null);
});

test("a missing preset file fails and names the entry", () => {
  const entry = "github>marinatedconcrete/config//renovate/doesnotexist#nope";
  const [failure] = findMissingPresets({
    file: "renovate.json",
    config: { extends: [entry, "config:best-practices"] },
    files: ["renovate/recommended.json"],
  });
  assert.match(failure, /doesnotexist#nope/);
  assert.match(failure, /renovate\/doesnotexist\.json,/);
});

test("an explicit extension must match the file that exists", () => {
  const check = (entry, files) =>
    findMissingPresets({
      file: "renovate.json",
      config: { extends: [entry] },
      files,
    });
  const base = "github>marinatedconcrete/config//renovate/recommended";
  const [failure] = check(`${base}.json5`, ["renovate/recommended.json"]);
  assert.match(failure, /needs renovate\/recommended\.json5,/);
  assert.deepEqual(check(`${base}.json5`, ["renovate/recommended.json5"]), []);
  assert.deepEqual(check(`${base}.json`, ["renovate/recommended.json"]), []);
});

test("an existing preset file passes", () => {
  assert.deepEqual(
    findMissingPresets({
      file: "renovate.json",
      config: {
        extends: ["github>marinatedconcrete/config//renovate/recommended#v1"],
      },
      files: ["renovate/recommended.json"],
    }),
    [],
  );
});

test("a file with no extends and no managers passes", () => {
  assert.deepEqual(
    checkRenovateConfig({
      configs: [{ file: "renovate.json", config: {} }],
      files: [],
      readFile: () => "",
    }),
    [],
  );
});

test("the combined check reports both rules", () => {
  const failures = checkRenovateConfig({
    configs: [
      {
        file: "renovate.json",
        config: {
          extends: ["local>marinatedconcrete/config//renovate/nope"],
          customManagers: [manager({})],
        },
      },
    ],
    files: ["b.yml"],
    readFile: () => "",
  });
  assert.equal(failures.length, 2);
});

test("an extends entry in a package rule or a nested object is checked", () => {
  const missing = (name) =>
    `github>marinatedconcrete/config//renovate/${name}#v1`;
  const failures = findMissingPresets({
    file: "renovate.json",
    config: {
      packageRules: [{ matchPackageNames: ["x"], extends: [missing("rule")] }],
      vulnerabilityAlerts: { extends: missing("alerts") },
    },
    files: [],
  });
  assert.equal(failures.length, 2);
  assert.match(failures[0], /needs renovate\/rule\.json,/);
  assert.match(failures[1], /needs renovate\/alerts\.json,/);
});

// Rule 3. A rename that leaves the old file name in a rule is silent, so the check
// reports the name that the repository does not track. The file is renovate.json,
// because CONSUMER_ONLY_RULE_NAMES exempts the devcontainer preset name.
test("a matchFileNames entry that names an untracked file fails", () => {
  const [failure] = findUntrackedFileNames({
    file: "renovate.json",
    config: {
      packageRules: [
        { matchFileNames: ["images/a/Dockerfile", "renovate.json"] },
      ],
    },
    files: ["renovate.json"],
  });
  assert.match(failure, /images\/a\/Dockerfile/);
  assert.match(failure, /does not track/);
});

// Renovate matches a glob with nocase: true, so it reads a plain name without
// regard to case. The lookup ignores case, so "containerfile" passes when git
// tracks "Containerfile", and the failure keeps the rule spelling.
test("a matchFileNames entry that differs from a tracked name only in case passes", () => {
  assert.deepEqual(
    findUntrackedFileNames({
      file: "renovate.json",
      config: {
        packageRules: [
          { matchFileNames: ["images/kairos-fedora/containerfile"] },
        ],
      },
      files: ["images/kairos-fedora/Containerfile", "renovate.json"],
    }),
    [],
  );
});

test("a matchFileNames entry that names a tracked file passes", () => {
  assert.deepEqual(
    findUntrackedFileNames({
      file: "renovate.json",
      config: {
        packageRules: [{ matchFileNames: ["images/e2fsprogs/Containerfile"] }],
      },
      files: ["images/e2fsprogs/Containerfile", "renovate.json"],
    }),
    [],
  );
});

// Renovate reads a glob with minimatch, and minimatch reads the bash extended
// glob forms "@(a|b)" and "+(a|b)" as one pattern. A value that holds one of
// these markers holds no plain file name, so the check must skip the value
// before the literal lookup. Without the skip, "@(justfile|package.json)"
// fails as a missing file even though it matches a tracked file.
test("an extended glob in matchFileNames is not reported", () => {
  assert.deepEqual(
    findUntrackedFileNames({
      file: "renovate.json",
      config: {
        packageRules: [
          {
            matchFileNames: [
              "@(justfile|package.json)",
              "+(justfile|package.json)",
              "?(justfile)",
              "!(justfile)",
              "*(@(justfile))",
            ],
          },
        ],
      },
      files: ["justfile", "package.json", "renovate.json"],
    }),
    [],
  );
});

// Renovate reads a value that starts with / and ends with / or /i as a regular
// expression. A regular expression holds no glob character, so the check must
// read the same form that patternToRegExp reads. Without the skip, a value
// such as "/^Dockerfile$/i" fails when no file with that literal name exists.
test("a regular expression in matchFileNames is not reported", () => {
  assert.deepEqual(
    findUntrackedFileNames({
      file: "renovate.json",
      config: {
        packageRules: [
          { matchFileNames: ["/^Dockerfile$/i", "/^Containerfile$/"] },
        ],
      },
      files: ["Dockerfile", "renovate.json"],
    }),
    [],
  );
});

// A leading slash alone is not enough. The anchored shape requires the value to
// start with / and end with / or /i, so a repository-relative path such as
// "/images/a/Dockerfile" is read as a file name and fails when it is untracked.
test("a leading slash does not hide a stale file name", () => {
  const [failure] = findUntrackedFileNames({
    file: "renovate.json",
    config: {
      packageRules: [{ matchFileNames: ["/images/a/Dockerfile"] }],
    },
    files: ["Dockerfile", "renovate.json"],
  });
  assert.match(failure, /\/images\/a\/Dockerfile/);
  assert.match(failure, /does not track/);
});

// The helper and patternToRegExp read one anchored shape, so a value that
// smuggles a file name into the body of the expression cannot hide behind the
// skip.
test("isRegExpExpression matches the same shape patternToRegExp reads", () => {
  assert.ok(isRegExpExpression("/^Dockerfile$/i"));
  assert.ok(isRegExpExpression("/^Containerfile$/"));
  assert.equal(isRegExpExpression("/^a$/g"), false);
  assert.equal(isRegExpExpression("/images/a/Dockerfile"), false);
  assert.equal(isRegExpExpression("a/b/c"), false);
  assert.equal(isRegExpExpression("./Dockerfile"), false);
  assert.equal(isRegExpExpression(""), false);
});

test("one matchFileNames string is read as one entry", () => {
  assert.deepEqual(
    matchFileNamesEntries({
      packageRules: [{ matchFileNames: "renovate.json" }, {}],
    }),
    ["renovate.json"],
  );
  assert.deepEqual(matchFileNamesEntries({}), []);
  assert.deepEqual(matchFileNamesEntries(undefined), []);
});

// Renovate reads each packageRules list on its own. A rule object can hold another list,
// and a list can hold a rule that holds another list, so the check reads every list that it
// finds. The flat reader stops at the first list and misses the name in a nested list.
test("a nested packageRules list is read at every level", () => {
  const failures = findUntrackedFileNames({
    file: "renovate.json",
    config: {
      packageRules: [
        {
          matchPackageNames: ["pnpm"],
          packageRules: [
            { matchFileNames: ["images/dev/Containerfile", "gone/Dockerfile"] },
            { packageRules: [{ matchFileNames: ["gone/Gonefile"] }] },
          ],
        },
        {
          vulnerabilityAlerts: {
            packageRules: [{ matchFileNames: ["gone/Afile"] }],
          },
        },
      ],
    },
    files: ["images/dev/Containerfile", "renovate.json"],
  });
  assert.equal(failures.length, 3);
  assert.match(failures[0], /gone\/Dockerfile/);
  assert.match(failures[1], /gone\/Gonefile/);
  assert.match(failures[2], /gone\/Afile/);
  assert.deepEqual(
    matchFileNamesEntries({
      packageRules: [
        { matchFileNames: ["a", 42] },
        { packageRules: [{ matchFileNames: "renovate.json" }] },
        null,
        { matchFileNames: 7 },
      ],
    }),
    ["a", "renovate.json"],
  );
});

test("a package rule with no matchFileNames passes", () => {
  assert.deepEqual(
    findUntrackedFileNames({
      file: "renovate.json",
      config: { packageRules: [{ matchPackageNames: ["pnpm"] }] },
      files: ["renovate.json"],
    }),
    [],
  );
});

test("the combined check reports the untracked file name", () => {
  const failures = checkRenovateConfig({
    configs: [
      {
        file: "renovate.json",
        config: {
          packageRules: [{ matchFileNames: ["images/a/Dockerfile"] }],
        },
      },
    ],
    files: ["renovate.json"],
    readFile: () => "",
  });
  assert.equal(failures.length, 1);
  assert.match(failures[0], /does not track/);
});

// The combined check must reach a nested list too. A rule that holds another list is a
// valid Renovate form, and the name in that list is silent when the check stops at the
// first list.
test("the combined check reports an untracked name in a nested packageRules list", () => {
  const failures = checkRenovateConfig({
    configs: [
      {
        file: "renovate.json",
        config: {
          packageRules: [
            { packageRules: [{ matchFileNames: ["images/a/Dockerfile"] }] },
          ],
        },
      },
    ],
    files: ["renovate.json"],
    readFile: () => "",
  });
  assert.equal(failures.length, 1);
  assert.match(failures[0], /images\/a\/Dockerfile/);
  assert.match(failures[0], /does not track/);
});

test("only the /regex/ and /regex/i forms are regular expressions", () => {
  assert.ok(patternToRegExp("/^A$/i").test("a"));
  assert.equal(patternToRegExp("/^a$/g").test("a"), false);
  assert.ok(patternToRegExp("/^a$/g").test("/^a$/g"));
});
