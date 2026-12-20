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

// The github-runner-ci Containerfile runs this script once, before the package
// script, and every later step uses the user that it makes. No test ran the
// script, so a wrong group, a wrong home directory, or a missing ownership
// flag could reach main with only a static ShellCheck result. The image job
// builds the image, and it needs the base image and a Docker daemon.
//
// The tests put fake groupadd, useradd, install, and git first on PATH. A fake
// writes one line and then one line per argument, so a test reads each
// argument on its own and in any order. The tests need no root access and no
// image.

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, "build_files", "create-runner-user.sh");

// Make a directory with a bin directory. The fake commands record their name
// and one line per argument. A test gives the exit status of each fake, so it
// can make one command fail.
function setup(t, status = {}) {
  const dir = mkdtempSync(join(tmpdir(), "runner-user-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  for (const name of ["groupadd", "useradd", "install", "git"]) {
    writeFileSync(
      join(bin, name),
      [
        "#!/usr/bin/env bash",
        `printf '${name}\\n' >> "\${CALL_LOG}"`,
        'for arg in "$@"; do',
        '  printf "%s\\n" "$arg" >> "${CALL_LOG}"',
        "done",
        `exit '${status[name] ?? 0}'`,
        "",
      ].join("\n"),
    );
    chmodSync(join(bin, name), 0o755);
  }
  return { dir, env: { PATH: `${bin}:${process.env.PATH}` } };
}

// Run the script with the fake commands. A test gives the user settings and
// the status of the fake commands.
function run({ dir, env }, extra = {}) {
  return spawnSync("bash", [script], {
    encoding: "utf8",
    env: {
      ...env,
      CALL_LOG: join(dir, "calls.log"),
      // Keep the default user, and keep the test out of the real home paths.
      HOME: dir,
      ...extra,
    },
  });
}

function calls({ dir }) {
  try {
    return readFileSync(join(dir, "calls.log"), "utf8");
  } catch {
    return "";
  }
}

// Read the calls as a list of name and arguments. A name starts a new call.
function parsed({ dir }) {
  const list = [];
  for (const line of calls({ dir }).split("\n")) {
    if (line === "") continue;
    if (["groupadd", "useradd", "install", "git"].includes(line)) {
      list.push({ name: line, args: [] });
    } else {
      list[list.length - 1].args.push(line);
    }
  }
  return list;
}

// The value after an option, in any position.
function valueAfter(args, option) {
  const index = args.indexOf(option);
  return index === -1 ? undefined : args[index + 1];
}

const image = "ghcr.io/marinatedconcrete/github-runner-ci:pr-1";

test("the script makes the user with the defaults", (t) => {
  const files = setup(t);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const list = parsed(files);
  assert.deepEqual(
    list.map((call) => call.name),
    ["groupadd", "useradd", "install", "git"],
  );
  assert.equal(valueAfter(list[0].args, "--gid"), "1001");
  assert.deepEqual(list[0].args.slice(-1), ["runner"]);
  const useradd = list[1].args;
  assert.equal(valueAfter(useradd, "--uid"), "1001");
  assert.equal(valueAfter(useradd, "--gid"), "1001");
  assert.equal(valueAfter(useradd, "--home-dir"), "/home/runner");
  assert.equal(valueAfter(useradd, "--shell"), "/bin/bash");
  assert.ok(useradd.includes("--create-home"), "useradd creates the home");
  assert.deepEqual(useradd.slice(-1), ["runner"]);
  assert.deepEqual(list[3].args, [
    "config",
    "--system",
    "init.defaultBranch",
    "main",
  ]);
});

test("the script uses the user settings from the environment", (t) => {
  const files = setup(t);
  const result = run(files, {
    RUNNER_USER: "ci",
    RUNNER_UID: "2002",
    RUNNER_GID: "3003",
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const list = parsed(files);
  assert.equal(valueAfter(list[0].args, "--gid"), "3003");
  assert.deepEqual(list[0].args.slice(-1), ["ci"]);
  const useradd = list[1].args;
  assert.equal(valueAfter(useradd, "--uid"), "2002");
  assert.equal(valueAfter(useradd, "--gid"), "3003");
  assert.equal(valueAfter(useradd, "--home-dir"), "/home/ci");
  assert.deepEqual(useradd.slice(-1), ["ci"]);
  assert.equal(valueAfter(list[2].args, "--owner"), "ci");
  assert.equal(valueAfter(list[2].args, "--group"), "ci");
});

// The Containerfile sets HOME, the cache, config, and data paths from
// RUNNER_USER, and the image smoke test runs only the default user. A test with
// another user shows a home path that a hardcoded path would miss.
for (const user of ["ci", "runner"]) {
  const paths = (name) => [
    "/home/linuxbrew",
    `/home/${name}/.cache`,
    `/home/${name}/.config`,
    `/home/${name}/.local`,
    `/home/${name}/.local/bin`,
    `/home/${name}/.local/share`,
  ];
  test(`the install call gives every directory to ${user}`, (t) => {
    const files = setup(t);
    const result = run(files, { RUNNER_USER: user });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const install = parsed(files).find((call) => call.name === "install");
    assert.ok(install, "the script calls install");
    assert.ok(install.args.includes("-d"), "install -d makes a directory");
    assert.equal(valueAfter(install.args, "--owner"), user);
    assert.equal(valueAfter(install.args, "--group"), user);
    const directories = install.args.filter((arg) => arg.startsWith("/"));
    assert.deepEqual(
      directories.sort(),
      paths(user).sort(),
      "install names each directory once",
    );
  });
}

test("a failed groupadd stops the script before useradd", (t) => {
  const files = setup(t, { groupadd: "1" });
  const result = run(files);
  assert.notEqual(result.status, 0);
  assert.deepEqual(
    parsed(files).map((call) => call.name),
    ["groupadd"],
  );
});

test("a failed useradd stops the script before install", (t) => {
  const files = setup(t, { useradd: "1" });
  const result = run(files);
  assert.notEqual(result.status, 0);
  assert.deepEqual(
    parsed(files).map((call) => call.name),
    ["groupadd", "useradd"],
  );
});

test("a failed install stops the script before git config", (t) => {
  const files = setup(t, { install: "1" });
  const result = run(files);
  assert.notEqual(result.status, 0);
  assert.deepEqual(
    parsed(files).map((call) => call.name),
    ["groupadd", "useradd", "install"],
  );
});
