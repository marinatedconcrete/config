import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  badgeLevelFor,
  checkPages,
  componentPathFor,
  privilegedComponents,
  readComponentLevels,
  testNameFor,
} from "./pages-check.mjs";

const here = dirname(fileURLToPath(import.meta.url));

function tempDir(prefix) {
  return mkdtempSync(join(os.tmpdir(), prefix));
}

// Read a file as text. The copies of the module below are written from it.
function copyFileText(file) {
  return readFileSync(file, "utf8");
}

const levels = () =>
  new Map([
    ["kube-vip", "privileged"],
    ["kube-vip-wireguard", "privileged"],
    ["forgejo-runner-worker-buildah", "privileged"],
    ["forgejo-runner-worker-docker", "privileged"],
    ["forgejo-runner-base", "none"],
    ["forgejo-runner-operator", "restricted"],
    ["forgejo-runner-worker-container", "restricted"],
    ["redis", "restricted"],
    ["priorityclass", "none"],
    ["gdp-coraltpu", "none"],
    ["pod-security-enforce-privileged", "none"],
  ]);

const table = (rows) =>
  [
    "The components are:",
    "",
    "| Component | Released package | Pod Security level in README | Test |",
    "|  --- |  --- |  --- |  --- |",
    ...rows,
  ].join("\n");

const qaPage = (
  componentRows,
  onlyLine = "- Only `kube-vip` and `kube-vip-wireguard` run at the privileged level. A new privileged component needs a reason in the pull request.",
) => ["# QA", "", table(componentRows), "", onlyLine].join("\n");

const riskPage = (rows) =>
  [
    "# Risk tiers",
    "",
    "| Part | Tier | Why |",
    "| --- | --- | --- |",
    ...rows,
  ].join("\n");

const kubePrivilegedRow =
  "| [`kube-vip`](x) and [`kube-vip-wireguard`](y) | High | They run DaemonSets at the privileged level. |";

test("a page that says a privileged component is not privileged fails", () => {
  const qa = qaPage([
    "| `kube-vip` | `kustomize-kube-vip` | baseline | `kube-vip` |",
    "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | restricted | `kube-vip-wireguard` |",
    "| `forgejo-runner/worker-buildah` | `kustomize-forgejo-runner` | restricted | `forgejo-runner-worker-buildah` |",
    "| `forgejo-runner/worker-docker` | `kustomize-forgejo-runner` | baseline | `forgejo-runner-worker-docker` |",
    "| `forgejo-runner/*` (5 components) | `kustomize-forgejo-runner` | restricted | `forgejo-runner-*` |",
    "| `redis` | none | restricted | `none` |",
  ]);
  const problems = checkPages(qa, riskPage([kubePrivilegedRow]), levels());
  assert.ok(
    problems.some((p) => p.includes("kube-vip") && p.includes("baseline")),
    `expected a kube-vip level problem, got: ${problems.join(" | ")}`,
  );
  assert.ok(
    problems.some((p) => p.includes("kube-vip-wireguard")),
    `expected a kube-vip-wireguard problem, got: ${problems.join(" | ")}`,
  );
});

test("a page that names a privileged set and misses a member fails", () => {
  const qa = qaPage([
    "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
    "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | privileged | `kube-vip-wireguard` |",
    "| `forgejo-runner/worker-buildah` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-buildah` |",
    "| `forgejo-runner/worker-docker` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-docker` |",
    "| `forgejo-runner/*` (5 components) | `kustomize-forgejo-runner` | privileged | `forgejo-runner-*` |",
    "| `redis` | none | restricted | `none` |",
  ]);
  const problems = checkPages(qa, riskPage([kubePrivilegedRow]), levels());
  assert.ok(
    problems.some((p) =>
      p.includes("does not name forgejo-runner/worker-buildah"),
    ),
    `expected a missing privileged component problem, got: ${problems.join(" | ")}`,
  );
  assert.ok(
    problems.some((p) =>
      p.includes("does not name forgejo-runner/worker-docker"),
    ),
    `expected a missing privileged component problem, got: ${problems.join(" | ")}`,
  );
});

