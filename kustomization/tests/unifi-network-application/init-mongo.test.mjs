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

// The statefulset runs this script in the busybox init container. The script
// writes one JavaScript file into the emptyDir at /docker-entrypoint-initdb.d.
// These tests run the script with /bin/sh in a temporary directory. The copy
// points the redirect at the temporary directory, so the test can read the
// file that the script writes. The script runs in the image with /bin/sh, so
// this test uses /bin/sh, not bash.

const here = dirname(fileURLToPath(import.meta.url));

// The script writes to an absolute path. The copy replaces the path with a
// fixed relative path, and the copy runs with the temporary directory as its
// working directory. A temporary directory that has a space in its name then
// cannot break the redirect. The rest of the script is unchanged.
function prepare(dir) {
  const source = readFileSync(
    join(
      here,
      "../../components/unifi-network-application/configmap/generate-init-mongo.sh",
    ),
    "utf8",
  );
  mkdirSync(join(dir, "docker-entrypoint-initdb.d"));
  const copy = join(dir, "generate-init-mongo.sh");
  writeFileSync(
    copy,
    source.replace(
      "/docker-entrypoint-initdb.d/",
      "./docker-entrypoint-initdb.d/",
    ),
  );
  chmodSync(copy, 0o755);
  return copy;
}

function run(dir, env) {
  return spawnSync("/bin/sh", ["./generate-init-mongo.sh"], {
    cwd: dir,
    encoding: "utf8",
    env: { PATH: process.env.PATH, ...env },
  });
}

function withScript(action) {
  const dir = mkdtempSync(join(tmpdir(), "init-mongo-test-"));
  try {
    prepare(dir);
    return action(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const readOutput = (dir) =>
  readFileSync(join(dir, "docker-entrypoint-initdb.d/init-mongo.js"), "utf8");

test("an absent password stops the script before it writes", () => {
  withScript((dir) => {
    const result = run(dir, {});
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "MONGO_PASS must be set!\n");
    assert.throws(() => readOutput(dir), /ENOENT/);
  });
});

test("an empty password stops the script before it writes", () => {
  withScript((dir) => {
    const result = run(dir, { MONGO_PASS: "" });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "MONGO_PASS must be set!\n");
    assert.throws(() => readOutput(dir), /ENOENT/);
  });
});

test("the script writes the three users and the version command", () => {
  withScript((dir) => {
    const result = run(dir, { MONGO_PASS: "word-1" });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
    assert.equal(
      readOutput(dir),
      [
        'db.getSiblingDB("unifi")',
        "  .createUser({",
        '    user: "unifi",',
        '    pwd: "word-1",',
        "    roles: [",
        '      {role: "dbOwner", db: "unifi"}',
        "    ]",
        "  });",
        'db.getSiblingDB("unifi_audit")',
        "  .createUser({",
        '    user: "unifi",',
        '    pwd: "word-1",',
        "    roles: [",
        '      {role: "dbOwner", db: "unifi_audit"}',
        "    ]",
        "  });",
        'db.getSiblingDB("unifi_stat")',
        "  .createUser({",
        '    user: "unifi",',
        '    pwd: "word-1",',
        "    roles: [",
        '      {role: "dbOwner", db: "unifi_stat"}',
        "    ]",
        "  });",
        "db.adminCommand({setFeatureCompatibilityVersion: '8.0', confirm: true})",
        "",
      ].join("\n"),
    );
  });
});

test("a password with a space lands unchanged in the three entries", () => {
  withScript((dir) => {
    const result = run(dir, { MONGO_PASS: "pass word" });
    assert.equal(result.status, 0, result.stderr);
    const text = readOutput(dir);
    assert.equal(text.match(/pwd: "pass word"/g)?.length, 3);
    assert.doesNotMatch(text, /unifi_state/);
  });
});
