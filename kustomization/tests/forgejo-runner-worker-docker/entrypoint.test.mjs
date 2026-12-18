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

// The docker Worker runs this script as the entrypoint of the daemon
// container. The script creates /dev/kmsg for the nested kubelet. It mounts a
// loop file on /var/lib/docker when the file system of that directory is
// virtiofs, which is the case in a Kata guest. Then it starts dockerd. The
// play checks the text of the ConfigMap only. It never runs the script, so the
// two branches, the exec call, and the set -e failure have no test. These
// tests run a copy of the script with /bin/sh in a temporary directory. The
// copy points the four absolute paths at the temporary directory. Stubs on
// PATH record the df, mknod, and mount calls, and they replace dockerd.
//
// The first test reads the unchanged script. The script must keep the exact
// lines that the copy rewrites, so a refactor cannot silently disable the
// rewrite.

const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = join(
  here,
  "../../components/forgejo-runner/worker-docker/entrypoint.sh",
);
const source = readFileSync(sourcePath, "utf8");

// Each pair is the text in the script and its replacement in the copy.
const rewrites = [
  ["/dev/kmsg", "./dev/kmsg"],
  ["/var/lib/docker", "./var-lib-docker"],
  ["/mnt/scratch/dind-disk.img", "./scratch.img"],
  ["/usr/local/bin/dockerd-entrypoint.sh", "./dockerd-entrypoint.sh"],
];

// The second field of the second line of df is the file system type.
const dfStub = `#!/bin/sh
printf 'Filesystem Type\\nrootfs %s\\n' "$FAKE_DF_TYPE"
`;

// The stub fails only when FAKE_FAIL names it, so a failing mknod can
// differ from a failing mount.
const recordingStub = `#!/bin/sh
printf '%s\\n' "$*" >> "$FAKE_LOG/$(basename "$0")"
if [ "$FAKE_FAIL" = "$(basename "$0")" ]; then
  exit 1
fi
`;

const dirFor = (dir) => join(dir, "dev");
const kmsgFor = (dir) => join(dir, "dev", "kmsg");

function prepare(dir) {
  let copy = source;
  for (const [from, to] of rewrites) copy = copy.split(from).join(to);
  mkdirSync(dirFor(dir));
  mkdirSync(join(dir, "bin"));
  const script = join(dir, "entrypoint.sh");
  writeFileSync(script, copy);
  chmodSync(script, 0o755);
  const stubs = {
    df: dfStub,
    mknod: recordingStub,
    mount: recordingStub,
    "dockerd-entrypoint.sh": recordingStub,
  };
  for (const [name, text] of Object.entries(stubs)) {
    const target =
      name === "dockerd-entrypoint.sh"
        ? join(dir, name)
        : join(dir, "bin", name);
    writeFileSync(target, text);
    chmodSync(target, 0o755);
  }
}

function withScript(action) {
  const dir = mkdtempSync(join(tmpdir(), "worker-docker-entrypoint-test-"));
  try {
    prepare(dir);
    return action(dir, join(dir, "log"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function run(dir, log, env = {}, args = []) {
  return spawnSync("/bin/sh", ["./entrypoint.sh", ...args], {
    cwd: dir,
    encoding: "utf8",
    env: {
      PATH: `${join(dir, "bin")}:${process.env.PATH}`,
      FAKE_LOG: log,
      FAKE_DF_TYPE: "ext4",
      ...env,
    },
  });
}

// One call writes one line. An absent log means no call.
function calls(log, name) {
  if (!existsSync(join(log, name))) return [];
  const text = readFileSync(join(log, name), "utf8");
  return text === "" ? [] : text.trimEnd().split("\n");
}

function logDir(dir) {
  const log = join(dir, "log");
  mkdirSync(log, { recursive: true });
  return log;
}

test("the script keeps the lines that the copy rewrites", () => {
  for (const [from] of rewrites) {
    assert.ok(source.includes(from), `the script lost the path ${from}`);
  }
  for (const line of [
    "if [ ! -e /dev/kmsg ]; then",
    "mknod /dev/kmsg c 1 11 || true",
    'if [ "$(df -PT /var/lib/docker',
    "mount -o loop,noatime /mnt/scratch/dind-disk.img /var/lib/docker",
    "exec /usr/local/bin/dockerd-entrypoint.sh",
  ]) {
    assert.ok(source.includes(line), `the script lost: ${line}`);
  }
});

test("a missing /dev/kmsg gets the kmsg character device", () => {
  withScript((dir) => {
    const log = logDir(dir);
    const result = run(dir, log);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(calls(log, "mknod"), ["./dev/kmsg c 1 11"]);
  });
});

test("an existing /dev/kmsg is not created again", () => {
  withScript((dir) => {
    const log = logDir(dir);
    writeFileSync(kmsgFor(dir), "");
    const result = run(dir, log);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(calls(log, "mknod"), []);
  });
});

test("a failed mknod does not stop dockerd", () => {
  withScript((dir) => {
    const log = logDir(dir);
    const result = run(dir, log, { FAKE_FAIL: "mknod" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(calls(log, "dockerd-entrypoint.sh"), [""]);
  });
});

test("a virtiofs file system gets the loop mount", () => {
  withScript((dir) => {
    const log = logDir(dir);
    const result = run(dir, log, { FAKE_DF_TYPE: "virtiofs" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(calls(log, "mount"), [
      "-o loop,noatime ./scratch.img ./var-lib-docker",
    ]);
    assert.ok(existsSync(join(dir, "var-lib-docker")));
  });
});

test("another file system gets no mount", () => {
  withScript((dir) => {
    const log = logDir(dir);
    const result = run(dir, log, { FAKE_DF_TYPE: "overlay" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(calls(log, "mount"), []);
    assert.ok(!existsSync(join(dir, "var-lib-docker")));
  });
});

test("a failed mount stops the script before dockerd", () => {
  withScript((dir) => {
    const log = logDir(dir);
    const result = run(dir, log, {
      FAKE_DF_TYPE: "virtiofs",
      FAKE_FAIL: "mount",
    });
    assert.notEqual(result.status, 0);
    assert.deepEqual(calls(log, "dockerd-entrypoint.sh"), []);
  });
});

test("dockerd starts after the setup", () => {
  withScript((dir) => {
    const log = logDir(dir);
    const result = run(dir, log);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(calls(log, "dockerd-entrypoint.sh"), [""]);
  });
});