test("overlapping names: a privileged-set sentence that names only the longer name fails", () => {
  const qa = qaPage(
    [
      "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
      "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | privileged | `kube-vip-wireguard` |",
      "| `forgejo-runner/worker-buildah` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-buildah` |",
      "| `forgejo-runner/worker-docker` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-docker` |",
      "| `redis` | none | restricted | `none` |",
    ],
    "- Only `kube-vip-wireguard`, `forgejo-runner/worker-buildah`, and `forgejo-runner/worker-docker` run at the privileged level.",
  );
  const risk = riskPage([
    "| [`kube-vip`](x) and [`kube-vip-wireguard`](y) | High | They run DaemonSets at the privileged level. |",
    "| [`forgejo-runner/worker-buildah`](z) and [`forgejo-runner/worker-docker`](w) | High | They run privileged job containers. |",
  ]);
  const problems = checkPages(qa, risk, levels());
  assert.ok(
    problems.some((p) => p.includes("does not name kube-vip")),
    `expected the privileged-set sentence to be rejected for missing kube-vip, got: ${problems.join(" | ")}`,
  );
});

test("a table row that says not applicable for a group with levels fails", () => {
  const qa = qaPage([
    "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
    "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | privileged | `kube-vip-wireguard` |",
    "| `forgejo-runner/*` (5 components) | `kustomize-forgejo-runner` | not applicable | `forgejo-runner-*` |",
    "| `redis` | none | restricted | `none` |",
  ]);
  const problems = checkPages(qa, riskPage([kubePrivilegedRow]), levels());
  assert.ok(
    problems.some(
      (p) => p.includes("forgejo-runner/*") && p.includes("not applicable"),
    ),
    `expected a group row problem, got: ${problems.join(" | ")}`,
  );
});

test("a table row that says not stated for a component with a badge fails", () => {
  const qa = qaPage([
    "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
    "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | privileged | `kube-vip-wireguard` |",
    "| `redis` | none | not stated | `none` |",
  ]);
  const problems = checkPages(qa, riskPage([kubePrivilegedRow]), levels());
  assert.ok(
    problems.some((p) => p.includes("redis") && p.includes("not stated")),
    `expected a redis row problem, got: ${problems.join(" | ")}`,
  );
});

test("a risk map with no High row for the privileged Forgejo parts fails", () => {
  const qa = qaPage(
    [
      "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
      "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | privileged | `kube-vip-wireguard` |",
      "| `forgejo-runner/worker-buildah` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-buildah` |",
      "| `forgejo-runner/worker-docker` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-docker` |",
      "| `redis` | none | restricted | `none` |",
    ],
    "- Only `kube-vip`, `kube-vip-wireguard`, `forgejo-runner/worker-buildah`, and `forgejo-runner/worker-docker` run at the privileged level.",
  );
  const problems = checkPages(qa, riskPage([kubePrivilegedRow]), levels());
  assert.ok(
    problems.some((p) => p.includes("no High row")),
    `expected a risk tier problem, got: ${problems.join(" | ")}`,
  );
});

test("the pages pass when the claims match the metadata", () => {
  const qa = qaPage(
    [
      "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
      "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | privileged | `kube-vip-wireguard` |",
      "| `forgejo-runner/base` | `kustomize-forgejo-runner` | none | `forgejo-runner-base` |",
      "| `forgejo-runner/operator` | `kustomize-forgejo-runner` | restricted | `forgejo-runner-operator` |",
      "| `forgejo-runner/worker-buildah` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-buildah` |",
      "| `forgejo-runner/worker-container` | `kustomize-forgejo-runner` | restricted | `forgejo-runner-worker-container` |",
      "| `forgejo-runner/worker-docker` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-docker` |",
      "| `redis` | none | restricted | `none` |",
      "| `priorityclass` | `kustomize-priorityclass` | restricted | `priorityclass` |",
    ],
    "- Only `kube-vip`, `kube-vip-wireguard`, `forgejo-runner/worker-buildah`, and `forgejo-runner/worker-docker` run at the privileged level.",
  );
  const risk = riskPage([
    "| [`kube-vip`](x) and [`kube-vip-wireguard`](y) | High | They run DaemonSets at the privileged level. |",
    "| [`forgejo-runner/worker-buildah`](z) and [`forgejo-runner/worker-docker`](w) | High | They run privileged job containers. |",
  ]);
  assert.deepEqual(checkPages(qa, risk, levels()), []);
});

