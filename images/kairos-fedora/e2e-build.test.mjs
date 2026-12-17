import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// build_default_image is the one helper of e2e.sh that no run reaches. Every
// workflow run sets KAIROS_IMAGE, so main calls build_default_image only in a
// manual run that leaves KAIROS_IMAGE unset. A wrong argument then reaches
// AuroraBoot as a missing Docker image, and the install fails far from the
// cause. A missing VERSION value gives the image the tag v. A build without
// BuildKit does not read the ctx mount that the Containerfile needs.
//
// The test puts a fake docker first in PATH. The fake writes its argument list
// to a file, so the test reads the call with no Docker daemon. The script ends
// with a `main "$@"` line. The test sources a copy that drops that line, so it
// calls the helper without a run of the script.

const here = dirname(fileURLToPath(import.meta.url));
const entry = 'main "$@"';

function prepare() {
  const source = readFileSync(join(here, "e2e.sh"), "utf8");
  if (!source.trimEnd().endsWith(entry)) {
    throw new Error('e2e.sh does not end with a main "$@" line.');
  }
  return realpathSync(mkdtempSync(join(tmpdir(), "e2e-build-unit-")));
}

// Write a fake docker that records its environment and its arguments. The
// fake exits with the status in DOCKER_STATUS, so a test can show the branch
// that a failed build takes.
function fakeDocker(dir) {
  const bin = join(dir, "bin");
  const log = join(dir, "docker.log");
  spawnSync("mkdir", ["-p", bin]);
  writeFileSync(
    join(bin, "docker"),
    [
      "#!/usr/bin/env bash",
      'log="${DOCKER_CALL_LOG}"',
      'printf "buildkit=%s\\n" "${DOCKER_BUILDKIT:-unset}" > "$log"',
      'printf "%s\\n" "$@" >> "$log"',
      'exit "${DOCKER_STATUS:-0}"',
      "",
    ].join("\n"),
  );
  chmodSync(join(bin, "docker"), 0o755);
  return { bin, log };
}

// The helper reads script_dir, which the source sets from BASH_SOURCE. The
// copy is the only file in a new directory, so the build context and the -f
// value are that directory and its Containerfile.
function run(dir, body, env = {}) {
  const copy = join(dir, "e2e.sh");
  const source = readFileSync(join(here, "e2e.sh"), "utf8").trimEnd();
  writeFileSync(copy, source.slice(0, -entry.length));
  return spawnSync("bash", ["-c", `source "${copy}"\n${body}`], {
    cwd: join(here, "../.."),
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

function call(dir, env = {}) {
  const { bin, log } = fakeDocker(dir);
  const result = run(dir, 'build_default_image "kairos-fedora:0.0.0-e2e"', {
    PATH: `${bin}:${process.env.PATH}`,
    DOCKER_CALL_LOG: log,
    ...env,
  });
  return { result, log };
}

function record(log) {
  const lines = readFileSync(log, "utf8").trimEnd().split("\n");
  return { buildkit: lines[0], args: lines.slice(1) };
}

// The helper must run one docker build of the Containerfile in the script
// directory, with the VERSION build argument and the image tag.
test("the helper builds the Containerfile with the version and the tag", () => {
  const dir = prepare();
  try {
    const { result, log } = call(dir, { KAIROS_E2E_VERSION: "1.2.3" });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    const { buildkit, args } = record(log);
    assert.equal(buildkit, "buildkit=1");
    assert.deepEqual(args, [
      "build",
      "--build-arg",
      "VERSION=1.2.3",
      "-f",
      join(dir, "Containerfile"),
      "-t",
      "kairos-fedora:0.0.0-e2e",
      dir,
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The build argument takes the KAIROS_E2E_VERSION value of the run. A default
// value in its place gives the image a tag that the release workflow does not
// use. This test sets another version, so a hardcoded value fails.
test("the version comes from the run, not from a fixed value", () => {
  const dir = prepare();
  try {
    const { result, log } = call(dir, { KAIROS_E2E_VERSION: "4.5.6" });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    const { args } = record(log);
    assert.equal(args[2], "VERSION=4.5.6");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// An unset or empty KAIROS_E2E_VERSION value takes the default tag of the
// source. A line without a default gives the image the tag v.
test("a version that is unset or empty takes the default tag", () => {
  const dir = prepare();
  try {
    for (const env of [
      { KAIROS_E2E_VERSION: "" },
      { KAIROS_E2E_VERSION: undefined },
    ]) {
      const { result, log } = call(dir, env);
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stderr);
      const { args } = record(log);
      assert.equal(args[2], "VERSION=0.0.0-e2e");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The log line names the image and the Containerfile, because the line is the
// only record of the build in the e2e log. A log line with the wrong values
// sends a reader to the wrong file. The author can build any file, because the
// message is a fixed text and not the -f value of the call.
test("the log line names the image and the Containerfile", () => {
  const dir = prepare();
  try {
    const { result } = call(dir, { KAIROS_E2E_VERSION: "1.2.3" });
    assert.ifError(result.error);
    assert.equal(
      result.stderr,
      "==> KAIROS_IMAGE is unset; building kairos-fedora:0.0.0-e2e from " +
        "images/kairos-fedora/Containerfile\n",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A failed build must stop the script, because a run that continues without
// an image fails later in AuroraBoot with no clear error.
test("a failed build stops the script with the docker status", () => {
  const dir = prepare();
  try {
    const { result } = call(dir, {
      KAIROS_E2E_VERSION: "1.2.3",
      DOCKER_STATUS: "17",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 17, result.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The build uses BuildKit, because the Containerfile reads the ctx mount and
// the build_files pattern needs it. A run that sets DOCKER_BUILDKIT=0 uses the
// classic builder, which does not mount ctx.
test("the build uses BuildKit over an inherited value", () => {
  const dir = prepare();
  try {
    const { result, log } = call(dir, {
      KAIROS_E2E_VERSION: "1.2.3",
      DOCKER_BUILDKIT: "0",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(record(log).buildkit, "buildkit=1");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
