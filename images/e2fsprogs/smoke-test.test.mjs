import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// smoke-test.sh runs one `docker run` that executes the checks in the image.
// The checks are inline shell text in the last argument, so no test called the
// script and no test ran the text. This file runs the script with a fake docker
// that records its arguments and forwards the shell options and the text to
// /bin/sh. A fake mkfs.ext4 and dumpe2fs give the text a file system, so the
// checks can pass or fail. The tests need no Docker, no image, and no network.
//
// The fake docker writes one line per argument, and the text arrives as its
// own line after the call. After logging the arguments, the fake shifts past
// the image argument and hands the rest to /bin/sh, which runs the shell
// options and the text exactly as the image would.

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, "smoke-test.sh");

function prepare() {
  const dir = mkdtempSync(join(tmpdir(), "smoke-test-"));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  return { dir, bin };
}

// The fake docker records each argument on its own line and forwards the
// arguments after the image to /bin/sh. The tools in `tools` are fakes for that
// run. The fake exits with the status of the run.
function fakeDocker({ dir, bin }, tools) {
  writeFileSync(
    join(bin, "docker"),
    [
      "#!/bin/sh",
      "for arg; do",
      '    printf "%s\\n" "$arg" >>"${FAKE_DOCKER_LOG}"',
      "done",
      "shift 5",
      'exec /bin/sh "$@"',
      "",
    ].join("\n"),
  );
  chmodSync(join(bin, "docker"), 0o755);
  for (const [name, body] of Object.entries(tools)) {
    writeFileSync(join(bin, name), ["#!/bin/sh", body, ""].join("\n"));
    chmodSync(join(bin, name), 0o755);
  }
}

// The checks run with /bin/sh. The fake `truncate`, `mkfs.ext4`, and
// `dumpe2fs` answer the three commands of the text. The PATH keeps the real
// directories after the fakes, so a tool that a test does not fake reaches the
// real binary and fails the test instead of the machine.
function run({ dir, bin }, args = [], env = {}) {
  return spawnSync("/bin/sh", [script, ...args], {
    cwd: dir,
    encoding: "utf8",
    env: {
      PATH: `${bin}:${process.env.PATH}`,
      FAKE_DOCKER_LOG: join(dir, "docker.log"),
      ...env,
    },
  });
}

const callOf = ({ dir }) =>
  readFileSync(join(dir, "docker.log"), "utf8").trimEnd().split("\n");

test("the script passes the image to docker with the checks", () => {
  const files = prepare();
  try {
    fakeDocker(files, {
      truncate: "exit 0",
      "mkfs.ext4": "exit 0",
      dumpe2fs: 'printf "Filesystem features: extent\\n"',
    });
    const result = run(files, ["ghcr.io/a/b:1"]);
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    // The log holds one line per argument. The first five are the call and
    // the sixth is the shell options; the text follows as its own line.
    const call = callOf(files);
    assert.deepEqual(call.slice(0, 5), [
      "run",
      "--rm",
      "--entrypoint",
      "/bin/sh",
      "ghcr.io/a/b:1",
    ]);
    assert.equal(call[5], "-ec");
  } finally {
    rmSync(files.dir, { recursive: true, force: true });
  }
});

// The text prints the features that it reads, so a reader of the log sees them.
test("the script prints the file system features", () => {
  const files = prepare();
  try {
    fakeDocker(files, {
      truncate: "exit 0",
      "mkfs.ext4": "exit 0",
      dumpe2fs: 'printf "Filesystem features: extent\\n"',
    });
    const result = run(files, ["ghcr.io/a/b:1"]);
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    // The `command -v mkfs.ext4` check prints the path of the fake tool first.
    assert.match(
      result.stdout,
      /^.*bin\/mkfs\.ext4\nFilesystem features: extent\n$/,
    );
  } finally {
    rmSync(files.dir, { recursive: true, force: true });
  }
});

// A file system that keeps the journal fails the text. The last check runs
// `! echo ... | grep -q has_journal || exit 1`, so the text must stop.
test("the script fails for a file system with a journal", () => {
  const files = prepare();
  try {
    fakeDocker(files, {
      truncate: "exit 0",
      "mkfs.ext4": "exit 0",
      dumpe2fs: 'printf "Filesystem features: has_journal ext_attr extent\\n"',
    });
    const result = run(files, ["ghcr.io/a.b:1"]);
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(
      result.stdout,
      /^.*bin\/mkfs\.ext4\nFilesystem features: has_journal ext_attr extent\n$/,
    );
  } finally {
    rmSync(files.dir, { recursive: true, force: true });
  }
});

// A file system that has no extent feature fails the text on the extent check
// alone. The fixture carries no journal, so the final journal check cannot
// stop the text and the status must come from the extent check.
test("the script fails for a file system that has no extent feature", () => {
  const files = prepare();
  try {
    fakeDocker(files, {
      truncate: "exit 0",
      "mkfs.ext4": "exit 0",
      dumpe2fs: 'printf "Filesystem features: ext_attr\\n"',
    });
    const result = run(files, ["ghcr.io/a/b:1"]);
    assert.ifError(result.error);
    assert.equal(result.status, 1);
  } finally {
    rmSync(files.dir, { recursive: true, force: true });
  }
});

test("the script stops for a missing image argument", () => {
  const files = prepare();
  try {
    fakeDocker(files, {
      truncate: "exit 0",
      "mkfs.ext4": "exit 0",
      dumpe2fs: 'printf "Filesystem features: extent\\n"',
    });
    const result = run(files);
    assert.ifError(result.error);
    assert.notEqual(result.status, 0);
    assert.match(
      result.stderr,
      /Usage: smoke-test\.sh <image>|parameter not set/,
    );
  } finally {
    rmSync(files.dir, { recursive: true, force: true });
  }
});