// A page heading that the table reader does not find, an empty table, and a
// table with no data rows each stop the reader with its own message, so a
// layout change cannot quietly skip the check. A component row with no
// metadata.yml is a problem, not a stop.
test("a QA page with no table, an empty table, or a missing metadata row fails", () => {
  assert.throws(
    () =>
      checkPages(
        "# QA\n\nNo table here.\n",
        riskPage([kubePrivilegedRow]),
        levels(),
      ),
    { message: 'the page has no "The components are:" heading' },
  );
  assert.throws(
    () =>
      checkPages(
        "The components are:\n\nA sentence after the heading.\n",
        riskPage([kubePrivilegedRow]),
        levels(),
      ),
    { message: 'the table under "The components are:" is empty' },
  );
  assert.throws(
    () =>
      checkPages(
        "The components are:\n\n| Component | Released package | Pod Security level in README | Test |\n",
        riskPage([kubePrivilegedRow]),
        levels(),
      ),
    {
      message: 'the table under "The components are:" has no header or rows',
    },
  );

  const noMetadata = checkPages(
    qaPage(["| `gone` | none | restricted | `gone` |"]),
    riskPage([kubePrivilegedRow]),
    levels(),
  );
  assert.ok(
    noMetadata.includes("gone: no metadata.yml found"),
    `expected a missing metadata problem, got: ${noMetadata.join(" | ")}`,
  );
});

// A group row must cover a component that metadata.yml lists, and per-part
// text must agree with each part. The per-part text here names one part with
// the right level and one part with a level that metadata.yml does not have.
test("a group row that covers nothing or states an unknown level fails", () => {
  const coversNothing = checkPages(
    qaPage(["| `absent/*` | none | restricted | - |"]),
    riskPage([kubePrivilegedRow]),
    levels(),
  );
  assert.ok(
    coversNothing.includes(
      "absent/*: the group covers no component in metadata.yml",
    ),
    `expected a group problem, got: ${coversNothing.join(" | ")}`,
  );

  const perPart = checkPages(
    qaPage([
      "| `forgejo-runner/*` | `kustomize-forgejo-runner` | base none, operator baseline | - |",
    ]),
    riskPage([
      kubePrivilegedRow,
      "| [`forgejo-runner/worker-buildah`](z) and [`forgejo-runner/worker-docker`](w) | High | They run privileged job containers. |",
    ]),
    levels(),
  );
  assert.ok(
    perPart.includes(
      'forgejo-runner/*: the row says "baseline" for operator but metadata.yml says "restricted"',
    ),
    `expected a per-part problem, got: ${perPart.join(" | ")}`,
  );

  const unknown = checkPages(
    qaPage(["| `forgejo-runner/*` | `kustomize-forgejo-runner` | mixed | - |"]),
    riskPage([
      kubePrivilegedRow,
      "| [`forgejo-runner/worker-buildah`](z) and [`forgejo-runner/worker-docker`](w) | High | They run privileged job containers. |",
    ]),
    levels(),
  );
  assert.ok(
    unknown.includes(
      'forgejo-runner/*: the row states an unknown level "mixed"',
    ),
    `expected an unknown level problem, got: ${unknown.join(" | ")}`,
  );
});

// A group row may say "none" or one badge level for every part. Both forms
// must fail when a part has a higher level.
test("a group row that says none or one level fails when a part differs", () => {
  // The metadata here has unrelated components at other levels, so a lone
  // group row is a clean fixture for both arms.
  const unrelated = () =>
    new Map([
      ["kube-vip", "privileged"],
      ["kube-vip-wireguard", "privileged"],
      ["forgejo-runner-base", "none"],
      ["forgejo-runner-operator", "restricted"],
      ["forgejo-runner-worker-container", "restricted"],
    ]);
  const privilegedRisk = riskPage([kubePrivilegedRow]);
  const none = checkPages(
    qaPage(["| `forgejo-runner/*` | `kustomize-forgejo-runner` | none | - |"]),
    privilegedRisk,
    unrelated(),
  );
  assert.ok(
    none.includes(
      'forgejo-runner/*: the row says "none" but parts have a level',
    ),
    `expected a none problem, got: ${none.join(" | ")}`,
  );

  const oneLevel = checkPages(
    qaPage([
      "| `forgejo-runner/*` | `kustomize-forgejo-runner` | baseline | - |",
    ]),
    privilegedRisk,
    unrelated(),
  );
  assert.ok(
    oneLevel.includes(
      'forgejo-runner/*: the row says "baseline" but the parts differ (none, restricted, restricted)',
    ),
    `expected a parts differ problem, got: ${oneLevel.join(" | ")}`,
  );
});

