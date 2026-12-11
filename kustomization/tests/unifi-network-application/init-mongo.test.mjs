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
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
  new URL(
    "../../components/unifi-network-application/configmap/generate-init-mongo.sh",
    import.meta.url,
  ),
);
const password = "pa ss word";
const targetName = "docker-entrypoint-initdb.d";

// The init container mounts the directory at the path that the script writes.
// The test makes the same directory in a temporary tree, and it runs a copy of
// the script with the temporary tree as its working directory, so the script
// writes a relative path and leaves the real one alone.
function run(env) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "init-mongo-"));
  const target = path.join(dir, targetName);
  mkdirSync(target);
  const copy = path.join(dir, "generate-init-mongo.sh");
  writeFileSync(
    copy,
    readFileSync(script, "utf8").replaceAll(
      `/${targetName}/`,
      `./${targetName}/`,
    ),
  );
  chmodSync(copy, 0o755);
  const result = spawnSync("sh", [copy], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, MONGO_PASS: undefined, ...env },
  });
  const file = path.join(target, "init-mongo.js");
  return {
    dir,
    status: result.status,
    stdout: result.stdout,
    text: existsSync(file) ? readFileSync(file, "utf8") : null,
  };
}

const user = (database) => `db.getSiblingDB("${database}")
  .createUser({
    user: "unifi",
    pwd: "${password}",
    roles: [
      {role: "dbOwner", db: "${database}"}
    ]
  });`;

// The file that the script writes when MONGO_PASS is the test password.
const expected = `${user("unifi")}
${user("unifi_audit")}
${user("unifi_stat")}
db.adminCommand({setFeatureCompatibilityVersion: '8.0', confirm: true})\n`;

test("an unset password stops with the guard message and writes no file", () => {
  const result = run({});
  try {
    assert.equal(result.status, 1);
    assert.match(result.stdout, /^MONGO_PASS must be set!$/m);
    assert.equal(result.text, null);
  } finally {
    rmSync(result.dir, { recursive: true, force: true });
  }
});

test("an empty password stops with the guard message and writes no file", () => {
  const result = run({ MONGO_PASS: "" });
  try {
    assert.equal(result.status, 1);
    assert.match(result.stdout, /^MONGO_PASS must be set!$/m);
    assert.equal(result.text, null);
  } finally {
    rmSync(result.dir, { recursive: true, force: true });
  }
});

test("a set password writes one user for each database and the version command", () => {
  const result = run({ MONGO_PASS: password });
  try {
    assert.equal(result.status, 0);
    assert.equal(result.text, expected);
  } finally {
    rmSync(result.dir, { recursive: true, force: true });
  }
});
