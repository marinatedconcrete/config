import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  UsageError,
  addCounts,
  checkComponents,
  checkTestDirs,
  suiteHasTest,
  badgeFiles,
  checkShellCoverage,
  coverageBadge,
  findOnPath,
  formatShellReport,
  kcovWrapper,
  listComponents,
  listTestDirs,
  main,
  mergeKcov,
  nodeCoverageArgs,
  optionValue,
  parseKcovReport,
  parseMatrixEntries,
  prepareKcov,
  runNodeSuite,
  runShellTests,
  sumLcov,
  testNameFor,
} from "./coverage-gate.mjs";

const base = {
  components: ["factorio", "pod-security/enforce-baseline", "redis"],
  testDirs: ["factorio", "pod-security-enforce-baseline"],
  matrixEntries: ["factorio", "pod-security-enforce-baseline"],
  allowlist: ["redis"],
};

test("a component with a test, a matrix entry, or an allowlist entry passes", () => {
  assert.deepEqual(checkComponents(base), []);
});

test("a nested component maps to the test name with a hyphen", () => {
  assert.equal(
    testNameFor("pod-security/enforce-baseline"),
    "pod-security-enforce-baseline",
  );
  assert.equal(testNameFor("factorio"), "factorio");
});

test("a test directory with a slash in its name does not satisfy a nested component", () => {
  const wrong = {
    ...base,
    testDirs: ["factorio", "pod-security/enforce-baseline"],
  };
  const errors = checkComponents(wrong);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /pod-security-enforce-baseline/);
});

test("a component with no test directory fails", () => {
  const errors = checkComponents({ ...base, testDirs: ["factorio"] });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /no test directory/);
  assert.match(errors[0], /pod-security-enforce-baseline/);
});

test("a component with no matrix entry fails", () => {
  const errors = checkComponents({ ...base, matrixEntries: ["factorio"] });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /no "pod-security-enforce-baseline" entry/);
});

test("an allowlist entry that has only a test fails and names the test file", () => {
  const errors = checkComponents({
    ...base,
    testDirs: [...base.testDirs, "redis"],
  });
  assert.equal(errors.length, 1);
  assert.match(
    errors[0],
    /"redis" is on the allowlist but has the test file "kustomization\/tests\/redis\/test.yml"/,
  );
});

test("an allowlist entry that has only a matrix entry fails and names the matrix entry", () => {
  const errors = checkComponents({
    ...base,
    matrixEntries: [...base.matrixEntries, "redis"],
  });
  assert.equal(errors.length, 1);
  assert.match(
    errors[0],
    /"redis" is on the allowlist but has a "redis" entry in the kustomization-test matrix of \.github\/workflows\/ci.yml/,
  );
});

test("an allowlist entry for a missing component fails", () => {
  const errors = checkComponents({ ...base, allowlist: ["redis", "gone"] });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /"gone" is not a component/);
});

