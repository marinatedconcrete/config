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
// The test puts a fake docker first in PATH. The fake appends its argument
// list to a file, so the test reads the call with no Docker daemon and sees
// every call of one run. The script ends with a `main "$@"` line. The test
// sources a copy that drops that line, so it calls the helper without a run
// of the script.

const here = dirname(fileURLToPath(import.meta.url));
const entry = 'main "$@"';
const defaultImage = "kairos-fedora:0.0.0-e2e";

function prepare() {
  const source = readFileSync(join(here, "e2e.sh"), "utf8");
  if (!source.trimEnd().endsWith(entry)) {
    throw new Error('e2e.sh does not end with a main "$@" line.');
  }
  return realpathSync(mkdtempSync(join(tmpdir(), "e2e-build-unit-")));
}

// Write a fake docker that records its environment and its arguments. Each
// call appends a record, so a helper that builds twice leaves two records.
// The fake exits with the status in DOCKER_STATUS, so a test can show the
// branch that a failed build takes.
function fakeDocker(dir) {
  const bin = join(dir, "bin");
  const log = join(dir, "docker.log");
  spawnSync("mkdir", ["-p", bin]);
  writeFileSync(
    join(bin, "docker"),
    [
      "#!/usr/bin/env bash",
      'log="${DOCKER_CALL_LOG}"',
      'printf "buildkit=%s\\n" "${DOCKER_BUILDKIT:-unset}" >> "$log"',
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

// Reset the log before every call, because the fake appends. Each case then
// reads the records of its own run only, and a run that builds twice leaves
// two records.
function call(dir, image, env = {}) {
  const { bin, log } = fakeDocker(dir);
  rmSync(log, { force: true });
  const result = run(dir, `build_default_image "${image}"`, {
    PATH: `${bin}:${process.env.PATH}`,
    DOCKER_CALL_LOG: log,
    ...env,
  });
  return { result, log };
}

// Split the log into one record per docker call: the BuildKit value and then
// the arguments.
function builds(log) {
  const calls = [];
  for (const line of readFileSync(log, "utf8").trimEnd().split("\n")) {
    if (line.startsWith("buildkit=")) {
      calls.push({ buildkit: line, args: [] });
      continue;
    }
    if (calls.length === 0) {
      throw new Error(`docker log line ${JSON.stringify(line)} has no call`);
    }
    calls[calls.length - 1].args.push(line);
  }
  return calls;
}

// The helper must run exactly one docker build, because a second build of the
// same image costs the run its build time and the log no longer shows which
// call produced the image.
function record(log) {
  const calls = builds(log);
  assert.equal(
    calls.length,
    1,
    `the helper ran ${calls.length} docker builds, want one`,
  );
  return calls[0];
}

// The tag that follows `-t` is the value the helper passes to docker.
function tag(args) {
  const index = args.indexOf("-t");
  assert.notEqual(
    index,
    -1,
    `the build arguments have no -t: ${args.join(" ")}`,
  );
  return args[index + 1];
}

// The helper must run one docker build of the Containerfile in the script
// directory, with the VERSION build argument and the tag. The tag is not the
// default, so a hardcoded default tag fails here.
test("the helper builds the Containerfile with the version and the tag", () => {
  const dir = prepare();
  try {
    const image = "kairos-fedora:1.2.3";
    const { result, log } = call(dir, image, { KAIROS_E2E_VERSION: "1.2.3" });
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
      image,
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
    const { result, log } = call(dir, "kairos-fedora:4.5.6", {
      KAIROS_E2E_VERSION: "4.5.6",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(record(log).args[2], "VERSION=4.5.6");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// An unset or empty KAIROS_E2E_VERSION value takes the default tag of the
// source, and the helper builds the image that it was given. This case passes
// the default tag, so the first case and this one exercise both values. A
// line without a default gives the image the tag v.
test("a version that is unset or empty takes the default tag", () => {
  const dir = prepare();
  try {
    for (const env of [
      { KAIROS_E2E_VERSION: "" },
      { KAIROS_E2E_VERSION: undefined },
    ]) {
      const { result, log } = call(dir, defaultImage, env);
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stderr);
      const { args } = record(log);
      assert.equal(args[2], "VERSION=0.0.0-e2e");
      assert.equal(tag(args), defaultImage);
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
    const { result } = call(dir, "kairos-fedora:1.2.3", {
      KAIROS_E2E_VERSION: "1.2.3",
    });
    assert.ifError(result.error);
    assert.equal(
      result.stderr,
      "==> KAIROS_IMAGE is unset; building kairos-fedora:1.2.3 from " +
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
    const { result } = call(dir, "kairos-fedora:1.2.3", {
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
    const { result, log } = call(dir, "kairos-fedora:1.2.3", {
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
