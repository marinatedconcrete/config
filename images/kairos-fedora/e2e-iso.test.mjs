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

// The installer ISO step of e2e.sh has two arms. One arm reuses the ISO in
// KAIROS_ISO. The other arm runs AuroraBoot in Docker and reads the ISO that
// AuroraBoot writes. The helper's own failures stop the script when it runs
// under `set -e`: a Docker run that writes no ISO and a KAIROS_ISO path with no
// file each call `die`, and `die` takes the script down. A Docker run that
// exits nonzero is not covered here. The helper never checks the Docker status,
// so under `set -e` its bare `docker` call ends the calling shell at once, while
// a call inside `iso_path="$(...)"` in `main` masks that status and the helper
// returns the ISO anyway. The direct calls in these tests therefore see the
// first behavior and `main` sees the second. The missing status check is a
// production question for this PR to leave alone. The step names the image as
// an OCI reference to Docker and to AuroraBoot, and it joins its work directory
// to /tmp/auroraboot. These tests use a fake docker that writes the ISO. The
// tests need no Docker, no image, and no network.
//
// e2e.sh reads its settings at the top of the file and ends with a `main "$@"`
// line. The harness takes e2e.sh from its `log()` line to its `main()` line, so
// it holds every function. It then sets `script_dir`, `repo_root`,
// `E2E_WORKDIR`, and `logs_dir` to a temporary directory. It does not run
// main(). No test starts QEMU.

const here = dirname(fileURLToPath(import.meta.url));
const start_line = "log() {";
const end_line = "main() {";

function harness(dir) {
  const lines = readFileSync(join(here, "e2e.sh"), "utf8").split("\n");
  const start = lines.indexOf(start_line);
  const end = lines.indexOf(end_line);
  if (start === -1 || end === -1) {
    throw new Error(
      `e2e.sh has no "${start_line}" line or no "${end_line}" line.`,
    );
  }
  return [
    "set -euo pipefail",
    'AURORABOOT_IMAGE="fake-auroraboot"',
    ...lines.slice(start, end - 1),
    `script_dir="${dir}"`,
    `repo_root="${dir}"`,
    `E2E_WORKDIR="${dir}/work"`,
    'logs_dir="${E2E_WORKDIR}/logs"',
    "",
  ].join("\n");
}

function prepare() {
  return mkdtempSync(join(tmpdir(), "iso-unit-"));
}

// The fake docker records its arguments and writes each ISO in the work
// directory that the script mounts. Each ISO may name a size in bytes and an
// age in seconds, so a test can tell a name order apart from a size or time
// order. The fake makes the parent directory of every ISO and runs under
// `set -e`, so a write it cannot make fails the fake instead of passing
// silently. `touch -d` sets each ISO's modification time and is GNU-specific,
// so this file is not portable to BSD userland.
function fakeDocker(dir, { exitCode = 0, isos = [], stderr = "" } = {}) {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  const words = join(dir, "docker.log");
  const writes = isos.flatMap(({ name, bytes = 0, age = 0 }) => [
    `mkdir -p "$workdir/$(dirname "${name}")"`,
    `: >"$workdir/${name}"`,
    ...(bytes ? [`truncate -s ${bytes} "$workdir/${name}"`] : []),
    `touch -d "@$(( $(date +%s) - ${age} ))" "$workdir/${name}"`,
  ]);
  writeFileSync(
    join(bin, "docker"),
    [
      "#!/usr/bin/env bash",
      "set -euo pipefail",
      `printf '%s\\n' "$*" >>"${words}"`,
      'printf "%s\\n" "auroraboot says hi"',
      ...(stderr ? [`printf '%s\\n' "${stderr}" >&2`] : []),
      'for arg in "$@"; do',
      '  case "$arg" in *:/tmp/auroraboot) workdir="${arg%:/tmp/auroraboot}" ;; esac',
      "done",
      ...(writes.length ? writes : [":"]),
      `exit ${exitCode}`,
      "",
    ].join("\n"),
  );
  chmodSync(join(bin, "docker"), 0o755);
  return words;
}

