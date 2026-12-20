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

// The buildah-action-runner image build had no test. The Containerfile copies
// build_files to /ctx and runs build.sh, which runs packages.sh. The image has
// no end-to-end test either. A dropped package or a lost flag changed only the
// image contents until this file.
//
// The tests put a fake dnf first on PATH. The fake writes its name and then
// one line per argument, so a test reads each argument alone. The scripts need
// no root access and no network.

const here = dirname(fileURLToPath(import.meta.url));
const build = join(here, "build_files", "build.sh");
const packages = join(here, "build_files", "packages.sh");

// The packages of the image. The base image is pinned by digest, so the
// script must not run dnf upgrade.
const expected = ["curl", "jq", "nodejs"];

// Make a directory with a bin directory and a ctx directory. The
// Containerfile copies build_files to /ctx, so a copy of build.sh runs the
// copy of packages.sh in the test directory. The fake dnf exits with the
// status the test gives.
function setup(t, status = {}) {
  const dir = mkdtempSync(join(tmpdir(), "buildah-build-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  const ctx = join(dir, "ctx");
  mkdirSync(ctx);
  writeFileSync(
    join(bin, "dnf"),
    [
      "#!/usr/bin/env bash",
      'printf "dnf\\n" >> "${CALL_LOG}"',
      'for arg in "$@"; do',
      '  printf "%s\\n" "$arg" >> "${CALL_LOG}"',
      "done",
      `exit '${status.dnf ?? 0}'`,
      "",
    ].join("\n"),
  );
  chmodSync(join(bin, "dnf"), 0o755);
  // The copy starts the copy of packages.sh in the test directory.
  const source = readFileSync(build, "utf8");
  const fixed = "/ctx/packages.sh";
  if (!source.includes(fixed)) {
    throw new Error("build.sh does not run packages.sh.");
  }
  const script = join(dir, "build.sh");
  writeFileSync(script, source.split(fixed).join(join(ctx, "packages.sh")));
  writeFileSync(join(ctx, "packages.sh"), readFileSync(packages, "utf8"));
  chmodSync(join(ctx, "packages.sh"), 0o755);
  return { dir, bin, script };
}

// Run a script with the fake commands.
function run(files, script, extra = {}) {
  return spawnSync("bash", [script], {
    encoding: "utf8",
    env: {
      PATH: `${files.bin}:${process.env.PATH}`,
      CALL_LOG: join(files.dir, "calls.log"),
      ...extra,
    },
  });
}

function log(files) {
  try {
    return readFileSync(join(files.dir, "calls.log"), "utf8").split("\n");
  } catch {
    return [];
  }
}

// Read the calls as a list of name and arguments. A name starts a call.
function parsed(files) {
  const list = [];
  for (const line of log(files)) {
    if (line === "") continue;
    if (line === "dnf") list.push({ name: line, args: [] });
    else list[list.length - 1].args.push(line);
  }
  return list;
}

function callsOf(files, name) {
  return parsed(files)
    .filter((call) => call.name === name)
    .map((call) => call.args);
}

// Read the options of one install call. The test compares the set of options
// and the set of packages, because the order inside a dnf call changes
// nothing. A repeated package or a repeated option fails the count.
function split(call) {
  const options = [];
  const names = [];
  for (let i = 0; i < call.length; i += 1) {
    const arg = call[i];
    // The -y flag is short. --setopt takes a value, so both words are one
    // option and the value stays with it.
    if (arg === "-y") options.push(arg);
    else if (arg.startsWith("--setopt=")) options.push(arg);
    else if (arg.startsWith("-")) {
      options.push(arg);
      i += 1;
    } else names.push(arg);
  }
  return { options, names };
}

function installCalls(files) {
  return callsOf(files, "dnf").filter((call) => call[0] === "install");
}

test("the image installs the expected packages with the expected options", (t) => {
  const files = setup(t);
  const result = run(files, files.script);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const calls = callsOf(files, "dnf");
  assert.equal(calls.length, 1, "the script calls dnf once");
  const [call] = calls;
  assert.equal(call[0], "install", "the call installs packages");
  const { options, names } = split(call.slice(1));
  assert.deepEqual(
    options.toSorted(),
    ["--setopt=install_weak_deps=False", "-y"],
    "the call has the two options",
  );
  assert.deepEqual(
    names.toSorted(),
    expected.toSorted(),
    "the call has each expected package",
  );
  assert.equal(names.length, expected.length, "the list has each package once");
});

test("an install that fails stops the build", (t) => {
  const files = setup(t, { dnf: "1" });
  const result = run(files, files.script);
  assert.notEqual(result.status, 0, "the install stops the script");
  assert.equal(installCalls(files).length, 1, "the script does not retry");
});
