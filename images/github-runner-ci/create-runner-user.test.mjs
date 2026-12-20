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
// The tests put fake groupadd, useradd, install, and git first on PATH. The
// fakes write their arguments to a log and exit with the status that a test
// gives. The tests read the calls, so they need no root access and no image.

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, "build_files", "create-runner-user.sh");

// Make a directory with a bin directory. The fake commands record one line per
// argument. A test gives the exit status of each fake, so it can make one
// command fail.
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
        `printf '${name}' >> "\${CALL_LOG}"`,
        'for arg in "$@"; do',
        '  printf " %s" "$arg" >> "${CALL_LOG}"',
        "done",
        'printf "\\n" >> "${CALL_LOG}"',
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
    env: { ...env, CALL_LOG: join(dir, "calls.log"), ...extra },
  });
}

function calls({ dir }) {
  try {
    return readFileSync(join(dir, "calls.log"), "utf8");
  } catch {
    return "";
  }
}

test("the script makes the user and its directories with the defaults", (t) => {
  const files = setup(t);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const log = calls(files);
  assert.match(log, /^groupadd --gid 1001 runner$/m);
  assert.match(
    log,
    /^useradd --create-home --gid 1001 --home-dir \/home\/runner --shell \/bin\/bash --uid 1001 runner$/m,
  );
  assert.match(
    log,
    /^install -d --owner runner --group runner \/home\/linuxbrew \/home\/runner\/\.cache/m,
  );
  assert.match(log, /^git config --system init\.defaultBranch main$/m);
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
  assert.match(log, /^groupadd --gid 3003 ci$/m);
  assert.match(
    log,
    /^useradd --create-home --gid 3003 --home-dir \/home\/ci --shell \/bin\/bash --uid 2002 ci$/m,
  );
  assert.match(log, /^install -d --owner ci --group ci \/home\/linuxbrew/m);
});

test("the script gives every directory to the user", (t) => {
  const files = setup(t);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const install = calls(files)
    .split("\n")
    .find((line) => line.startsWith("install "));
  assert.ok(install, "the script calls install");
  for (const path of [
    "/home/linuxbrew",
    "/home/runner/.cache",
    "/home/runner/.config",
    "/home/runner/.local",
    "/home/runner/.local/bin",
    "/home/runner/.local/share",
  ]) {
    assert.ok(install.includes(` ${path}`), `install names ${path}`);
  }
});

test("a failed groupadd stops the script before useradd", (t) => {
  const files = setup(t, { groupadd: "1" });
  const result = run(files);
  assert.notEqual(result.status, 0);
  const log = calls(files);
  assert.match(log, /^groupadd /m);
  assert.doesNotMatch(log, /^useradd /m);
});

test("a failed useradd stops the script before install", (t) => {
  const files = setup(t, { useradd: "1" });
  const result = run(files);
  assert.notEqual(result.status, 0);
  const log = calls(files);
  assert.match(log, /^groupadd /m);
  assert.match(log, /^useradd /m);
  assert.doesNotMatch(log, /^install /m);
});

test("a failed install stops the script before git config", (t) => {
  const files = setup(t, { install: "1" });
  const result = run(files);
  assert.notEqual(result.status, 0);
  const log = calls(files);
  assert.match(log, /^install /m);
  assert.doesNotMatch(log, /^git config /m);
});