function run(dir, body, env = {}) {
  const script = join(dir, "harness.sh");
  writeFileSync(script, harness(dir));
  return spawnSync("bash", ["-c", `source "${script}"\n${body}`], {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${join(dir, "bin")}:${process.env.PATH}`,
      ...env,
    },
  });
}

function iso(dir, options) {
  const words = fakeDocker(dir, options);
  const result = run(dir, 'build_installer_iso "ghcr.io/a/b:1"');
  return { result, words };
}

test("the ISO that AuroraBoot writes is the result", () => {
  const dir = prepare();
  try {
    const { result } = iso(dir, { isos: [{ name: "kairos.iso" }] });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, `${join(dir, "work", "kairos.iso")}\n`);
    assert.match(result.stderr, /^==> Building installer ISO from oci:/m);
    assert.match(result.stderr, /^==> Using installer ISO /m);
    assert.equal(
      readFileSync(
        join(dir, "work", "logs", "auroraboot-build-iso.log"),
        "utf8",
      ),
      "auroraboot says hi\n",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the image is an OCI reference to Docker and to AuroraBoot", () => {
  const dir = prepare();
  try {
    const { result, words } = iso(dir, { isos: [{ name: "kairos.iso" }] });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readFileSync(words, "utf8").trimEnd().split(" "), [
      "run",
      "--rm",
      "-v",
      "/var/run/docker.sock:/var/run/docker.sock",
      "-v",
      `${join(dir, "work")}:/tmp/auroraboot`,
      "fake-auroraboot",
      "build-iso",
      "--output",
      "/tmp/auroraboot",
      "oci:ghcr.io/a/b:1",
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A name order picks the last name. The first name sorts first, and it is both
// larger and newer, so a filter that took the first name, the largest file, or
// the newest file would fail this case.
test("the last ISO name in sort order wins", () => {
  const dir = prepare();
  try {
    const { result } = iso(dir, {
      isos: [
        { name: "kairos-a.iso", bytes: 3, age: 0 },
        { name: "kairos-b.iso", bytes: 1, age: 60 },
      ],
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, `${join(dir, "work", "kairos-b.iso")}\n`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an ISO in a subdirectory is not the installer", () => {
  const dir = prepare();
  try {
    const { result } = iso(dir, {
      isos: [{ name: "kairos.iso" }, { name: "old/kairos.iso" }],
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, `${join(dir, "work", "kairos.iso")}\n`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a clean Docker run with no ISO stops the script", () => {
  const dir = prepare();
  try {
    const { result } = iso(dir, { isos: [] });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(
      result.stderr.trimEnd().split("\n").at(-1),
      `ERROR: AuroraBoot did not produce an ISO in ${join(dir, "work")}`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A direct call runs with `set -e` active, so the helper's bare `docker` call
// ends this shell as soon as Docker exits nonzero, before the helper reads any
// ISO. The ISO the fake wrote is still in the work directory, and it is not the
// result. This is the direct-call behavior, not the behavior of `main`, which
// calls the helper inside `iso_path="$(...)"` and so masks that status: there
// the helper returns the ISO and reports success. The helper has no Docker
// status check, and this PR leaves that production gap alone.
test("a direct call exits on a nonzero Docker status and gives no ISO", () => {
  const dir = prepare();
  try {
    const { result } = iso(dir, {
      exitCode: 1,
      isos: [{ name: "kairos.iso" }],
      stderr: "auroraboot failed",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(
      readFileSync(
        join(dir, "work", "logs", "auroraboot-build-iso.log"),
        "utf8",
      ),
      "auroraboot says hi\nauroraboot failed\n",
    );
    // The ISO is there, so the exit came from the Docker status and not from
    // the helper's missing-ISO guard.
    assert.equal(existsSync(join(dir, "work", "kairos.iso")), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a KAIROS_ISO path that has no file stops the script", () => {
  const dir = prepare();
  try {
    fakeDocker(dir);
    const result = run(dir, 'build_installer_iso "ghcr.io/a/b:1"', {
      KAIROS_ISO: "missing.iso",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(
      result.stderr,
      "ERROR: KAIROS_ISO does not exist: missing.iso\n",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a KAIROS_ISO file given by a relative path is the result", () => {
  const dir = prepare();
  try {
    fakeDocker(dir);
    mkdirSync(join(dir, "iso"));
    writeFileSync(join(dir, "iso", "ready.iso"), "");
    const result = run(dir, 'build_installer_iso "ghcr.io/a/b:1"', {
      KAIROS_ISO: "iso/ready.iso",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, `${join(dir, "iso", "ready.iso")}\n`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a KAIROS_ISO file given by an absolute path is the result", () => {
  const dir = prepare();
  try {
    fakeDocker(dir);
    mkdirSync(join(dir, "iso"));
    writeFileSync(join(dir, "iso", "ready.iso"), "");
    const result = run(dir, 'build_installer_iso "ghcr.io/a/b:1"', {
      KAIROS_ISO: join(dir, "iso", "ready.iso"),
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, `${join(dir, "iso", "ready.iso")}\n`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