// A page that does not name a privileged component fails the name check, and a
// sentence that sets the privileged set must name every member. The risk page
// here names only redis, and the sentence names only redis as well.
test("a QA page that misses a privileged name or a sentence member fails", () => {
  const privileged = new Map([["kube-vip", "privileged"]]);
  const qa = [
    "# QA",
    "",
    "The components are:",
    "",
    "| Component | Released package | Pod Security level in README | Test |",
    "|  --- |  --- |  --- |  --- |",
    "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
    "",
    "Only `redis` runs at the privileged level.",
  ].join("\n");
  const risk = riskPage([
    "| [`redis`](x) | Medium | It runs at the restricted level. |",
  ]);
  const problems = checkPages(qa, risk, privileged);
  assert.ok(
    problems.includes(
      "kube-vip: the risk tier page does not name this privileged component",
    ),
    `expected a risk name problem, got: ${problems.join(" | ")}`,
  );
  assert.ok(
    problems.some((problem) => problem.includes("does not name kube-vip")),
    `expected a sentence problem, got: ${problems.join(" | ")}`,
  );
});

// Run an unmodified copy of the module against a temporary tree that has the
// repository layout. The copy reads the pages and metadata at their
// repository-relative paths, so the subprocess exercises the path calculation
// in pages-check.mjs, not a caller-chosen set of absolute paths.
function runCli({ qa, risk, metadata }) {
  const dir = tempDir("pages-cli-");
  try {
    const script = join(
      dir,
      "kustomization",
      "pod-security-check",
      "pages-check.mjs",
    );
    const tests = join(dir, "kustomization", "tests");
    mkdirSync(join(dir, "docs", "qa"), { recursive: true });
    mkdirSync(tests, { recursive: true });
    mkdirSync(join(dir, "kustomization", "pod-security-check"), {
      recursive: true,
    });
    writeFileSync(script, copyFileText(join(here, "pages-check.mjs")));
    for (const [name, text] of Object.entries(metadata)) {
      mkdirSync(join(tests, name), { recursive: true });
      writeFileSync(join(tests, name, "metadata.yml"), text);
    }
    writeFileSync(join(dir, "docs", "qa", "kustomization-components.md"), qa);
    writeFileSync(join(dir, "docs", "risk-tiers.md"), risk);
    const result = spawnSync(process.execPath, [script], { encoding: "utf8" });
    return {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const privilegedMetadata = {
  "kube-vip": "podSecurity:\n  level: privileged\n",
};

// Run a copy of the module in a temporary tree. The reader resolves its tests
// directory from the location of the module file, so the copy reads the files
// of the tree, not the real files. The child prints one JSON list. An empty
// tree and a tree whose metadata files the reader skips both print the valid
// JSON list [], so a blank stdout means the child did not reach the print, and
// the comparison below decides what the reader returned.
function readCopy(script) {
  const result = spawnSync(
    process.execPath,
    [
      "--eval",
      [
        `import { readComponentLevels } from ${JSON.stringify(pathToFileURL(script).href)};`,
        "process.stdout.write(JSON.stringify([...readComponentLevels()]));",
      ].join("\n"),
    ],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.notEqual(result.stdout, "", `stderr: ${result.stderr}`);
  return new Map(JSON.parse(result.stdout));
}

// The command line reports every problem, one per line, and exits 1. Both
// readers run here: the QA row states the wrong badge and the risk page has no
// High row and does not name kube-vip.
test("the command line reports a wrong claim and exits 1", () => {
  const result = runCli({
    qa: qaPage([
      "| `kube-vip` | `kustomize-kube-vip` | restricted | `kube-vip` |",
    ]),
    risk: riskPage([
      "| [`redis`](x) | Medium | It runs at the restricted level. |",
    ]),
    metadata: privilegedMetadata,
  });
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    [
      "pages: level claims that do not match metadata.yml:",
      '- kube-vip: the row says "restricted" but the README badge is "privileged"',
      "- the risk tier map has no High row that names the privileged Forgejo parts",
      "- kube-vip: the risk tier page does not name this privileged component",
      "",
    ].join("\n"),
  );
});

// The command line prints one line and exits 0 when every claim matches.
test("the command line exits 0 when every claim matches", () => {
  const result = runCli({
    qa: qaPage([
      "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
    ]),
    risk: riskPage([kubePrivilegedRow]),
    metadata: privilegedMetadata,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.equal(
    result.stdout,
    "pages: every level claim matches metadata.yml.\n",
  );
});

// A module imported by a script sets argv[1] to the script, and the guard sees
// a different path, so the import prints nothing. A script with no entry path
// is not the case here: the guard needs an argv[1] that differs from the
// module, and such a script has no page to read.
// A module that another file imports must not run the command line. The guard
// compares the resolved entry path with this file, so an import from a script
// whose entry path is the script prints nothing and exits 0. Without the
// guard the import would print the success line of the real pages.
test("an import of the module does not run the command line", () => {
  const dir = tempDir("pages-import-");
  try {
    const importer = join(dir, "import.mjs");
    writeFileSync(
      importer,
      [
        'import assert from "node:assert/strict";',
        "const mod = await import(process.env.PAGES_MODULE);",
        'assert.equal(typeof mod.checkPages, "function");',
        "",
      ].join("\n"),
    );
    const result = spawnSync(process.execPath, [importer], {
      encoding: "utf8",
      env: { ...process.env, PAGES_MODULE: join(here, "pages-check.mjs") },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the reader reads the real pages and their levels", () => {
  const live = readComponentLevels();
  assert.ok(live.size > 10, `expected at least 10 levels, got ${live.size}`);
  assert.equal(live.get("kube-vip"), "privileged");
  assert.equal(live.get("forgejo-runner-worker-docker"), "privileged");
  assert.equal(live.get("redis"), "restricted");
  assert.equal(live.get("priorityclass"), "none");
  assert.equal(live.get("forgejo-runner-base"), "none");
  assert.ok(
    privilegedComponents(live).includes("forgejo-runner/worker-buildah"),
  );
  assert.ok(
    privilegedComponents(live).includes("forgejo-runner/worker-docker"),
  );
  assert.equal(badgeLevelFor("none"), "restricted");
  assert.equal(badgeLevelFor("privileged"), "privileged");
  assert.equal(
    testNameFor("forgejo-runner/worker-docker"),
    "forgejo-runner-worker-docker",
  );
  assert.equal(
    componentPathFor("forgejo-runner-worker-docker"),
    "forgejo-runner/worker-docker",
  );
});

// The reader resolves the tests directory from its own file location. A copy
// of the module in a temporary tree therefore reads that tree. The real tests
// directory holds a file entry (pod_security.py) and a directory with no
// metadata file (forgejo-runner-crds), so both skips run against the real tree:
// readdirSync reports the file as not a directory, which isDirectory() skips,
// and the real directory passes isDirectory(), then fails its metadata read
// with ENOENT, which the catch skips. Neither entry masks removal of the
// directory guard, so only a directory link added here covers it: a link reads
// as a link, not a directory, so the guard drops it, and without the guard its
// metadata read follows the link and adds a second entry.
test("the reader skips a file entry and a directory with no metadata file", () => {
  const dir = tempDir("pages-reader-");
  try {
    const script = join(
      dir,
      "kustomization",
      "pod-security-check",
      "pages-check.mjs",
    );
    mkdirSync(dirname(script), { recursive: true });
    writeFileSync(script, copyFileText(join(here, "pages-check.mjs")));
    const tests = join(dir, "kustomization", "tests");
    mkdirSync(tests);
    writeFileSync(join(tests, "broken"), "not a directory\n");
    mkdirSync(join(tests, "empty"));
    mkdirSync(join(tests, "kube-vip"));
    writeFileSync(
      join(tests, "kube-vip", "metadata.yml"),
      "podSecurity:\n  level: privileged\n",
    );
    // A link to a directory reads as a link, not a directory, so the
    // directory guard skips it. Without the guard its metadata read follows
    // the link, so the reader adds a second entry and the test fails.
    symlinkSync(join(tests, "kube-vip"), join(tests, "kube-vip-link"));
    assert.deepEqual(readCopy(script), new Map([["kube-vip", "privileged"]]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A key at column zero closes the podSecurity map. A level line after that key
// must not count, so a stale level under another key cannot pass. A blank line
// does not close the map. A file with no level throws, and the reader skips it.
test("the reader stops at a key after the podSecurity map", () => {
  const dir = tempDir("pages-reader-");
  try {
    const script = join(
      dir,
      "kustomization",
      "pod-security-check",
      "pages-check.mjs",
    );
    mkdirSync(dirname(script), { recursive: true });
    writeFileSync(script, copyFileText(join(here, "pages-check.mjs")));
    const tests = join(dir, "kustomization", "tests");
    mkdirSync(tests);
    for (const [name, text] of Object.entries({
      blank: "podSecurity:\n\n  level: restricted\n",
      "no-level": "podSecurity:\n  reason: x\ntest:\n  level: privileged\n",
      stale: "podSecurity:\n  level: baseline\ntest:\n  level: privileged\n",
    })) {
      mkdirSync(join(tests, name));
      writeFileSync(join(tests, name, "metadata.yml"), text);
    }
    assert.deepEqual(
      readCopy(script),
      new Map([
        ["blank", "restricted"],
        ["stale", "baseline"],
      ]),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