test("a test directory with no component fails", () => {
  const errors = checkTestDirs({
    components: base.components,
    testDirs: [...base.testDirs, "unifi-network-application"],
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /"kustomization\/tests\/unifi-network-application"/);
  assert.match(errors[0], /has no component/);
});

test("a nested component matches its test directory for the test-directory check", () => {
  const errors = checkTestDirs({
    components: base.components,
    testDirs: base.testDirs,
  });
  assert.deepEqual(errors, []);
});

test("suiteHasTest uses the node glob match of the suite tests", () => {
  const { dir, root } = makeRepo(goodThresholds());
  try {
    const suite = goodThresholds().node[0];
    assert.equal(suiteHasTest(root, suite), true);
    assert.equal(
      suiteHasTest(root, { ...suite, tests: ["no-*.test.mjs"] }),
      false,
    );
    assert.equal(suiteHasTest(root, { ...suite, directory: "gone" }), false);
    // "a.test.mjs" is a glob that matches one path. The file "other-a.test.mjs"
    // is not a match for it, and a directory with that name is not a file.
    writeFileSync(path.join(root, "node/other-a.test.mjs"), "");
    writeFileSync(path.join(root, "node/a.test.mjs"), "");
    assert.equal(suiteHasTest(root, { ...suite, tests: ["a.test.mjs"] }), true);
    assert.equal(
      suiteHasTest(root, { ...suite, tests: ["b.test.mjs"] }),
      false,
    );
    rmSync(path.join(root, "node/a.test.mjs"));
    mkdirSync(path.join(root, "node/a.test.mjs"));
    assert.equal(
      suiteHasTest(root, { ...suite, tests: ["a.test.mjs"] }),
      false,
    );
    // A nested glob matches a file under a subdirectory, as node --test does.
    mkdirSync(path.join(root, "node/sub"));
    writeFileSync(path.join(root, "node/sub/n.test.mjs"), "");
    assert.equal(
      suiteHasTest(root, { ...suite, tests: ["**/*.test.mjs"] }),
      true,
    );
    assert.equal(
      suiteHasTest(root, { ...suite, tests: ["sub/*.test.mjs"] }),
      true,
    );
    assert.equal(
      suiteHasTest(root, { ...suite, tests: ["gone/*.test.mjs"] }),
      false,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("main passes a repository with a test file for each suite and a test directory for each component", () => {
  // The cases above check the text of a gate error. This case checks the exit
  // code. A new gate check that reports a false error turns the exit code of
  // this valid repository to 1.
  const { dir, root } = makeRepo(goodThresholds());
  try {
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, path.join(root, "shell/s.sh"));
    const result = withCapturedStderr(() =>
      asStandaloneGate(() =>
        main({
          root,
          argv: ["node", "gate.mjs"],
          pathEnv: `${stub}${path.delimiter}${process.env.PATH}`,
          uid: 1000,
        }),
      ),
    );
    assert.equal(result.value, 0, result.output);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The thresholds file holds an allowlist entry as an object with a name and a
// reason. A gate that gives checkComponents the entry itself, rather than its
// name, matches no component. Every check then repeats that mismatch.
function allowlistRepo() {
  const { dir, root } = makeRepo(
    goodThresholds({
      components: { allowlist: [{ name: "redis", reason: "A test" }] },
    }),
  );
  mkdirSync(path.join(root, "kustomization/components/redis"));
  writeFileSync(
    path.join(root, "kustomization/components/redis/kustomization.yml"),
    "resources: []\n",
  );
  const stub = path.join(dir, "stub");
  mkdirSync(stub);
  stubKcov(stub, path.join(root, "shell/s.sh"));
  return { dir, root, stub };
}

const withStubKcov = (stub) => ({
  pathEnv: `${stub}${path.delimiter}${process.env.PATH}`,
  uid: 1000,
});

test("main reads the name of an allowlist entry", () => {
  const { dir, root, stub } = allowlistRepo();
  const badges = path.join(dir, "badges");
  try {
    const code = asStandaloneGate(() =>
      main({
        root,
        argv: ["node", "gate.mjs", "--badge-dir", badges],
        ...withStubKcov(stub),
      }),
    );
    assert.equal(code, 0);
    assert.ok(existsSync(path.join(badges, "coverage.json")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A mapping that returns the whole entry also fails the test above. The entry
// is not a component, so the allowlist pass reports it as a missing component,
// and "redis" no longer lines up with its allowlist entry, so the component
// pass reports the missing test directory and matrix entry. This test gives
// checkComponents the whole entry, as such a gate does, and shows the mismatch.
test("a gate that gives checkComponents the whole allowlist entry fails", () => {
  assert.notDeepEqual(
    checkComponents({ ...base, allowlist: [{ name: "redis" }] }),
    [],
  );
});

const workflow = `jobs:
  kustomization-test:
    strategy:
      matrix:
        kustomization-test:
          - factorio
          - pod-security-enforce-baseline
  lint:
    runs-on: ubuntu-latest
`;

test("the matrix parser reads the plain list and stops at the next key", () => {
  assert.deepEqual(parseMatrixEntries(workflow), [
    "factorio",
    "pod-security-enforce-baseline",
  ]);
});

test("the matrix parser rejects a missing key, an empty list, and a quoted item", () => {
  assert.throws(
    () => parseMatrixEntries("jobs: {}\n"),
    /No "matrix: kustomization-test:"/,
  );
  assert.throws(
    () =>
      parseMatrixEntries(
        "      matrix:\n        kustomization-test:\n  lint:\n",
      ),
    /empty/,
  );
  assert.throws(
    () =>
      parseMatrixEntries(
        '      matrix:\n        kustomization-test:\n          - "a"\n',
      ),
    /Cannot parse/,
  );
});

test("sumLcov adds the LF and LH lines of every file", () => {
  const report =
    "TN:\nSF:a.mjs\nLF:10\nLH:7\nend_of_record\nSF:b.mjs\nLF:5\nLH:5\nend_of_record\n";
  assert.deepEqual(sumLcov(report), { found: 15, hit: 12 });
  assert.deepEqual(sumLcov(""), { found: 0, hit: 0 });
});

test("sumLcov ignores the FNF, FNH, BRF, and BRH lines", () => {
  assert.deepEqual(sumLcov("FNF:9\nFNH:9\nBRF:8\nBRH:8\nLF:4\nLH:1\n"), {
    found: 4,
    hit: 1,
  });
});

test("the badge has the shields endpoint format with one decimal", () => {
  assert.deepEqual(coverageBadge("node coverage", { found: 512, hit: 398 }), {
    schemaVersion: 1,
    label: "node coverage",
    message: "77.7%",
    color: "yellow",
  });
});

test("the badge color changes at 80 and 60 percent", () => {
  assert.equal(
    coverageBadge("node coverage", { found: 100, hit: 80 }).color,
    "brightgreen",
  );
  assert.equal(
    coverageBadge("node coverage", { found: 100, hit: 79 }).color,
    "yellow",
  );
  assert.equal(
    coverageBadge("node coverage", { found: 100, hit: 60 }).color,
    "yellow",
  );
  assert.equal(
    coverageBadge("node coverage", { found: 100, hit: 59 }).color,
    "red",
  );
});

test("the badge takes its label from the caller", () => {
  assert.equal(
    coverageBadge("shell coverage", { found: 10, hit: 5 }).label,
    "shell coverage",
  );
});

test("coverage.json counts the Node and shell lines as one total", () => {
  const badges = badgeFiles({
    node: { found: 100, hit: 85 },
    shell: { found: 517, hit: 330 },
  });
  assert.deepEqual(Object.keys(badges).sort(), [
    "coverage.json",
    "node-coverage.json",
    "shell-coverage.json",
  ]);
  assert.deepEqual(badges["coverage.json"], {
    schemaVersion: 1,
    label: "coverage",
    message: "67.3%",
    color: "yellow",
  });
  assert.equal(badges["node-coverage.json"].label, "node coverage");
  assert.equal(badges["node-coverage.json"].message, "85.0%");
  assert.equal(badges["shell-coverage.json"].label, "shell coverage");
  assert.equal(badges["shell-coverage.json"].message, "63.8%");
});

test("the coverage.json color comes from the combined lines", () => {
  const badges = badgeFiles({
    node: { found: 100, hit: 90 },
    shell: { found: 100, hit: 10 },
  });
  assert.equal(badges["node-coverage.json"].color, "brightgreen");
  assert.equal(badges["shell-coverage.json"].color, "red");
  assert.equal(badges["coverage.json"].message, "50.0%");
  assert.equal(badges["coverage.json"].color, "red");
});

test("the badge refuses a report with no line", () => {
  assert.throws(
    () => coverageBadge("node coverage", { found: 0, hit: 0 }),
    /no line/,
  );
  assert.throws(
    () => coverageBadge("node coverage", { found: Number.NaN, hit: 0 }),
    /no line/,
  );
});

const floors = {
  "actions/image-release-notes/release-notes.sh": 266,
  "scripts/publish-badge.sh": 27,
};
const shellFiles = [
  {
    path: "actions/image-release-notes/release-notes.sh",
    found: 281,
    hit: 208,
  },
  { path: "scripts/publish-badge.sh", found: 29, hit: 28 },
];

test("kcov report: each file gets a relative path and its line counts", () => {
  const report = JSON.stringify({
    files: [
      { file: "/r/scripts/b.sh", covered_lines: "28", total_lines: "29" },
      { file: "/r/a.sh", covered_lines: 3, total_lines: 4 },
    ],
  });
  assert.deepEqual(parseKcovReport(report, "/r"), [
    { path: "a.sh", found: 4, hit: 3 },
    { path: "scripts/b.sh", found: 29, hit: 28 },
  ]);
});

test("kcov report: a report with no file list, a bad count, or a file outside the root throws", () => {
  assert.throws(() => parseKcovReport("{}", "/r"), /no "files" list/);
  assert.throws(
    () =>
      parseKcovReport(
        JSON.stringify({
          files: [{ file: "/r/a.sh", covered_lines: "x", total_lines: 4 }],
        }),
        "/r",
      ),
    /no path or no line counts/,
  );
  assert.throws(
    () =>
      parseKcovReport(
        JSON.stringify({
          files: [{ file: "/other/a.sh", covered_lines: 1, total_lines: 4 }],
        }),
        "/r",
      ),
    /not in "\/r"/,
  );
  assert.throws(
    () =>
      parseKcovReport(
        JSON.stringify({
          files: [{ file: "/rr/a.sh", covered_lines: 1, total_lines: 4 }],
        }),
        "/r",
      ),
    /not in "\/r"/,
  );
});

test("shell check: a total at the minimum and files at their floors pass", () => {
  const files = [
    {
      path: "actions/image-release-notes/release-notes.sh",
      found: 266,
      hit: 133,
    },
    { path: "scripts/publish-badge.sh", found: 34, hit: 17 },
  ];
  assert.deepEqual(
    checkShellCoverage({ files, lines: 50, minFoundLines: floors }),
    [],
  );
});

test("shell check: a minimum or a floor that is not a number fails", () => {
  const errors = checkShellCoverage({
    files: [{ path: "a.sh", found: 10, hit: 0 }],
    lines: "63%",
    minFoundLines: { "a.sh": null },
  });
  assert.equal(errors.length, 2);
  assert.match(errors[0], /"shell.lines" must be a number/);
  assert.match(errors[1], /"a.sh" must be a whole number/);
  assert.equal(
    checkShellCoverage({
      files: [{ path: "a.sh", found: 10, hit: 0 }],
      lines: undefined,
      minFoundLines: { "a.sh": 1 },
    }).length,
    1,
  );
});

test("shell check: a total below the minimum fails and names both numbers", () => {
  const errors = checkShellCoverage({
    files: shellFiles,
    lines: 90,
    minFoundLines: floors,
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /76\.1%/);
  assert.match(errors[0], /minimum is 90%/);
});

test("shell check: a script below its floor fails and names the script and the kcov bug", () => {
  const errors = checkShellCoverage({
    files: [{ ...shellFiles[0], found: 162, hit: 125 }, shellFiles[1]],
    lines: 50,
    minFoundLines: floors,
  });
  assert.equal(errors.length, 1);
  assert.match(
    errors[0],
    /found 162 lines in "actions\/image-release-notes\/release-notes\.sh"/,
  );
  assert.match(errors[0], /floor is 266/);
  assert.match(errors[0], /kcov#519/);
});

test("shell check: a script with no floor fails, and a floor with no script fails", () => {
  const errors = checkShellCoverage({
    files: [...shellFiles, { path: "scripts/new.sh", found: 5, hit: 5 }],
    lines: 50,
    minFoundLines: { ...floors, "scripts/gone.sh": 4 },
  });
  assert.equal(errors.length, 2);
  assert.match(errors[0], /measured "scripts\/new\.sh".*no entry/);
  assert.match(errors[1], /entry for "scripts\/gone\.sh".*did not measure/);
});

test("shell check: an empty report fails with no division by zero", () => {
  const errors = checkShellCoverage({
    files: [],
    lines: 50,
    minFoundLines: {},
  });
  assert.deepEqual(errors, ["The kcov report has no line."]);
});

test("shell report: one line for each script and one for the total", () => {
  assert.equal(
    formatShellReport({ files: shellFiles, lines: 63, minFoundLines: floors }),
    [
      "actions/image-release-notes/release-notes.sh: 208 of 281 lines (74.0%). Floor: 266.",
      "scripts/publish-badge.sh: 28 of 29 lines (96.6%). Floor: 27.",
      "Total: 236 of 310 lines (76.1%). Minimum: 63%.",
    ].join("\n"),
  );
});

test("addCounts adds the found and hit counts of each part", () => {
  assert.deepEqual(
    addCounts([
      { found: 4, hit: 1 },
      { found: 6, hit: 5, path: "x" },
    ]),
    { found: 10, hit: 6 },
  );
  assert.deepEqual(addCounts([]), { found: 0, hit: 0 });
});

const REAL_BASH = existsSync("/usr/bin/bash") ? "/usr/bin/bash" : "/bin/bash";

function runWrapper({ rootName = "repo", args, env = {} }) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kcov-wrapper-"));
  const root = path.join(dir, rootName);
  mkdirSync(path.join(root, "scripts"), { recursive: true });
  const log = path.join(dir, "kcov.log");
  const fakeKcov = path.join(dir, "kcov");
  writeFileSync(
    fakeKcov,
    `#!${REAL_BASH}\nprintf '%s\\n' "$@" > ${JSON.stringify(log)}\nprintf '%s' "\${KCOV_WRAP_ACTIVE:-}" > ${JSON.stringify(`${log}.env`)}\nexit 7\n`,
  );
  chmodSync(fakeKcov, 0o755);
  const plain = path.join(root, "scripts", "plain.sh");
  writeFileSync(plain, '#!/usr/bin/env bash\necho ran-plain "$1"\nexit 3\n');
  const wrapper = path.join(dir, "bash");
  writeFileSync(
    wrapper,
    kcovWrapper({
      bash: REAL_BASH,
      kcov: fakeKcov,
      root,
      includePaths: [path.join(root, "scripts"), path.join(root, "other")],
      runsDir: path.join(dir, "runs dir"),
    }),
  );
  chmodSync(wrapper, 0o755);
  const result = spawnSync(wrapper, args(root, dir), {
    encoding: "utf8",
    env: { PATH: dir, ...env },
  });
  const logged = existsSync(log)
    ? readFileSync(log, "utf8").split("\n").filter(Boolean)
    : null;
  const wrapActive = existsSync(`${log}.env`)
    ? readFileSync(`${log}.env`, "utf8")
    : null;
  rmSync(dir, { recursive: true, force: true });
  return { ...result, logged, wrapActive, root, dir };
}

test("wrapper: with only PATH in the environment, a script of the repository runs under kcov with the include paths", () => {
  const result = runWrapper({
    args: (root) => [path.join(root, "scripts", "plain.sh"), "one"],
  });
  assert.equal(result.status, 7);
  assert.equal(result.wrapActive, "1", "kcov gets KCOV_WRAP_ACTIVE=1");
  assert.equal(
    result.logged[0],
    `--include-path=${path.join(result.root, "scripts")},${path.join(result.root, "other")}`,
  );
  assert.deepEqual(result.logged.slice(1, 3), [
    "--include-pattern=.sh",
    "--exclude-pattern=.test.sh",
  ]);
  assert.match(result.logged[3], /^.*\/runs dir\/run-\d+-\d+$/);
  assert.deepEqual(result.logged.slice(4), [
    path.join(result.root, "scripts", "plain.sh"),
    "one",
  ]);
});

test("wrapper: a call to a test script, an outside script, a command string, or a nested call runs the real bash", () => {
  const cases = [
    (root) => [path.join(root, "scripts", "plain.test.sh")],
    (root, dir) => [path.join(dir, "outside.sh")],
    () => ["-c", "echo ran-command"],
  ];
  for (const args of cases) {
    const result = runWrapper({
      args: (root, dir) => {
        writeFileSync(
          path.join(root, "scripts", "plain.test.sh"),
          "echo ran-test\n",
        );
        writeFileSync(path.join(dir, "outside.sh"), "echo ran-outside\n");
        return args(root, dir);
      },
    });
    assert.equal(result.logged, null);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^ran-(test|outside|command)\n$/);
  }
  const nested = runWrapper({
    args: (root) => [path.join(root, "scripts", "plain.sh"), "two"],
    env: { KCOV_WRAP_ACTIVE: "1" },
  });
  assert.equal(nested.logged, null);
  assert.equal(nested.status, 3);
  assert.equal(nested.stdout, "ran-plain two\n");
});

test("wrapper: a root path with a space and a quote still matches", () => {
  const result = runWrapper({
    rootName: "my 'repo",
    args: (root) => [path.join(root, "scripts", "plain.sh")],
  });
  assert.equal(result.status, 7);
  assert.equal(
    result.logged.at(-1),
    path.join(result.root, "scripts", "plain.sh"),
  );
});

const asRoot = process.getuid?.() === 0;

// The stub has no bash, so it starts through /usr/bin/env bash. A stub
// directory therefore needs bash on PATH after it, which a whole process
// environment supplies. A PATH of only the stub directory does not.
function stubKcov(dir, coveredFile) {
  const kcov = path.join(dir, "kcov");
  writeFileSync(
    kcov,
    `#!/usr/bin/env bash
if [[ $1 == --merge ]]; then
  mkdir -p "$2/kcov-merged"
  touch "$2/kcov-merged/index.html"
  printf '%s' ${JSON.stringify(JSON.stringify({ files: [{ file: coveredFile, total_lines: 1, covered_lines: 1 }] }))} > "$2/kcov-merged/coverage.json"
  exit 0
fi
mkdir -p "$4"
shift 4
exec ${REAL_BASH} "$@"
`,
  );
  chmodSync(kcov, 0o755);
}

// The PATH of the missing-kcov case holds no kcov. A stub directory holds a
// kcov file, so it cannot stand in for a machine without kcov.
function checkNoKcov(dir) {
  assert.equal(findOnPath("kcov", dir), null);
}

function withSentinels(parent) {
  const names = ["bin", "runs", "report"].map((name) =>
    path.join(parent, name, "sentinel"),
  );
  for (const name of names) {
    mkdirSync(path.dirname(name), { recursive: true });
    writeFileSync(name, "keep\n");
  }
  return names;
}

test(
  "prepareKcov makes a new directory and keeps the files that are already in the parent",
  { skip: asRoot },
  () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "kcov-prepare-"));
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, "/none");
    const parent = path.join(dir, "keep");
    const sentinels = withSentinels(parent);
    const savedPath = process.env.PATH;
    process.env.PATH = `${stub}${path.delimiter}${savedPath}`;
    try {
      const kcov = prepareKcov(dir, { minFoundLines: { "s.sh": 1 } }, parent);
      assert.equal(kcov.error, undefined);
      for (const sentinel of sentinels) {
        assert.equal(readFileSync(sentinel, "utf8"), "keep\n", sentinel);
      }
      assert.equal(path.dirname(path.dirname(kcov.runsDir)), parent);
      assert.notEqual(path.dirname(kcov.runsDir), parent);
    } finally {
      process.env.PATH = savedPath;
      rmSync(dir, { recursive: true, force: true });
    }
  },
);

test(
  "CLI: --kcov-dir keeps the files that are already in the directory and prints the path of the new report",
  { skip: asRoot },
  () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "kcov-cli-"));
    const root = path.join(dir, "repo");
    for (const sub of [
      "scripts",
      "kustomization/components",
      "kustomization/tests",
      ".github/workflows",
    ]) {
      mkdirSync(path.join(root, sub), { recursive: true });
    }
    writeFileSync(
      path.join(root, "scripts", "coverage-gate.mjs"),
      readFileSync(
        fileURLToPath(new URL("./coverage-gate.mjs", import.meta.url)),
      ),
    );
    writeFileSync(
      path.join(root, ".github", "workflows", "ci.yml"),
      "    matrix:\n      kustomization-test:\n        - x\n",
    );
    writeFileSync(
      path.join(root, ".coverage-thresholds.json"),
      JSON.stringify({
        node: [],
        shell: { lines: 0, tests: ["t.test.sh"], minFoundLines: { "s.sh": 1 } },
        components: { allowlist: [] },
      }),
    );
    writeFileSync(path.join(root, "s.sh"), "echo measured\n");
    writeFileSync(
      path.join(root, "t.test.sh"),
      `bash ${JSON.stringify(path.join(root, "s.sh"))}\n`,
    );
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, path.join(root, "s.sh"));
    const parent = path.join(dir, "keep");
    const sentinels = withSentinels(parent);
    try {
      const result = spawnSync(
        process.execPath,
        [path.join(root, "scripts", "coverage-gate.mjs"), "--kcov-dir", parent],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            PATH: `${stub}${path.delimiter}${process.env.PATH}`,
          },
        },
      );
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.match(result.stdout, /measured/);
      for (const sentinel of sentinels) {
        assert.equal(readFileSync(sentinel, "utf8"), "keep\n", sentinel);
      }
      const report = result.stdout.match(/^Report: (.+)$/m)?.[1];
      assert.ok(report, "the gate prints the report path");
      assert.ok(existsSync(report), report);
      assert.ok(report.startsWith(`${parent}${path.sep}kcov-`), report);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);

// The entry block runs only when Node starts the file. So a test that calls
// main() would still pass if the block stopped calling it or stopped setting
// the exit code. Start the script as a child process. An option with no value
// makes main() print the usage and return before it reads a file or a network.
test("CLI: an option with no value prints the usage and exits 2", () => {
  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./coverage-gate.mjs", import.meta.url)),
      "--kcov-dir",
    ],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stdout, "");
  assert.match(
    result.stderr,
    /^Usage: node scripts\/coverage-gate\.mjs \[--badge-dir DIR\] \[--kcov-dir DIR\]$/m,
  );
});

test("optionValue returns null when the option is absent and its value when it is present", () => {
  assert.equal(optionValue("--badge-dir", ["node", "gate.mjs"]), null);
  assert.equal(
    optionValue("--badge-dir", ["node", "gate.mjs", "--badge-dir", "/tmp/x"]),
    "/tmp/x",
  );
});

test("optionValue throws a UsageError when the option has no value", () => {
  assert.throws(
    () => optionValue("--kcov-dir", ["node", "--kcov-dir"]),
    (error) =>
      error instanceof UsageError &&
      /Usage: node scripts\/coverage-gate.mjs/.test(error.message),
  );
  assert.throws(
    () => optionValue("--kcov-dir", ["node", "--kcov-dir", ""]),
    UsageError,
  );
});

function tempDir(prefix) {
  return mkdtempSync(path.join(os.tmpdir(), prefix));
}

// The environment of a gate that runs on its own. The test runner sets
// NODE_TEST_CONTEXT for a test file, and node --test then skips a test file
// that this variable names. Remove it for a child run.
function gateEnv() {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

// Run a function with the environment of a standalone gate run.
function asStandaloneGate(fn) {
  const saved = process.env.NODE_TEST_CONTEXT;
  delete process.env.NODE_TEST_CONTEXT;
  try {
    return fn();
  } finally {
    if (saved !== undefined) process.env.NODE_TEST_CONTEXT = saved;
  }
}

// Run a function with the environment of a standalone gate run and return its
// return value with everything it wrote to stderr.
function withCapturedStderr(fn) {
  const write = process.stderr.write.bind(process.stderr);
  let output = "";
  process.stderr.write = (chunk) => {
    output += chunk;
    return true;
  };
  try {
    return { value: fn(), output };
  } finally {
    process.stderr.write = write;
  }
}

test("findOnPath returns null for a name that no PATH entry holds", () => {
  const dir = tempDir("path-miss-");
  try {
    assert.equal(findOnPath("kcov", dir), null);
    assert.equal(findOnPath("kcov", ""), null);
    assert.equal(findOnPath("kcov", `${dir}${path.delimiter}`), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("findOnPath skips an entry that is a directory, a file that is not executable, and an empty entry", () => {
  const dir = tempDir("path-bad-");
  try {
    mkdirSync(path.join(dir, "kcov"));
    assert.equal(findOnPath("kcov", dir), null);
    writeFileSync(path.join(dir, "bash"), "#!/bin/sh\n");
    assert.equal(findOnPath("bash", `${dir}`), null);
    const full = path.join(dir, "bash");
    chmodSync(full, 0o755);
    assert.equal(
      findOnPath("bash", `${path.delimiter}${dir}${path.delimiter}`),
      full,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("prepareKcov returns an error and makes no directory when kcov, bash, or a non-root user is missing", () => {
  const dir = tempDir("prepare-miss-");
  try {
    const parent = path.join(dir, "keep");
    const empty = path.join(dir, "empty");
    mkdirSync(empty);
    checkNoKcov(empty);
    const noKcov = prepareKcov(dir, { minFoundLines: { "s.sh": 1 } }, parent, {
      pathEnv: empty,
      uid: 1000,
    });
    assert.match(noKcov.error, /kcov is not on PATH/);
    assert.equal(existsSync(parent), false);

    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, "/none");
    const noBash = prepareKcov(dir, { minFoundLines: { "s.sh": 1 } }, parent, {
      pathEnv: stub,
      uid: 1000,
    });
    assert.equal(noBash.error, "bash is not on PATH.");

    const full = path.join(dir, "full");
    mkdirSync(full);
    stubKcov(full, "/none");
    symlinkSync(REAL_BASH, path.join(full, "bash"));
    const asRootAgain = prepareKcov(
      dir,
      { minFoundLines: { "s.sh": 1 } },
      parent,
      { pathEnv: full, uid: 0 },
    );
    assert.match(asRootAgain.error, /cannot trace bash as root/);
    assert.equal(existsSync(parent), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("nodeCoverageArgs adds the lcov reporters only when a file is given", () => {
  const suite = {
    include: ["*.mjs"],
    exclude: ["*.test.mjs"],
    lines: 1,
    branches: 2,
    functions: 3,
    tests: ["*.test.mjs"],
  };
  const plain = nodeCoverageArgs(suite, undefined);
  assert.ok(plain.includes("--test-coverage-include=*.mjs"));
  assert.ok(plain.includes("--test-coverage-exclude=*.test.mjs"));
  assert.ok(plain.includes("--test-coverage-lines=1"));
  assert.ok(plain.includes("--test-coverage-branches=2"));
  assert.ok(plain.includes("--test-coverage-functions=3"));
  assert.equal(plain.includes("--test-reporter=lcov"), false);
  assert.equal(plain.at(-1), "*.test.mjs");

  const withLcov = nodeCoverageArgs(suite, "/tmp/x.info");
  assert.deepEqual(withLcov.slice(-5), [
    "--test-reporter=spec",
    "--test-reporter-destination=stdout",
    "--test-reporter=lcov",
    "--test-reporter-destination=/tmp/x.info",
    "*.test.mjs",
  ]);
  assert.ok(withLcov.includes("--test-reporter=lcov"));
  assert.equal(withLcov.length, plain.length + 4);
});

test("runShellTests names each test that fails and returns no error for a test that passes", () => {
  const dir = tempDir("shell-tests-");
  try {
    writeFileSync(path.join(dir, "pass.test.sh"), "exit 0\n");
    writeFileSync(path.join(dir, "fail.test.sh"), "exit 9\n");
    assert.deepEqual(runShellTests(dir, ["pass.test.sh"], gateEnv()), []);
    assert.deepEqual(
      runShellTests(dir, ["pass.test.sh", "fail.test.sh"], gateEnv()),
      ['The shell test "fail.test.sh" failed (exit code 9).'],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("mergeKcov throws when kcov recorded no run", () => {
  const dir = tempDir("merge-empty-");
  try {
    const runsDir = path.join(dir, "runs");
    mkdirSync(runsDir);
    assert.throws(
      () => mergeKcov({ kcov: "/bin/false", kcovDir: dir, runsDir }, dir),
      /kcov recorded no run/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("mergeKcov throws when kcov cannot merge the runs", () => {
  const dir = tempDir("merge-fail-");
  try {
    const runsDir = path.join(dir, "runs");
    mkdirSync(runsDir);
    writeFileSync(path.join(runsDir, "run-1"), "");
    const kcov = path.join(dir, "kcov");
    writeFileSync(kcov, `#!${REAL_BASH}\nprintf 'no disk' >&2\nexit 5\n`);
    chmodSync(kcov, 0o755);
    assert.throws(
      () => mergeKcov({ kcov, kcovDir: dir, runsDir }, dir),
      /could not merge the runs \(exit code 5\)\. no disk/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("runNodeSuite names the suite and its thresholds when a test fails", () => {
  const dir = tempDir("node-suite-");
  try {
    writeFileSync(
      path.join(dir, "broken.test.mjs"),
      'import test from "node:test";\ntest("broken", () => {\n  throw new Error("red");\n});\n',
    );
    const errors = runNodeSuite(
      dir,
      {
        name: "unit",
        directory: ".",
        include: ["*.mjs"],
        exclude: ["*.test.mjs"],
        lines: 0,
        branches: 0,
        functions: 0,
        tests: ["broken.test.mjs"],
      },
      undefined,
      gateEnv(),
    );
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^Suite "unit" failed \(exit code 1\)\./);
    assert.match(errors[0], /"lines":0,"branches":0,"functions":0/);
    writeFileSync(
      path.join(dir, "ok.test.mjs"),
      'import test from "node:test";\nimport assert from "node:assert/strict";\ntest("ok", () => assert.equal(1, 1));\n',
    );
    assert.deepEqual(
      runNodeSuite(
        dir,
        {
          name: "unit",
          directory: ".",
          include: ["*.mjs"],
          exclude: ["*.test.mjs"],
          lines: 0,
          branches: 0,
          functions: 0,
          tests: ["ok.test.mjs"],
        },
        undefined,
        gateEnv(),
      ).length,
      0,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A suite that cannot start has no exit code, so the message must name the
// spawn error and not say exit code null. The copy of node has no execute bit,
// which makes spawnSync fail with EACCES before any test runs.
test("runNodeSuite names the spawn error when the runner cannot start", () => {
  const dir = tempDir("node-spawn-");
  try {
    const fake = path.join(dir, "node");
    writeFileSync(fake, "#!/usr/bin/env bash\nexit 0\n", { mode: 0o644 });
    const saved = process.execPath;
    let errors;
    try {
      Object.defineProperty(process, "execPath", {
        value: fake,
        configurable: true,
      });
      errors = runNodeSuite(
        dir,
        {
          name: "unit",
          directory: ".",
          include: ["*.mjs"],
          exclude: ["*.test.mjs"],
          lines: 1,
          branches: 2,
          functions: 3,
          tests: ["ok.test.mjs"],
        },
        undefined,
        gateEnv(),
      );
    } finally {
      Object.defineProperty(process, "execPath", {
        value: saved,
        configurable: true,
      });
    }
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^Suite "unit" failed \(.*EACCES.*\)\./);
    assert.match(errors[0], /"lines":1,"branches":2,"functions":3/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("shell report: a file and a total with no measured line print 0.0", () => {
  assert.equal(
    formatShellReport({
      files: [{ path: "scripts/gone.sh", found: 0, hit: 0 }],
      lines: 0,
      minFoundLines: {},
    }),
    [
      "scripts/gone.sh: 0 of 0 lines (0.0%). Floor: none.",
      "Total: 0 of 0 lines (0.0%). Minimum: 0%.",
    ].join("\n"),
  );
});

test("prepareKcov fills the PATH and the user id defaults from the process", () => {
  const dir = tempDir("prepare-default-");
  const stub = path.join(dir, "stub");
  mkdirSync(stub);
  writeFileSync(path.join(stub, "kcov"), `#!${REAL_BASH}\nexit 0\n`, {
    mode: 0o755,
  });
  writeFileSync(path.join(stub, "bash"), `#!${REAL_BASH}\nexit 0\n`, {
    mode: 0o755,
  });
  const parent = path.join(dir, "keep");
  const savedPath = process.env.PATH;
  const savedGetuid = process.getuid;
  try {
    process.env.PATH = stub;
    Object.defineProperty(process, "getuid", {
      value: () => 1000,
      configurable: true,
    });
    const nonRoot = prepareKcov(dir, { minFoundLines: { "s.sh": 1 } }, parent);
    assert.equal(nonRoot.error, undefined, JSON.stringify(nonRoot));
    assert.ok(nonRoot.kcovDir, Object.keys(nonRoot));
    assert.equal(nonRoot.kcov, path.join(stub, "kcov"));
    rmSync(parent, { recursive: true, force: true });
    Object.defineProperty(process, "getuid", {
      value: () => 0,
      configurable: true,
    });
    const asRoot = prepareKcov(dir, { minFoundLines: { "s.sh": 1 } }, parent);
    assert.match(asRoot.error, /cannot trace bash as root/);
    assert.equal(existsSync(parent), false);
  } finally {
    process.env.PATH = savedPath;
    Object.defineProperty(process, "getuid", {
      value: savedGetuid,
      configurable: true,
    });
    rmSync(dir, { recursive: true, force: true });
  }
});

// Make a small repository that the gate can check.
function makeRepo(thresholds) {
  const dir = tempDir("gate-repo-");
  const root = path.join(dir, "repo");
  for (const sub of [
    "node",
    "shell",
    "kustomization/components/factorio",
    "kustomization/tests/factorio",
    ".github/workflows",
  ]) {
    mkdirSync(path.join(root, sub), { recursive: true });
  }
  writeFileSync(
    path.join(root, ".coverage-thresholds.json"),
    JSON.stringify(thresholds),
  );
  writeFileSync(
    path.join(root, ".github/workflows/ci.yml"),
    "    matrix:\n      kustomization-test:\n        - factorio\n",
  );
  writeFileSync(
    path.join(root, "kustomization/components/factorio/kustomization.yml"),
    "resources: []\n",
  );
  writeFileSync(
    path.join(root, "kustomization/tests/factorio/test.yml"),
    "---\n",
  );
  writeFileSync(path.join(root, "node/a.mjs"), "export const a = 1;\n");
  writeFileSync(
    path.join(root, "node/a.test.mjs"),
    'import test from "node:test";\nimport assert from "node:assert/strict";\nimport { a } from "./a.mjs";\ntest("a", () => assert.equal(a, 1));\n',
  );
  writeFileSync(path.join(root, "shell/s.sh"), "echo measured\n");
  writeFileSync(
    path.join(root, "shell/t.test.sh"),
    `bash ${JSON.stringify(path.join(root, "shell", "s.sh"))}\n`,
  );
  return { dir, root };
}

// The thresholds of a repository that passes. Each suite points at the
// directory that holds it.
function goodThresholds(overrides = {}) {
  return {
    node: [
      {
        name: "unit",
        directory: "node",
        tests: ["*.test.mjs"],
        include: ["*.mjs"],
        exclude: ["*.test.mjs"],
        lines: 100,
        branches: 100,
        functions: 100,
      },
    ],
    shell: {
      lines: 100,
      tests: ["shell/t.test.sh"],
      minFoundLines: { "shell/s.sh": 1 },
    },
    components: { allowlist: [] },
    ...overrides,
  };
}

test("listComponents finds each kustomization file and its directory", () => {
  const { dir, root } = makeRepo(goodThresholds());
  try {
    assert.deepEqual(listComponents(root), ["factorio"]);
    assert.deepEqual(listTestDirs(root), ["factorio"]);
    mkdirSync(path.join(root, "kustomization/tests/empty"));
    writeFileSync(path.join(root, "kustomization/tests/empty/keep"), "");
    mkdirSync(path.join(root, "kustomization/tests/no-test"));
    assert.deepEqual(listTestDirs(root), ["factorio"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("main returns 2 and prints the usage when an option has no value", () => {
  const { dir, root } = makeRepo(goodThresholds());
  try {
    assert.equal(
      asStandaloneGate(() =>
        main({ root, argv: ["node", "gate.mjs", "--kcov-dir"] }),
      ),
      2,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("main returns 1 without a badge when kcov is not on PATH", () => {
  const { dir, root } = makeRepo(goodThresholds());
  const badges = path.join(dir, "badges");
  const empty = path.join(dir, "empty");
  mkdirSync(empty);
  checkNoKcov(empty);
  try {
    const code = asStandaloneGate(() =>
      main({
        root,
        argv: ["node", "gate.mjs", "--badge-dir", badges],
        pathEnv: empty,
        uid: 1000,
      }),
    );
    assert.equal(code, 1);
    assert.equal(existsSync(badges), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("main returns 1 when a Node test fails", () => {
  const { dir, root } = makeRepo(goodThresholds());
  try {
    writeFileSync(
      path.join(root, "node/broken.test.mjs"),
      'import test from "node:test";\ntest("broken", () => {\n  throw new Error("red");\n});\n',
    );
    // A working kcov, so the Node failure is the only failure.
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, path.join(root, "shell/s.sh"));
    const code = asStandaloneGate(() =>
      main({
        root,
        argv: ["node", "gate.mjs", "--badge-dir", path.join(dir, "badges")],
        pathEnv: `${stub}${path.delimiter}${process.env.PATH}`,
        uid: 1000,
      }),
    );
    assert.equal(code, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The fixture keeps its call to the measured script and exits 9 after it, so
// the stub kcov records a run. mergeKcov then succeeds and the shell failure
// is the only error main can report.
test("main returns 1 when a shell test fails and the merge succeeds", () => {
  const { dir, root } = makeRepo(goodThresholds());
  try {
    writeFileSync(
      path.join(root, "shell/t.test.sh"),
      `bash ${JSON.stringify(path.join(root, "shell", "s.sh"))}\nexit 9\n`,
    );
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, path.join(root, "shell/s.sh"));
    const { value: code, output } = asStandaloneGate(() =>
      withCapturedStderr(() =>
        main({
          root,
          argv: ["node", "gate.mjs"],
          pathEnv: `${stub}${path.delimiter}${process.env.PATH}`,
          uid: 1000,
        }),
      ),
    );
    assert.equal(code, 1);
    assert.match(
      output,
      /Coverage gate failed:\n- The shell test "shell\/t\.test\.sh" failed \(exit code 9\)\.\n$/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A kcov that runs a script in bash and fails only on --merge.
function stubKcovMergeFailure(dir) {
  const kcov = path.join(dir, "kcov");
  writeFileSync(
    kcov,
    `#!${REAL_BASH}
if [[ $1 == --merge ]]; then
  printf 'cannot merge' >&2
  exit 6
fi
mkdir -p "$4"
shift 4
exec ${REAL_BASH} "$@"
`,
  );
  chmodSync(kcov, 0o755);
}

test("main returns 1 when kcov cannot merge the runs and the shell tests pass", () => {
  const { dir, root } = makeRepo(goodThresholds());
  try {
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcovMergeFailure(stub);
    const code = asStandaloneGate(() =>
      main({
        root,
        argv: ["node", "gate.mjs"],
        pathEnv: `${stub}${path.delimiter}${process.env.PATH}`,
        uid: 1000,
      }),
    );
    assert.equal(code, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("main returns 1 when a component has no test and no matrix entry", () => {
  const { dir, root } = makeRepo(goodThresholds());
  try {
    mkdirSync(path.join(root, "kustomization/components/redis"));
    writeFileSync(
      path.join(root, "kustomization/components/redis/kustomization.yml"),
      "resources: []\n",
    );
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, path.join(root, "shell/s.sh"));
    const code = asStandaloneGate(() =>
      main({
        root,
        argv: ["node", "gate.mjs"],
        pathEnv: `${stub}${path.delimiter}${process.env.PATH}`,
        uid: 1000,
      }),
    );
    assert.equal(code, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("main returns 1 and names the suite that runs no test", () => {
  // A suite whose glob matches no file prints "Coverage gate passed" and
  // returns 0 without a check. This case is the reviewer report on #1463.
  const thresholds = goodThresholds();
  thresholds.node.push({
    name: "empty",
    directory: "node",
    tests: ["missing-*.test.mjs"],
    include: ["*.mjs"],
    exclude: ["*.test.mjs"],
    lines: 0,
    branches: 0,
    functions: 0,
  });
  const { dir, root } = makeRepo(thresholds);
  try {
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, path.join(root, "shell/s.sh"));
    const result = withCapturedStderr(() =>
      asStandaloneGate(() =>
        main({
          root,
          argv: ["node", "gate.mjs"],
          pathEnv: `${stub}${path.delimiter}${process.env.PATH}`,
          uid: 1000,
        }),
      ),
    );
    assert.equal(result.value, 1);
    assert.match(result.output, /"empty"/);
    assert.match(result.output, /has no test file/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("main returns 1 when a test directory has no component", () => {
  const { dir, root } = makeRepo(goodThresholds());
  try {
    mkdirSync(
      path.join(root, "kustomization/tests/unifi-network-application"),
      {
        recursive: true,
      },
    );
    writeFileSync(
      path.join(root, "kustomization/tests/unifi-network-application/test.yml"),
      "---\n",
    );
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, path.join(root, "shell/s.sh"));
    const code = asStandaloneGate(() =>
      main({
        root,
        argv: ["node", "gate.mjs"],
        pathEnv: `${stub}${path.delimiter}${process.env.PATH}`,
        uid: 1000,
      }),
    );
    assert.equal(code, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("main returns 1 when no coverage thresholds file exists", () => {
  const { dir, root } = makeRepo(goodThresholds());
  try {
    rmSync(path.join(root, ".coverage-thresholds.json"));
    assert.throws(
      () => asStandaloneGate(() => main({ root, argv: ["node", "gate.mjs"] })),
      { code: "ENOENT" },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("main returns 0 and writes the three badges when every check passes", () => {
  const { dir, root } = makeRepo(goodThresholds());
  const badges = path.join(dir, "badges");
  try {
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, path.join(root, "shell/s.sh"));
    const code = asStandaloneGate(() =>
      main({
        root,
        argv: ["node", "gate.mjs", "--badge-dir", badges],
        pathEnv: `${stub}${path.delimiter}${process.env.PATH}`,
        uid: 1000,
      }),
    );
    assert.equal(code, 0);
    for (const name of [
      "coverage.json",
      "node-coverage.json",
      "shell-coverage.json",
    ]) {
      const badge = JSON.parse(readFileSync(path.join(badges, name), "utf8"));
      assert.equal(badge.schemaVersion, 1, name);
      assert.match(badge.message, /^\d+\.\d%$/, name);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("main keeps the kcov report and its new directory when --kcov-dir is given", () => {
  const { dir, root } = makeRepo(goodThresholds());
  const parent = path.join(dir, "keep");
  try {
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, path.join(root, "shell/s.sh"));
    const code = asStandaloneGate(() =>
      main({
        root,
        argv: ["node", "gate.mjs", "--kcov-dir", parent],
        pathEnv: `${stub}${path.delimiter}${process.env.PATH}`,
        uid: 1000,
      }),
    );
    assert.equal(code, 0);
    const kcovDirs = readdirSync(parent);
    assert.equal(kcovDirs.length, 1);
    assert.ok(existsSync(path.join(parent, kcovDirs[0], "runs")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("main returns 1 and names the cause when the CI file has no matrix key", () => {
  const { dir, root } = makeRepo(goodThresholds());
  try {
    writeFileSync(
      path.join(root, ".github/workflows/ci.yml"),
      "on: push\njobs: {}\n",
    );
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, path.join(root, "shell/s.sh"));
    const code = asStandaloneGate(() =>
      main({
        root,
        argv: ["node", "gate.mjs"],
        pathEnv: `${stub}${path.delimiter}${process.env.PATH}`,
        uid: 1000,
      }),
    );
    assert.equal(code, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("main returns 1 and names an empty matrix list", () => {
  const { dir, root } = makeRepo(goodThresholds());
  try {
    writeFileSync(
      path.join(root, ".github/workflows/ci.yml"),
      "    matrix:\n      kustomization-test:\n  lint:\n",
    );
    const stub = path.join(dir, "stub");
    mkdirSync(stub);
    stubKcov(stub, path.join(root, "shell/s.sh"));
    const { value, output } = withCapturedStderr(() =>
      asStandaloneGate(() =>
        main({
          root,
          argv: ["node", "gate.mjs"],
          pathEnv: `${stub}${path.delimiter}${process.env.PATH}`,
          uid: 1000,
        }),
      ),
    );
    assert.equal(value, 1);
    assert.match(output, /matrix in \.github\/workflows\/ci\.yml is empty/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
