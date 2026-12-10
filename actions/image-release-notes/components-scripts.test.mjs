import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// These tests run the real components scripts of the images. Each test puts
// fake commands first on PATH in place of the tools in the image. The tests
// show the rows that each script prints from the given output. They do not
// show that the tools in a built image print the same output.

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const scriptOf = (image) =>
  join(root, "images", image, "release-notes-components.sh");

const kairosRelease = (overrides = {}) => {
  const values = {
    KAIROS_INIT_VERSION: "4.9.0",
    KAIROS_MODEL: "generic",
    KAIROS_SOFTWARE_VERSION: "1.33.4+k3s1",
    KAIROS_SOFTWARE_VERSION_PREFIX: "1.33",
    KAIROS_VARIANT: "core",
    ...overrides,
  };
  return (
    Object.entries(values)
      .filter(([, value]) => value !== null)
      .map(([key, value]) => `${key}="${value}"`)
      .join("\n") + "\n"
  );
};

// A directory that exists, for `mkdtempSync` to create the test directory in.
// `tmpdir()` returns the path that TMPDIR names. It does not check that the
// path exists. The helper checks each candidate and picks a directory. A
// TMPDIR that names a regular file thus does not pass the check. The helper
// falls back to /tmp and then to the OS temporary directory.
const existingTmpdir = () =>
  [tmpdir(), "/tmp", "/var/tmp"].find((path) =>
    statSync(path, { throwIfNoEntry: false })?.isDirectory(),
  ) ?? tmpdir();

// Make a temporary directory with a bin directory that holds the fake
// commands. The test context removes the directory after the test.
function setup(t) {
  const dir = mkdtempSync(join(existingTmpdir(), "components-script-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  return { dir, bin };
}

function shellQuote(text) {
  return `'${text.replaceAll("'", `'\\''`)}'`;
}

// Write a fake command that prints one line. A test then picks the output
// that the tool in the image would print.
function fakeCommand(bin, name, output) {
  writeFileSync(
    join(bin, name),
    `#!/bin/sh\nprintf '%s\\n' ${shellQuote(output)}\n`,
  );
  chmodSync(join(bin, name), 0o755);
}

// Run a components script with /bin/sh, like `docker run --entrypoint /bin/sh`
// does in the image. The fake commands are first on PATH. The fixed PATH keeps
// a tool of the host, such as a local Homebrew, out of the test.
function run(script, bin) {
  const result = spawnSync("/bin/sh", [script], {
    encoding: "utf8",
    env: { PATH: `${bin}:/usr/bin:/bin` },
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

const kairosPathLine = "kairos_release=/etc/kairos-release";

// The Kairos script reads a fixed path. Copy the script and replace that path
// with a path in the test directory. The copy is otherwise the same file. A
// change to the path line stops the test, so no test reads the real file.
// A replacement callback gives the quoted path to the script as literal text,
// so a space in the temporary directory cannot split the assignment.
function kairosCopy(dir, releasePath) {
  const source = readFileSync(scriptOf("kairos-fedora"), "utf8");
  assert.ok(
    source.includes(kairosPathLine),
    `the Kairos script must contain ${kairosPathLine}`,
  );
  const copy = join(dir, "kairos-components.sh");
  writeFileSync(
    copy,
    source.replace(
      kairosPathLine,
      () => `kairos_release=${shellQuote(releasePath)}`,
    ),
  );
  return copy;
}

function kairosRun(t, dir, bin, release) {
  const path = join(dir, "kairos-release");
  writeFileSync(path, release);
  return run(kairosCopy(dir, path), bin);
}

test("the Kairos script prints the agent, init, Kubernetes, variant, and model rows", (t) => {
  const { dir, bin } = setup(t);
  fakeCommand(bin, "kairos-agent", "kairos-agent version 4.9.0");
  assert.equal(
    kairosRun(t, dir, bin, kairosRelease()),
    [
      "Kairos Agent\t4.9.0",
      "kairos-init\t4.9.0",
      "Kubernetes (1.33)\t1.33.4+k3s1",
      "Variant\tcore",
      "Model\tgeneric",
      "",
    ].join("\n"),
  );
});

test("the Kairos script reads the kairos 4 agent format", (t) => {
  const { dir, bin } = setup(t);
  fakeCommand(bin, "kairos-agent", "kairos 4.9.0");
  assert.equal(
    kairosRun(t, dir, bin, kairosRelease()).split("\n")[0],
    "Kairos Agent\t4.9.0",
  );
});

test("the Kairos script reads the kairos 2 agent format", (t) => {
  const { dir, bin } = setup(t);
  fakeCommand(bin, "kairos-agent", "kairos-agent version 2.5.0");
  assert.equal(
    kairosRun(t, dir, bin, kairosRelease()).split("\n")[0],
    "Kairos Agent\t2.5.0",
  );
});

test("the Kairos script omits the agent row when the agent prints no version", (t) => {
  const { dir, bin } = setup(t);
  fakeCommand(bin, "kairos-agent", "error: unknown command");
  assert.equal(
    kairosRun(t, dir, bin, kairosRelease()),
    [
      "kairos-init\t4.9.0",
      "Kubernetes (1.33)\t1.33.4+k3s1",
      "Variant\tcore",
      "Model\tgeneric",
      "",
    ].join("\n"),
  );
});

test("the Kairos script omits a row when the release file has no value", (t) => {
  const { dir, bin } = setup(t);
  fakeCommand(bin, "kairos-agent", "kairos-agent version 4.9.0");
  assert.equal(
    kairosRun(
      t,
      dir,
      bin,
      kairosRelease({ KAIROS_VARIANT: null, KAIROS_MODEL: null }),
    ),
    [
      "Kairos Agent\t4.9.0",
      "kairos-init\t4.9.0",
      "Kubernetes (1.33)\t1.33.4+k3s1",
      "",
    ].join("\n"),
  );
});

test("the Kairos script prints no rows when the release file is absent", (t) => {
  const { dir, bin } = setup(t);
  fakeCommand(bin, "kairos-agent", "kairos-agent version 4.9.0");
  assert.equal(run(kairosCopy(dir, join(dir, "absent")), bin), "");
});

test("the Devcontainer Base script prints the just row", (t) => {
  const { bin } = setup(t);
  fakeCommand(bin, "just", "just 1.42.0");
  assert.equal(run(scriptOf("devcontainer-base"), bin), "just\t1.42.0\n");
});

test("the Devcontainer Base script omits the just row when the version line has no value", (t) => {
  const { bin } = setup(t);
  fakeCommand(bin, "just", "error: bad option");
  assert.equal(run(scriptOf("devcontainer-base"), bin), "");
});

test("the GitHub Runner CI script prints the Homebrew and just rows", (t) => {
  const { bin } = setup(t);
  fakeCommand(bin, "brew", "Homebrew 4.5.0");
  fakeCommand(bin, "just", "just 1.42.0");
  assert.equal(
    run(scriptOf("github-runner-ci"), bin),
    "Homebrew\t4.5.0\njust\t1.42.0\n",
  );
});

test("the GitHub Runner CI script omits the Homebrew row when brew is absent", (t) => {
  const { bin } = setup(t);
  fakeCommand(bin, "just", "just 1.42.0");
  assert.equal(run(scriptOf("github-runner-ci"), bin), "just\t1.42.0\n");
});
