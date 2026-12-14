import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// These tests run previous-sbom.sh with a stub `gh` command. The stub keeps
// one fake release list in a directory. The tests show how the script
// selects and downloads the previous release. They do not show that the
// real GitHub CLI or API accepts the same calls.

const here = dirname(fileURLToPath(import.meta.url));
// PREVIOUS_SBOM_SCRIPT lets a reviewer run the tests on a changed copy.
const scriptPath =
  process.env.PREVIOUS_SBOM_SCRIPT ?? join(here, "previous-sbom.sh");

const SBOM = '{"bomFormat":"CycloneDX"}';

const STUB = `#!/usr/bin/env bash
set -euo pipefail
tag=""
case "$1 $2" in
"release list")
    cat "$STUB_DIR/releases.json"
    exit 0
    ;;
"release view")
    tag="$3"
    if [[ -e "$STUB_DIR/broken-$tag" ]]; then exit 1; fi
    if [[ -e "$STUB_DIR/assets-$tag" ]]; then
        cat "$STUB_DIR/assets-$tag"
    else
        echo '{}'
    fi
    exit 0
    ;;
"release download")
    tag="$3"
    printf '%s\n' "$tag" >> "$STUB_DIR/download-calls"
    dir=""
    pattern=""
    shift 3
    while (($# > 0)); do
        case "$1" in
        --dir) dir="$2"; shift 2 ;;
        --pattern) pattern="$2"; shift 2 ;;
        *) shift ;;
        esac
    done
    if [[ -e "$STUB_DIR/download-fail-$tag" ]]; then
        echo "download failed" >&2
        exit 1
    fi
    [[ -e "$STUB_DIR/assets-$tag-files/$pattern" ]] || exit 1
    cp -- "$STUB_DIR/assets-$tag-files/$pattern" "$dir/$pattern"
    exit 0
    ;;
*)
    exit 1
    ;;
esac
`;

function setup({
  releases = [],
  assetsByTag = {},
  broken = [],
  downloadFail = [],
}) {
  const dir = mkdtempSync(join(tmpdir(), "previous-sbom-test-"));
  const bin = join(dir, "bin");
  const out = join(dir, "out");
  mkdirSync(bin);
  mkdirSync(out);
  writeFileSync(join(bin, "gh"), STUB);
  chmodSync(join(bin, "gh"), 0o755);
  const releasesJson = releases.map((r) => ({
    tagName: r.tag,
    isDraft: r.draft ?? false,
  }));
  writeFileSync(join(dir, "releases.json"), JSON.stringify(releasesJson));
  for (const [tag, files] of Object.entries(assetsByTag)) {
    writeFileSync(
      join(dir, `assets-${tag}`),
      JSON.stringify({ assets: files.map((f) => ({ name: f.name })) }),
    );
    mkdirSync(join(dir, `assets-${tag}-files`), { recursive: true });
    for (const f of files)
      writeFileSync(join(dir, `assets-${tag}-files`, f.name), f.data);
  }
  for (const tag of broken) writeFileSync(join(dir, `broken-${tag}`), "");
  for (const tag of downloadFail)
    writeFileSync(join(dir, `download-fail-${tag}`), "");
  return { dir, bin, out };
}

