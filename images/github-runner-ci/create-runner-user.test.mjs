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
// check could reach main with only a static ShellCheck result. The image job
// builds the image, and it needs the base image and a Docker daemon.
//
// The tests put fake groupadd, useradd, install, and git first on PATH. Each
// fake writes one line for each call: its name, then each argument, all
// separated by tabs. No argument of the script has a tab, so a test reads each
// argument as a whole value. A test gives the exit status of each fake, so it
// can make one command fail.

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, "build_files", "create-runner-user.sh");

// Make a directory with a bin directory. A test gives the exit status of each
// fake.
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
        "{",
        `  printf '%s' ${name}`,
        '  for arg in "$@"; do printf "\\t%s" "${arg}"; done',
        '  printf "\\n"',
        '} >> "${CALL_LOG}"',
        `exit ${status[name] ?? 0}`,
        "",
      ].join("\n"),
    );
    chmodSync(join(bin, name), 0o755);
  }
  return { dir, bin };
}

// Run the script with the fake commands. The test gives the user settings and
// the status of the fake commands.
function run({ dir, bin }, extra = {}) {
  return spawnSync("bash", [script], {
    encoding: "utf8",
    env: {
      CALL_LOG: join(dir, "calls.log"),
      PATH: `${bin}:/usr/bin:/bin`,
      ...extra,
    },
  });
}

// Read the call log. Each call is one object: its name and its arguments.
function calls({ dir }) {
  let text;
  try {
    text = readFileSync(join(dir, "calls.log"), "utf8");
  } catch {
    return [];
  }
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [name, ...args] = line.split("\t");
      return { name, args };
    });
}

// The arguments of a call as a set. A flag has a ":" after its name. A test
// does not need an order, and it does not pair a flag with the next argument.
function values(args) {
  return new Set(args.map((arg) => (arg.startsWith("-") ? `${arg}:` : arg)));
}

test("the script makes the user and its directories with the defaults", (t) => {
  const files = setup(t);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const log = calls(files);
  assert.deepEqual(
    log.map((call) => call.name),
    ["groupadd", "useradd", "install", "git"],
  );
  assert.deepEqual(values(log[0].args), new Set(["--gid:", "1001", "runner"]));
  assert.deepEqual(
    values(log[1].args),
    new Set([
      "--create-home:",
      "--gid:",
      "1001",
      "--home-dir:",
      "/home/runner",
      "--shell:",
      "/bin/bash",
      "--uid:",
      "1001",
      "runner",
    ]),
  );
  assert.deepEqual(
    values(log[2].args),
    new Set([
      "-d:",
      "--owner:",
      "runner",
      "--group:",
      "/home/linuxbrew",
      "/home/runner/.cache",
      "/home/runner/.config",
      "/home/runner/.local",
      "/home/runner/.local/bin",
      "/home/runner/.local/share",
    ]),
  );
  assert.deepEqual(log[3].args, [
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
  const log = calls(files);
  assert.deepEqual(
    log.map((call) => call.name),
    ["groupadd", "useradd", "install", "git"],
  );
  assert.deepEqual(values(log[0].args), new Set(["--gid:", "3003", "ci"]));
  assert.deepEqual(
    values(log[1].args),
    new Set([
      "--create-home:",
      "--gid:",
      "3003",
      "--home-dir:",
      "/home/ci",
      "--shell:",
      "/bin/bash",
      "--uid:",
      "2002",
      "ci",
    ]),
  );
  assert.deepEqual(
    values(log[2].args),
    new Set([
      "-d:",
      "--owner:",
      "ci",
      "--group:",
      "/home/linuxbrew",
      "/home/ci/.cache",
      "/home/ci/.config",
      "/home/ci/.local",
      "/home/ci/.local/bin",
      "/home/ci/.local/share",
    ]),
  );
});

test("the script gives every directory to the user", (t) => {
  const files = setup(t);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const install = calls(files).find((call) => call.name === "install");
  assert.ok(install, "the script calls install");
  // Compare the whole paths as a set, so the test does not need an order. The
  // option values come before the first path.
  const paths = install.args.slice(install.args.indexOf("/home/linuxbrew"));
  assert.deepEqual(
    new Set(paths),
    new Set([
      "/home/linuxbrew",
      "/home/runner/.cache",
      "/home/runner/.config",
      "/home/runner/.local",
      "/home/runner/.local/bin",
      "/home/runner/.local/share",
    ]),
  );
  assert.equal(paths.length, 6, "install names each path one time");
});

test("a failed groupadd stops the script before useradd", (t) => {
  const files = setup(t, { groupadd: 1 });
  const result = run(files);
  assert.notEqual(result.status, 0);
  assert.deepEqual(
    calls(files).map((call) => call.name),
    ["groupadd"],
  );
});

test("a failed useradd stops the script before install", (t) => {
  const files = setup(t, { useradd: 1 });
  const result = run(files);
  assert.notEqual(result.status, 0);
  assert.deepEqual(
    calls(files).map((call) => call.name),
    ["groupadd", "useradd"],
  );
});

test("a failed install stops the script before git config", (t) => {
  const files = setup(t, { install: 1 });
  const result = run(files);
  assert.notEqual(result.status, 0);
  assert.deepEqual(
    calls(files).map((call) => call.name),
    ["groupadd", "useradd", "install"],
  );
});
