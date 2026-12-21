import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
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

// The github-runner-ci image runs this script as root, from packages.sh. The
// script then starts itself again as the runner user, so the Homebrew files
// belong to that user and not to root. No test read the hand-off arguments,
// and the image job needs the base image and a Docker daemon.
//
// Every test copies the script to a temporary directory, because the root
// branch starts "$0" again. The tests put fake id and runuser commands first
// on PATH, and each fake writes its name and then one line per argument. The
// other commands are fakes too, so a test needs no network and no Homebrew.
// The bin directory has no fake bash, because every fake starts with
// "#!/usr/bin/env bash" and a fake bash would replace the shell of the fake.

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "homebrew.sh");

const pinnedCommit = "e09ddecb4d4f4a3e776c00c62e010276133d1eed";

const realHash =
  "34090c61925f5d5c4caca7f1f7089efac33056b1603b4d62b4671d8d22f28fb3";
const wrongHash =
  "0000000000000000000000000000000000000000000000000000000000000000";
const names = ["runuser", "mktemp", "curl", "sha256sum", "chmod", "brew"];

// The values that the root branch gives to env, in the order of the script.
function assignments(user, prefix, path) {
  return [
    `HOME=/home/${user}`,
    `HOMEBREW_CELLAR=${prefix}/Cellar`,
    "HOMEBREW_NO_ANALYTICS=1",
    "HOMEBREW_NO_AUTO_UPDATE=1",
    "HOMEBREW_NO_ENV_HINTS=1",
    `HOMEBREW_PREFIX=${prefix}`,
    `HOMEBREW_REPOSITORY=${prefix}/Homebrew`,
    `LOGNAME=${user}`,
    `PATH=${prefix}/bin:${prefix}/sbin:${path}`,
    `USER=${user}`,
  ];
}

