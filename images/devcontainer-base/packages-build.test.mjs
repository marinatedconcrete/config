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

// The devcontainer-base image build had no test. The Containerfile runs
// build.sh, and build.sh runs packages.sh and then removes the package
// caches. No end-to-end test covers the image, and the shell suite of the
// coverage gate does not list these scripts. A dropped package, a lost flag,
// or a skipped cache removal changed only the image.
//
// The tests run copies of both scripts against fake dnf, rm, and just.sh. The
// fakes write their name and then one line per argument, so a test reads each
// argument alone. The tests need no root access and no network.

const here = dirname(fileURLToPath(import.meta.url));
const build = join(here, "build_files", "build.sh");
const packages = join(here, "build_files", "packages.sh");

const core = ["curl", "gzip", "tar"];
const common = [
  "libatomic",
  "bind-utils",
  "iproute",
  "iputils",
  "coreutils",
  "jq",
  "ripgrep",
  "sudo",
  "watch",
  "diffutils",
  "git",
  "kcov",
  "vim",
];

const installCall = [
  "install",
  "--setopt=install_weak_deps=False",
  "-y",
  ...core,
  ...common,
];

// Make a directory with a bin directory and a ctx directory. The
// Containerfile copies build_files to /ctx, so a copy of build.sh runs the
// copy of packages.sh in the test directory. Each fake exits with the status
// the test gives. The copy runs the fake just.sh in the test directory,
// because the image puts that script under /ctx/packages.
function setup(t, status = {}) {
  const dir = mkdtempSync(join(tmpdir(), "devcontainer-base-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  const ctx = join(dir, "ctx");
  mkdirSync(join(ctx, "packages"), { recursive: true });
  for (const name of ["dnf", "rm"]) {
    writeFileSync(join(bin, name), fake(name, status[name]));
    chmodSync(join(bin, name), 0o755);
  }
  writeFileSync(
    join(ctx, "packages", "just.sh"),
    fake("just.sh", status["just.sh"]),
  );
  chmodSync(join(ctx, "packages", "just.sh"), 0o755);
  const script = join(dir, "build.sh");
  writeFileSync(
    script,
    replacePath(
      readFileSync(build, "utf8"),
      "/ctx/packages.sh",
      join(ctx, "packages.sh"),
      "build.sh does not run packages.sh.",
    ),
  );
  writeFileSync(
    join(ctx, "packages.sh"),
    replacePath(
      readFileSync(packages, "utf8"),
      "/ctx/packages/just.sh",
      join(ctx, "packages", "just.sh"),
      "packages.sh does not run just.sh.",
    ),
  );
  chmodSync(join(ctx, "packages.sh"), 0o755);
  return { dir, bin, script };
}

// A fake command writes its name and then one argument per line, and exits
// with the status the test gives.
function fake(name, status) {
  return [
    "#!/usr/bin/env bash",
    `printf '${name}\\n' >> "\${CALL_LOG}"`,
    'for arg in "$@"; do',
    '  printf "%s\\n" "$arg" >> "${CALL_LOG}"',
    "done",
    `exit '${status ?? 0}'`,
    "",
  ].join("\n");
}

// Replace one fixed path in a script. A missing path throws, so a change to
// the script fails the test instead of reading a path outside the test
// directory.
function replacePath(source, from, to, message) {
  if (!source.includes(from)) throw new Error(message);
  return source.split(from).join(to);
}

// Run a script with the fake commands.
function run(files, script) {
  return spawnSync("bash", [script], {
    encoding: "utf8",
    env: {
      PATH: `${files.bin}:${process.env.PATH}`,
      CALL_LOG: join(files.dir, "calls.log"),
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
  const names = ["dnf", "rm", "just.sh"];
  const list = [];
  for (const line of log(files)) {
    if (line === "") continue;
    if (names.includes(line)) list.push({ name: line, args: [] });
    else list[list.length - 1].args.push(line);
  }
  return list;
}

function callsOf(files, name) {
  return parsed(files)
    .filter((call) => call.name === name)
    .map((call) => call.args);
}

// Read one install call. The options of dnf and the package names can be in
// any order, so the test compares sorted lists and counts repeats.
function split(call) {
  const options = [];
  const names = [];
  for (let i = 0; i < call.length; i += 1) {
    const arg = call[i];
    if (arg === "-y") options.push(arg);
    else if (arg.startsWith("--setopt=")) options.push(arg);
    else if (arg.startsWith("-")) {
      options.push(arg);
      i += 1;
    } else names.push(arg);
  }
  return { options, names };
}

test("packages installs the expected packages after an upgrade", (t) => {
  const files = setup(t);
  const result = run(files, files.script);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const calls = callsOf(files, "dnf");
  assert.equal(calls.length, 3, "the script calls dnf three times");
  assert.deepEqual(calls[0], ["upgrade", "-y"], "the script upgrades first");
  const [kind, ...rest] = calls[1];
  assert.equal(kind, "install", "the second call installs packages");
  const { options, names } = split(rest);
  assert.deepEqual(
    options.toSorted(),
    ["--setopt=install_weak_deps=False", "-y"],
    "the call has the two options",
  );
  const expected = [...core, ...common];
  assert.deepEqual(
    names.toSorted(),
    expected.toSorted(),
    "the call has each expected package",
  );
  assert.equal(names.length, expected.length, "the list has each package once");
  assert.deepEqual(calls[2], ["clean", "all"], "the build cleans the caches");
});

test("build.sh runs just.sh and removes the package caches", (t) => {
  const files = setup(t);
  const result = run(files, files.script);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(callsOf(files, "just.sh"), [[]]);
  assert.deepEqual(callsOf(files, "rm"), [["-rf", "/var/lib/dnf"]]);
});

test("a failed just.sh run stops the cache removal", (t) => {
  const files = setup(t, { "just.sh": "1" });
  const result = run(files, files.script);
  assert.notEqual(result.status, 0, "the script stops after just.sh");
  assert.deepEqual(callsOf(files, "dnf"), [["upgrade", "-y"], installCall]);
  assert.deepEqual(callsOf(files, "rm"), []);
});

test("a failed package install stops the cache removal", (t) => {
  const files = setup(t, { dnf: "1" });
  const result = run(files, files.script);
  assert.notEqual(result.status, 0, "the install stops the script");
  assert.deepEqual(callsOf(files, "dnf"), [["upgrade", "-y"]]);
  assert.deepEqual(callsOf(files, "just.sh"), []);
  assert.deepEqual(callsOf(files, "rm"), []);
});
