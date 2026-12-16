import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The mosquitto Deployment runs this script in an init container on each
// start. The script builds password.conf from password-conf-data/. It refuses
// to write an empty file. The mosquitto play checks a login and a removed
// user, but it never starts a Pod with an empty password-conf-data, and it
// never checks the temporary file or the file mode. These tests run the
// script with /bin/sh in a temporary directory.
//
// The copy replaces two parts of the script. It replaces the absolute path
// /mosquitto/data with the relative path data, and it drops the -e option of
// awk. The eclipse-mosquitto image runs busybox awk, which accepts -e. This
// host runs mawk, which rejects -e and exits 2. The rest of the script is
// unchanged. mosquitto_passwd is not on this host, so a stub on PATH writes
// the arguments to a log and writes the entry to the file. The stub can fail,
// so the test also covers the set -e path.
//
// The script calls mktemp after it changes to the data directory. The
// relative template therefore lands in that directory. The test also sets
// TMPDIR to that directory, so a mktemp that reads TMPDIR lands in the same
// place.
//
// The first check reads the unchanged script. The script must keep the exact
// lines that the copy below rewrites, so a refactor cannot silently disable
// the rewrite.

const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = join(
  here,
  "../../components/mosquitto/configmap/scripts/create_password.conf.sh",
);
const source = readFileSync(sourcePath, "utf8");

// The stub writes one entry for each call. It reads the log path from an
// environment variable, because the script calls it with four arguments.
const stub = `#!/bin/sh
printf '%s\\n' "$*" >> "$FAKE_LOG"
if [ "$FAKE_FAIL" = "1" ]; then
  exit 1
fi
printf '%s:%s\\n' "$3" "$4" >> "$2"
`;

const dirFor = (dir) => join(dir, "data");
const usersFor = (dir) => join(dirFor(dir), "password-conf-data");
const passwordFor = (dir) => join(dirFor(dir), "password.conf");
const namesFor = (dir) => readdirSync(dirFor(dir)).sort();

function prepare(dir) {
  writeFileSync(
    join(dir, "create_password.conf.sh"),
    source
      .replace("cd /mosquitto/data", "cd data")
      .replace("awk -F / -e", "awk -F /"),
  );
  chmodSync(join(dir, "create_password.conf.sh"), 0o755);
  mkdirSync(usersFor(dir), { recursive: true });
  mkdirSync(join(dir, "bin"));
  writeFileSync(join(dir, "bin", "mosquitto_passwd"), stub);
  chmodSync(join(dir, "bin", "mosquitto_passwd"), 0o755);
  return join(dir, "calls.log");
}

function run(dir, log, extra = {}) {
  return spawnSync("/bin/sh", ["./create_password.conf.sh"], {
    cwd: dir,
    encoding: "utf8",
    env: {
      PATH: `${join(dir, "bin")}:${process.env.PATH}`,
      TMPDIR: dirFor(dir),
      FAKE_LOG: log,
      ...extra,
    },
  });
}

function withScript(action) {
  const dir = mkdtempSync(join(tmpdir(), "create-password-conf-test-"));
  try {
    return action(dir, prepare(dir));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function addUser(dir, name, password) {
  writeFileSync(join(usersFor(dir), name), `${password}\n`);
}

test("the script keeps the steps that this test covers", () => {
  for (const line of [
    "cd /mosquitto/data || exit 1",
    'new_file="$(mktemp password.conf.XXXXXX)" || exit 1',
    "trap 'rm -f \"${new_file}\"' EXIT",
    "awk -F / -e '{print $2}'",
    'mosquitto_passwd -b "${new_file}" "${username}" "${password}"',
    'if [ "${found}" -eq 0 ]; then',
    'mv "${new_file}" password.conf',
    "trap - EXIT",
    "chmod o-rwx password.conf",
  ]) {
    assert.ok(source.includes(line), `the script lost: ${line}`);
  }
});

test("an empty password-conf-data stops the script before it writes", () => {
  withScript((dir, log) => {
    const result = run(dir, log);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(
      result.stderr,
      "No users found in password-conf-data/; refusing to write an empty password.conf\n",
    );
    assert.throws(() => readFileSync(passwordFor(dir)), /ENOENT/);
    assert.deepEqual(namesFor(dir), ["password-conf-data"]);
    assert.throws(() => readFileSync(log), /ENOENT/);
  });
});

test("a directory in password-conf-data is not a user", () => {
  withScript((dir, log) => {
    mkdirSync(join(usersFor(dir), "notes"));
    const result = run(dir, log);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.ok(result.stderr !== "");
    assert.throws(() => readFileSync(passwordFor(dir)), /ENOENT/);
    assert.throws(() => readFileSync(log), /ENOENT/);
  });
});

test("one user lands in password.conf with no world permissions", () => {
  withScript((dir, log) => {
    addUser(dir, "alice", "secret1");
    const result = run(dir, log);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
    assert.match(
      readFileSync(log, "utf8"),
      /^-b password\.conf\.[A-Za-z0-9]{6,} alice secret1\n$/,
    );
    assert.equal(readFileSync(passwordFor(dir), "utf8"), "alice:secret1\n");
    assert.equal(statSync(passwordFor(dir)).mode & 0o007, 0);
    // The temporary file must not stay behind.
    assert.deepEqual(namesFor(dir), ["password-conf-data", "password.conf"]);
  });
});

test("two users land in password.conf in name order", () => {
  withScript((dir, log) => {
    addUser(dir, "bob", "secret2");
    addUser(dir, "alice", "secret1");
    const result = run(dir, log);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(namesFor(dir), ["password-conf-data", "password.conf"]);
    const lines = readFileSync(log, "utf8").split("\n");
    assert.equal(lines.length, 3);
    assert.match(
      lines[0],
      /^-b password\.conf\.[A-Za-z0-9]{6,} alice secret1$/,
    );
    assert.equal(lines[0].split(" ")[1], lines[1].split(" ")[1]);
    assert.match(lines[1], /^-b password\.conf\.[A-Za-z0-9]{6,} bob secret2$/);
    assert.equal(
      readFileSync(passwordFor(dir), "utf8"),
      "alice:secret1\nbob:secret2\n",
    );
  });
});

test("a failing mosquitto_passwd leaves no password.conf and no temporary file", () => {
  withScript((dir, log) => {
    addUser(dir, "alice", "secret1");
    const result = run(dir, log, { FAKE_FAIL: "1" });
    assert.notEqual(result.status, 0);
    assert.throws(() => readFileSync(passwordFor(dir)), /ENOENT/);
    assert.deepEqual(namesFor(dir), ["password-conf-data"]);
  });
});

test("an absent data directory stops the script", () => {
  withScript((dir, log) => {
    rmSync(dirFor(dir), { recursive: true });
    const result = run(dir, log);
    assert.equal(result.status, 1);
    assert.throws(() => readFileSync(log), /ENOENT/);
  });
});