// Make a directory with a bin directory, a home directory, and a copy of the
// script. The fake id prints the uid of the test. The fake mktemp names the
// installer file. The fake curl writes the installer and records its
// arguments. The fake sha256sum fails when the test gives another hash. A test
// gives the uid and the hash, so it can make one step fail.
function setup(t, uid, hash = realHash) {
  const dir = mkdtempSync(join(tmpdir(), "homebrew-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  mkdirSync(join(dir, "home"));
  const script = join(dir, "homebrew.sh");
  copyFileSync(source, script);
  const write = (name, lines) => {
    writeFileSync(join(bin, name), [...lines, ""].join("\n"));
    chmodSync(join(bin, name), 0o755);
  };
  write("id", ["#!/usr/bin/env bash", `printf '%s\\n' "${uid}"`]);
  for (const name of ["runuser", "curl", "chmod"]) {
    write(name, [
      "#!/usr/bin/env bash",
      `printf '${name}\\n' >> "\${CALL_LOG}"`,
      'for arg in "$@"; do',
      '  printf "%s\\n" "$arg" >> "${CALL_LOG}"',
      "done",
    ]);
  }
  write("mktemp", [
    "#!/usr/bin/env bash",
    'printf "mktemp\\n" >> "${CALL_LOG}"',
    'printf "%s\\n" "${FAKE_INSTALLER}"',
  ]);
  // The script changes no installer, so the test gives one. The installer is a
  // real script, and it writes its own marker and the two variables of the
  // call, so a test sees the order of the steps.
  write("curl", [
    "#!/usr/bin/env bash",
    'printf "curl\\n" >> "${CALL_LOG}"',
    'for arg in "$@"; do',
    '  printf "%s\\n" "$arg" >> "${CALL_LOG}"',
    "done",
    `cat > "\${FAKE_INSTALLER}" <<'SH'`,
    "#!/bin/sh",
    'printf "installer\\n" >> "${MARKER}"',
    'printf "CI=%s\\n" "$CI" >> "${MARKER}"',
    'printf "NONINTERACTIVE=%s\\n" "$NONINTERACTIVE" >> "${MARKER}"',
    "SH",
  ]);
  write("sha256sum", [
    "#!/usr/bin/env bash",
    'printf "sha256sum\\n" >> "${CALL_LOG}"',
    'for arg in "$@"; do',
    '  printf "%s\\n" "$arg" >> "${CALL_LOG}"',
    "done",
    "while read -r expected path; do",
    '  if [[ "${expected}" == "${FAKE_HASH}" ]]; then exit 0; fi',
    '  printf "%s: FAILED\\n" "${path}"',
    "  exit 1",
    "done",
    "exit 1",
  ]);
  // The script calls brew by its full path, which comes from HOMEBREW_PREFIX.
  mkdirSync(join(dir, "brew", "bin"), { recursive: true });
  const brew = join(dir, "brew", "bin", "brew");
  writeFileSync(
    brew,
    [
      "#!/usr/bin/env bash",
      'printf "brew\\n" >> "${CALL_LOG}"',
      'for arg in "$@"; do',
      '  printf "%s\\n" "$arg" >> "${CALL_LOG}"',
      "done",
      'printf "brew\\n" >> "${MARKER}"',
      "",
    ].join("\n"),
  );
  chmodSync(brew, 0o755);
  return { dir, bin, script, hash };
}

// The exact environment of a run. HOME is a temporary path, and RUNNER_USER
// is absent, so the script uses its default user. The installer, the marker,
// and TMPDIR are temporary paths inside the test directory. A test gives
// another value, and an undefined value removes a name.
function childEnv(files, extra = {}) {
  const env = {
    PATH: `${files.bin}:${process.env.PATH}`,
    CALL_LOG: join(files.dir, "calls.log"),
    MARKER: join(files.dir, "marker.log"),
    FAKE_INSTALLER: join(files.dir, "install.sh"),
    FAKE_HASH: files.hash,
    HOME: join(files.dir, "home"),
    HOMEBREW_PREFIX: join(files.dir, "brew"),
    TMPDIR: files.dir,
    ...extra,
  };
  for (const name of Object.keys(env)) {
    if (env[name] === undefined) delete env[name];
  }
  return env;
}

function run(files, extra = {}) {
  return spawnSync("bash", [files.script], {
    encoding: "utf8",
    env: childEnv(files, extra),
  });
}

function logLines(files, name) {
  try {
    return readFileSync(join(files.dir, name), "utf8").split("\n");
  } catch {
    return [];
  }
}

function marker(files) {
  return logLines(files, "marker.log").filter((line) => line !== "");
}

// Read the calls of the call log. A name starts a call, and the lines after
// it are its arguments.
function parsed(files) {
  const list = [];
  for (const line of logLines(files, "calls.log")) {
    if (line === "") continue;
    if (names.includes(line)) {
      list.push({ name: line, args: [] });
    } else {
      list[list.length - 1].args.push(line);
    }
  }
  return list;
}

function callOf(files, name, count = 0) {
  return parsed(files).filter((call) => call.name === name)[count];
}

test("root starts the script again as the runner user with its environment", (t) => {
  const files = setup(t, 0);
  const result = run(files, { RUNNER_USER: "ci" });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const prefix = join(files.dir, "brew");
  assert.deepEqual(
    parsed(files).map((call) => call.name),
    ["runuser"],
    "the root branch does no other step",
  );
  assert.deepEqual(
    callOf(files, "runuser").args,
    [
      "-u",
      "ci",
      "--",
      "env",
      ...assignments("ci", prefix, childEnv(files).PATH),
      files.script,
    ],
    "runuser names the user, env sets every value, and the script is last",
  );
  assert.equal(existsSync(join(files.dir, "install.sh")), false, "no file");
  assert.deepEqual(marker(files), []);
});

test("the root branch uses the default user", (t) => {
  const files = setup(t, 0);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const prefix = join(files.dir, "brew");
  assert.deepEqual(
    callOf(files, "runuser").args,
    [
      "-u",
      "runner",
      "--",
      "env",
      ...assignments("runner", prefix, childEnv(files).PATH),
      files.script,
    ],
    "runuser names the default user",
  );
});

test("the user branch runs the install steps in the script order", (t) => {
  const files = setup(t, 1001);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(
    parsed(files).map((call) => call.name),
    ["mktemp", "curl", "sha256sum", "chmod", "brew", "brew"],
    "the steps follow the script",
  );
  assert.deepEqual(
    marker(files),
    ["installer", "CI=1", "NONINTERACTIVE=1", "brew", "brew"],
    "the installer finishes before the first brew call",
  );
  const curl = callOf(files, "curl").args;
  for (const flag of ["--fail", "--location", "--show-error", "--silent"]) {
    assert.ok(curl.includes(flag), `curl uses ${flag}`);
  }
  const installerUrl = curl.find((arg) =>
    arg.startsWith("https://raw.githubusercontent.com/Homebrew/install/"),
  );
  assert.equal(
    installerUrl,
    `https://raw.githubusercontent.com/Homebrew/install/${pinnedCommit}/install.sh`,
    "curl uses the URL of the pinned commit",
  );
  assert.ok(
    curl.includes(join(files.dir, "install.sh")),
    "curl writes the installer of mktemp",
  );
  assert.deepEqual(callOf(files, "chmod").args, [
    "0755",
    join(files.dir, "install.sh"),
  ]);
  assert.deepEqual(callOf(files, "brew").args, ["analytics", "off"]);
  assert.deepEqual(callOf(files, "brew", 1).args, ["--version"]);
  assert.equal(
    callOf(files, "runuser"),
    undefined,
    "the user branch runs no hand-off",
  );
});

test("a failed hash check stops the script before the installer and brew", (t) => {
  const files = setup(t, 1001, wrongHash);
  const result = run(files);
  assert.notEqual(result.status, 0, "the hash check stops the script");
  assert.deepEqual(
    parsed(files).map((call) => call.name),
    ["mktemp", "curl", "sha256sum"],
    "the script stops after the hash check",
  );
  assert.deepEqual(marker(files), [], "the installer does not run");
});

test("the user branch stops when the home directory is absent", (t) => {
  const files = setup(t, 1001);
  const result = run(files, { HOME: join(files.dir, "absent") });
  assert.notEqual(result.status, 0, "cd stops the script");
  assert.deepEqual(
    parsed(files).map((call) => call.name),
    ["mktemp", "curl", "sha256sum", "chmod"],
    "the installer runs before the change",
  );
  assert.deepEqual(marker(files), ["installer", "CI=1", "NONINTERACTIVE=1"]);
});

test("the user branch runs no brew when the prefix has no brew", (t) => {
  const files = setup(t, 1001);
  const result = run(files, { HOMEBREW_PREFIX: join(files.dir, "other") });
  assert.notEqual(result.status, 0, "a prefix without brew stops the script");
  assert.deepEqual(
    parsed(files).map((call) => call.name),
    ["mktemp", "curl", "sha256sum", "chmod"],
    "no brew call starts",
  );
});

test("the root hand-off sets a home that does not come from the caller", (t) => {
  const files = setup(t, 0);
  const caller = join(files.dir, "caller");
  mkdirSync(caller);
  const result = run(files, { HOME: caller });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const args = callOf(files, "runuser").args;
  assert.ok(
    args.includes("HOME=/home/runner"),
    "the hand-off sets the user home",
  );
  assert.ok(!args.includes(`HOME=${caller}`), "the caller home does not pass");
});

test("the installer URL names the pinned commit", (t) => {
  const files = setup(t, 1001);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const curl = callOf(files, "curl").args;
  const installerUrl = curl.find((arg) =>
    arg.startsWith("https://raw.githubusercontent.com/Homebrew/install/"),
  );
  assert.equal(
    installerUrl,
    `https://raw.githubusercontent.com/Homebrew/install/${pinnedCommit}/install.sh`,
    "the URL names the pinned commit",
  );
  assert.match(pinnedCommit, /^[0-9a-f]{40}$/, "the pin is a 40-digit commit");
});

test("the hash check runs with verification mode", (t) => {
  const files = setup(t, 1001);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(
    callOf(files, "sha256sum").args,
    ["--check"],
    "the hash check uses --check",
  );
  assert.equal(marker(files).includes("installer"), true, "the installer ran");
});
