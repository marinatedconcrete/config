import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The e2fsprogs workflow runs this script on each pull request that changes the
// image. The script proves that the image makes an ext4 file system with no
// journal. Before this file, no unit test ran the script. These tests run the
// script with fake commands, so a changed argument fails here with no image
// build. They do not show that the image tools print the same output.

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, "smoke-test.sh");
const image = "ghcr.io/marinatedconcrete/e2fsprogs:pr-1.2.3.4";
const extent = "Filesystem features: extent 64bit";

// Make a directory with a bin directory. The fake docker records each argument
// on its own line and calls `shift 5` and `exec /bin/sh "$@"`. A real docker
// drops its own name and the four options before the image, then it starts the
// rest with /bin/sh. The rest is the shell options and the text, so an empty
// argument or another option spelling reaches /bin/sh as docker would send it.
// The fake mkfs.ext4 and dumpe2fs answer the two image commands.
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "e2fsprogs-smoke-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, "bin");
  spawnSync("mkdir", ["-p", bin]);
  const write = (name, lines) => {
    writeFileSync(join(bin, name), [...lines, ""].join("\n"));
    chmodSync(join(bin, name), 0o755);
  };
  write("docker", [
    "#!/usr/bin/env bash",
    'for arg in "$@"; do',
    '  printf "%s\\n" "$arg" >> "${DOCKER_LOG}"',
    "done",
    "shift 5",
    'exec /bin/sh "$@"',
  ]);
  write("mkfs.ext4", [
    "#!/usr/bin/env bash",
    'printf "mkfs %s\\n" "$*" >> "${DOCKER_LOG}"',
    'exit "${FAKE_MKFS_STATUS:-0}"',
  ]);
  write("dumpe2fs", [
    "#!/usr/bin/env bash",
    'printf "%s\\n" "${FAKE_FEATURES}"',
  ]);
  write("truncate", ["#!/usr/bin/env bash", "exit 0"]);
  return {
    dir,
    env: {
      PATH: `${bin}:${process.env.PATH}`,
      DOCKER_LOG: join(dir, "docker.log"),
    },
  };
}

// Run the script with the fake commands. A test gives the output of the image
// tools and the status of mkfs.ext4.
function run({ env }, args = [image], extra = {}) {
  return spawnSync("bash", [script, ...args], {
    encoding: "utf8",
    env: { ...env, ...extra },
  });
}

function calls({ dir }) {
  try {
    return readFileSync(join(dir, "docker.log"), "utf8");
  } catch {
    return "";
  }
}

test("the script runs one image as /bin/sh with -ec and makes the file system", (t) => {
  const files = setup(t);
  const result = run(files, [image], { FAKE_FEATURES: extent });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  // The log holds one line per argument. The first five are the call and the
  // image, the sixth is the shell options, and the text follows as one line.
  const call = calls(files).split("\n");
  assert.deepEqual(call.slice(0, 5), [
    "run",
    "--rm",
    "--entrypoint",
    "/bin/sh",
    image,
  ]);
  assert.equal(call[5], "-ec");
  const text = call.slice(6).join("\n");
  assert.match(text, /^ *command -v mkfs\.ext4$/m);
  assert.match(text, /^ *mkfs\.ext4 -q -F -O \^has_journal \/tmp\/disk\.img$/m);
});

test("a file system with no extents fails the script", (t) => {
  const files = setup(t);
  const result = run(files, [image], {
    FAKE_FEATURES: "Filesystem features: 64bit",
  });
  assert.notEqual(result.status, 0);
});

test("a file system with a journal fails the script", (t) => {
  const files = setup(t);
  const result = run(files, [image], {
    FAKE_FEATURES: "Filesystem features: extent 64bit has_journal",
  });
  assert.notEqual(result.status, 0);
});

test("a failed mkfs.ext4 stops the text before the features check", (t) => {
  const files = setup(t);
  const result = run(files, [image], {
    FAKE_FEATURES: extent,
    FAKE_MKFS_STATUS: "1",
  });
  assert.notEqual(result.status, 0);
});

test("the script stops when no image is given", (t) => {
  const files = setup(t);
  const result = run(files, []);
  assert.notEqual(result.status, 0);
  assert.equal(calls(files), "");
});