function run(env, args = ["--component", "app", "--directory", env.out]) {
  return spawnSync("bash", [scriptPath, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${env.bin}:${process.env.PATH}`,
      STUB_DIR: env.dir,
    },
  });
}

const asset = (name, data = SBOM) => ({ name, data });

test("selects the highest version below the current tag", () => {
  const env = setup({
    releases: [
      { tag: "app-1.0.0" },
      { tag: "app-1.2.0" },
      { tag: "app-1.1.0" },
      { tag: "app-2.0.0" },
    ],
    assetsByTag: { "app-1.2.0": [asset("app-sbom.cdx.json")] },
  });
  try {
    const result = run(env, [
      "--component",
      "app",
      "--directory",
      env.out,
      "--current-tag",
      "app-1.3.0",
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), "app-1.2.0");
    assert.equal(
      readFileSync(join(env.out, "previous", "app-sbom.cdx.json"), "utf8"),
      SBOM,
    );
  } finally {
    rmSync(env.dir, { recursive: true, force: true });
  }
});

test("skips draft releases", () => {
  const env = setup({
    releases: [
      { tag: "app-1.0.0" },
      { tag: "app-1.2.0", draft: true },
      { tag: "app-1.1.0" },
    ],
    assetsByTag: {
      "app-1.1.0": [asset("app-sbom.cdx.json")],
      "app-1.0.0": [asset("app-sbom.cdx.json")],
    },
  });
  try {
    const result = run(env, [
      "--component",
      "app",
      "--directory",
      env.out,
      "--current-tag",
      "app-1.3.0",
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), "app-1.1.0");
    assert.equal(
      readFileSync(join(env.out, "previous", "app-sbom.cdx.json"), "utf8"),
      SBOM,
    );
  } finally {
    rmSync(env.dir, { recursive: true, force: true });
  }
});

test("ignores tags of other components and of a non-semver form", () => {
  const env = setup({
    releases: [
      { tag: "other-9.9.9" },
      { tag: "app-v1.2.0" },
      { tag: "app-1.0.0" },
    ],
    assetsByTag: { "app-1.0.0": [asset("app-sbom.cdx.json")] },
  });
  try {
    const result = run(env, [
      "--component",
      "app",
      "--directory",
      env.out,
      "--current-tag",
      "app-1.3.0",
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), "app-1.0.0");
  } finally {
    rmSync(env.dir, { recursive: true, force: true });
  }
});

test("the first release gives an empty tag and downloads nothing", () => {
  const env = setup({
    releases: [{ tag: "app-1.2.0" }],
    assetsByTag: { "app-1.2.0": [asset("app-sbom.cdx.json")] },
  });
  try {
    const result = run(env, [
      "--component",
      "app",
      "--directory",
      env.out,
      "--current-tag",
      "app-1.2.0",
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), "");
    const downloadCalls = existsSync(join(env.dir, "download-calls"))
      ? readFileSync(join(env.dir, "download-calls"), "utf8")
          .split("\n")
          .filter(Boolean)
      : [];
    assert.deepEqual(downloadCalls, []);
  } finally {
    rmSync(env.dir, { recursive: true, force: true });
  }
});

test("a previous release with no SBOM asset gives an empty download", () => {
  const env = setup({
    releases: [{ tag: "app-1.0.0" }],
    assetsByTag: { "app-1.0.0": [asset("app-notes.md", "notes")] },
  });
  try {
    const result = run(env, [
      "--component",
      "app",
      "--directory",
      env.out,
      "--current-tag",
      "app-1.1.0",
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), "app-1.0.0");
    assert.throws(() =>
      readFileSync(join(env.out, "previous", "app-sbom.cdx.json"), "utf8"),
    );
  } finally {
    rmSync(env.dir, { recursive: true, force: true });
  }
});

test("a current tag that is not semver selects the newest release below the list", () => {
  const env = setup({
    releases: [{ tag: "app-1.0.0" }, { tag: "app-1.1.0" }],
    assetsByTag: { "app-1.1.0": [asset("app-sbom.cdx.json")] },
  });
  try {
    const result = run(env, [
      "--component",
      "app",
      "--directory",
      env.out,
      "--current-tag",
      "app-v1",
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), "app-1.1.0");
  } finally {
    rmSync(env.dir, { recursive: true, force: true });
  }
});

test("a previous release with no SBOM download leaves no file", () => {
  const env = setup({
    releases: [{ tag: "app-1.0.0" }],
    assetsByTag: { "app-1.0.0": [asset("app-sbom.cdx.json")] },
    downloadFail: ["app-1.0.0"],
  });
  try {
    const result = run(env, [
      "--component",
      "app",
      "--directory",
      env.out,
      "--current-tag",
      "app-1.1.0",
    ]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /could not download/);
    assert.throws(() =>
      readFileSync(join(env.out, "previous", "app-sbom.cdx.json"), "utf8"),
    );
  } finally {
    rmSync(env.dir, { recursive: true, force: true });
  }
});

test("a broken asset query stops the script", () => {
  const env = setup({
    releases: [{ tag: "app-1.0.0" }],
    broken: ["app-1.0.0"],
  });
  try {
    const result = run(env, [
      "--component",
      "app",
      "--directory",
      env.out,
      "--current-tag",
      "app-1.1.0",
    ]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /could not read the assets/);
  } finally {
    rmSync(env.dir, { recursive: true, force: true });
  }
});

test("an empty component stops the script before it calls GitHub", () => {
  const env = setup({ releases: [{ tag: "app-1.0.0" }] });
  try {
    const result = run(env, ["--component", "", "--directory", env.out]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /--component is required/);
  } finally {
    rmSync(env.dir, { recursive: true, force: true });
  }
});

// An option without a value stops the script. Without the check, `shift 2`
// fails and `set -e` stops the script with no message.
test("an option without a value stops the script with a message", () => {
  for (const option of ["--component", "--current-tag", "--directory"]) {
    const env = setup({ releases: [] });
    try {
      const result = run(env, [option]);
      assert.equal(result.status, 1, `${option}: ${result.stderr}`);
      assert.match(
        result.stderr,
        new RegExp(`the ${option} option needs a value`),
      );
    } finally {
      rmSync(env.dir, { recursive: true, force: true });
    }
  }
});

test("an unknown option stops the script with the usage text", () => {
  const env = setup({ releases: [] });
  try {
    const result = run(env, ["--component", "app", "--tag", "app-1.0.0"]);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /unknown option: --tag/);
    assert.match(result.stderr, /Usage: previous-sbom.sh --component NAME/);
  } finally {
    rmSync(env.dir, { recursive: true, force: true });
  }
});

test("--help prints the usage text and exits 0", () => {
  const env = setup({ releases: [] });
  try {
    const result = run(env, ["--help"]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Usage: previous-sbom.sh --component NAME/);
    assert.match(result.stdout, /--current-tag TAG/);
  } finally {
    rmSync(env.dir, { recursive: true, force: true });
  }
});
