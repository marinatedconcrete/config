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
// belong to that user and not to root. No test ran the root branch, and the
// image build needs the base image and a Docker daemon.
//
// The tests copy the script to a temporary directory, because the root branch
// starts "$0" again. The tests put fake id and runuser first on PATH. A test
// with uid 0 reads the runuser call, and it shows that the script does no
// other step. A test with another uid reads the calls of the other steps.

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "homebrew.sh");

// Make a directory with a bin directory and a copy of the script. The fake id
// prints the uid of the test. The fake runuser writes one line per argument.
function setup(t, uid) {
  const dir = mkdtempSync(join(tmpdir(), "homebrew-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  const script = join(dir, "homebrew.sh");
  copyFileSync(source, script);
  const write = (name, lines) => {
    writeFileSync(join(bin, name), [...lines, ""].join("\n"));
    chmodSync(join(bin, name), 0o755);
  };
  write("id", ["#!/usr/bin/env bash", `printf '%s\\n' "${uid}"`]);
  write("runuser", [
    "#!/usr/bin/env bash",
    'printf "runuser" >> "${CALL_LOG}"',
    'for arg in "$@"; do',
    '  printf " <%s>" "$arg" >> "${CALL_LOG}"',
    "done",
    'printf "\\n" >> "${CALL_LOG}"',
  ]);
  write("mktemp", [
    "#!/usr/bin/env bash",
    'printf "mktemp\\n" >> "${CALL_LOG}"',
    'printf "%s\\n" "${FAKE_INSTALLER}"',
  ]);
  write("curl", [
    "#!/usr/bin/env bash",
    'printf "curl" >> "${CALL_LOG}"',
    'for arg in "$@"; do',
    '  printf " <%s>" "$arg" >> "${CALL_LOG}"',
    "done",
    'printf "\\n" >> "${CALL_LOG}"',
    'printf "%s  %s\\n" "${FAKE_HASH}" "${FAKE_INSTALLER}" >&2',
    'printf "#!/bin/sh\\nprintf \\"installer\\\\n\\" >> \\"${CALL_LOG}\\"\\n" > "${FAKE_INSTALLER}"',
  ]);
  write("sha256sum", [
    "#!/usr/bin/env bash",
    'printf "sha256sum\\n" >> "${CALL_LOG}"',
  ]);
  write("chmod", [
    "#!/usr/bin/env bash",
    'printf "chmod" >> "${CALL_LOG}"',
    'for arg in "$@"; do',
    '  printf " <%s>" "$arg" >> "${CALL_LOG}"',
    "done",
    'printf "\\n" >> "${CALL_LOG}"',
  ]);
  // The script calls brew by its full path, which comes from HOMEBREW_PREFIX.
  mkdirSync(join(dir, "brew", "bin"), { recursive: true });
  writeFileSync(
    join(dir, "brew", "bin", "brew"),
    [
      "#!/usr/bin/env bash",
      'printf "brew" >> "${CALL_LOG}"',
      'for arg in "$@"; do',
      '  printf " <%s>" "$arg" >> "${CALL_LOG}"',
      "done",
      'printf "\\n" >> "${CALL_LOG}"',
      "",
    ].join("\n"),
  );
  chmodSync(join(dir, "brew", "bin", "brew"), 0o755);
  write("brew", [
    "#!/usr/bin/env bash",
    'printf "brew" >> "${CALL_LOG}"',
    'for arg in "$@"; do',
    '  printf " <%s>" "$arg" >> "${CALL_LOG}"',
    "done",
    'printf "\\n" >> "${CALL_LOG}"',
  ]);
  return { dir, bin, script };
}

function run({ dir, bin, script }) {
  const prefix = join(dir, "brew");
  return runWith({ dir, bin, script, prefix });
}

function runWith({ dir, bin, script, prefix }) {
  return spawnSync("bash", [script], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      CALL_LOG: join(dir, "calls.log"),
      FAKE_INSTALLER: join(dir, "install.sh"),
      FAKE_HASH:
        "34090c61925f5d5c4caca7f1f7089efac33056b1603b4d62b4671d8d22f28fb3",
      HOMEBREW_PREFIX: prefix,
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

test("root starts the script again as the runner user with its environment", (t) => {
  const files = setup(t, 0);
  const prefix = join(files.dir, "brew");
  const result = runWith({ ...files, prefix });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const log = calls(files);
  assert.match(log, /^runuser <-u> <runner> <--> <env> /m);
  for (const pair of [
    "HOME=/home/runner",
    `HOMEBREW_CELLAR=${join(prefix, "Cellar")}`,
    "HOMEBREW_NO_ANALYTICS=1",
    "HOMEBREW_NO_AUTO_UPDATE=1",
    "HOMEBREW_NO_ENV_HINTS=1",
    `HOMEBREW_PREFIX=${prefix}`,
    `HOMEBREW_REPOSITORY=${join(prefix, "Homebrew")}`,
    "LOGNAME=runner",
    "USER=runner",
  ]) {
    assert.ok(log.includes(`<${pair}>`), `runuser sets ${pair}`);
  }
  assert.ok(log.includes(`<${files.script}>`), "runuser starts the same file");
});

test("the root branch runs no install step", (t) => {
  const files = setup(t, 0);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const log = calls(files);
  assert.doesNotMatch(log, /^curl /m);
  assert.doesNotMatch(log, /^mktemp$/m);
  assert.doesNotMatch(log, /^brew /m);
  assert.equal(
    existsSync(join(files.dir, "install.sh")),
    false,
    "the root branch writes no file",
  );
});

test("the runner user runs the install steps", (t) => {
  const files = setup(t, 1001);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const log = calls(files);
  assert.doesNotMatch(log, /^runuser /m);
  assert.match(log, /^mktemp$/m);
  assert.match(log, /^curl <--fail> <--location> <--show-error> <--silent> /m);
  assert.match(
    log,
    /<https:\/\/raw\.githubusercontent\.com\/Homebrew\/install\/[0-9a-f]{40}\/install\.sh>/,
  );
  assert.match(log, /^chmod <0755> /m);
  assert.match(log, /^brew <analytics> <off>$/m);
  assert.match(log, /^brew <--version>$/m);
});
