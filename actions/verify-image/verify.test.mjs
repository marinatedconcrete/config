import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// These tests run verify.sh with stub commands. They show how the script checks
// the image reference, builds the cosign command, and checks the download. They
// do not show that a real cosign accepts a real signature. The workflow in
// .github/workflows/verify-image.yml shows that.

const here = dirname(fileURLToPath(import.meta.url));
const repository = join(here, "..", "..");
// VERIFY_SCRIPT lets a reviewer run the tests on a changed copy.
const scriptPath = process.env.VERIFY_SCRIPT ?? join(here, "verify.sh");

const DIGEST = `sha256:${"a".repeat(64)}`;
const IDENTITY_ISSUER = "https://token.actions.githubusercontent.com";
const identityFor = (file) =>
  `https://github.com/marinatedconcrete/config/.github/workflows/${file}@refs/heads/main`;

function stub(directory, name, body) {
  const file = join(directory, name);
  writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(file, 0o755);
  return file;
}

// The curl stub records its arguments and writes fixed bytes to --output.
// The uname stub reports the architecture in STUB_ARCH.
function setup() {
  const directory = mkdtempSync(join(tmpdir(), "verify-image-"));
  stub(
    directory,
    "curl",
    `printf '%s\\n' "$*" >> "${directory}/curl-calls"
while (($# > 0)); do
    if [[ "$1" == --output ]]; then printf 'not cosign' > "$2"; fi
    shift
done`,
  );
  stub(
    directory,
    "uname",
    `if [[ "\${1:-}" == -m ]]; then echo "\${STUB_ARCH:-x86_64}"; else echo "\${STUB_OS:-Linux}"; fi`,
  );
  const cosign = stub(
    directory,
    "cosign",
    `printf '%s\\n' "$*" > "${directory}/cosign-args"
exit "\${STUB_COSIGN_EXIT:-0}"`,
  );
  return { directory, cosign };
}

function run(image, { directory, cosign }, env = {}) {
  const result = spawnSync("bash", [scriptPath], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${directory}${delimiter}${process.env.PATH}`,
      IMAGE: image,
      ...env,
    },
  });
  return {
    status: result.status,
    stderr: result.stderr,
    curlCalls: existsSync(join(directory, "curl-calls"))
      ? readFileSync(join(directory, "curl-calls"), "utf8")
      : "",
    cosignArgs: existsSync(join(directory, "cosign-args"))
      ? readFileSync(join(directory, "cosign-args"), "utf8").trim()
      : "",
  };
}

const withCosign = (fixture) => ({ COSIGN_BIN: fixture.cosign });

test("an empty image input fails before any download", () => {
  const fixture = setup();
  const result = run("", fixture);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /IMAGE environment variable is empty/);
  assert.equal(result.curlCalls, "");
});

for (const [label, image] of [
  ["no digest", "ghcr.io/marinatedconcrete/kairos-fedora:1.3.0"],
  ["a bare name", "ghcr.io/marinatedconcrete/kairos-fedora"],
  [
    "a short digest",
    `ghcr.io/marinatedconcrete/kairos-fedora@sha256:${"a".repeat(63)}`,
  ],
  [
    "a digest with upper case",
    `ghcr.io/marinatedconcrete/kairos-fedora@sha256:${"A".repeat(64)}`,
  ],
  [
    "a digest that is not sha256",
    `ghcr.io/marinatedconcrete/kairos-fedora@sha512:${"a".repeat(64)}`,
  ],
]) {
  test(`${label} fails before any download`, () => {
    const fixture = setup();
    const result = run(image, fixture);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /must end with @sha256:<64 hex characters>/);
    assert.equal(result.curlCalls, "");
    assert.equal(result.cosignArgs, "");
  });
}

for (const [label, ref] of [
  ["another owner", "ghcr.io/someone-else/kairos-fedora"],
  ["another registry", "docker.io/marinatedconcrete/kairos-fedora"],
  ["an owner with upper case", "ghcr.io/MarinatedConcrete/kairos-fedora"],
  ["a longer owner", "ghcr.io/marinatedconcrete-fork/kairos-fedora"],
  ["no registry", "marinatedconcrete/kairos-fedora"],
]) {
  test(`${label} fails before any download`, () => {
    const fixture = setup();
    const result = run(`${ref}@${DIGEST}`, fixture);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /must be in ghcr\.io\/marinatedconcrete\//);
    assert.equal(result.curlCalls, "");
    assert.equal(result.cosignArgs, "");
  });
}

for (const name of ["not-an-image", "kairos", "kairos-fedora/extra", ""]) {
  test(`the unknown name "${name}" fails before any download`, () => {
    const fixture = setup();
    const result = run(
      `ghcr.io/marinatedconcrete/${name}:1.0.0@${DIGEST}`,
      fixture,
    );
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      new RegExp(`does not sign an image named "${name}"`),
    );
    assert.equal(result.curlCalls, "");
    assert.equal(result.cosignArgs, "");
  });
}

const table = readFileSync(join(here, "signed-images.txt"), "utf8")
  .split("\n")
  .filter((line) => line !== "" && !line.startsWith("#"))
  .map((line) => line.split(" "));

for (const [name, file] of table) {
  test(`${name} is verified against ${file} on the main branch`, () => {
    const fixture = setup();
    const image = `ghcr.io/marinatedconcrete/${name}:1.0.0@${DIGEST}`;
    const result = run(image, fixture, withCosign(fixture));
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      result.cosignArgs,
      `verify ${image} --certificate-identity ${identityFor(file)} --certificate-oidc-issuer ${IDENTITY_ISSUER}`,
    );
    assert.equal(result.curlCalls, "");
  });
}

test("an image with no tag is accepted", () => {
  const fixture = setup();
  const image = `ghcr.io/marinatedconcrete/devcontainer-base@${DIGEST}`;
  const result = run(image, fixture, withCosign(fixture));
  assert.equal(result.status, 0, result.stderr);
});

test("a failed cosign check fails the script and names the workflow", () => {
  const fixture = setup();
  const result = run(
    `ghcr.io/marinatedconcrete/devcontainer-base@${DIGEST}`,
    fixture,
    { ...withCosign(fixture), STUB_COSIGN_EXIT: "1" },
  );
  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /No valid signature from image-devcontainer-base\.yml on the main branch/,
  );
});

for (const [arch, expected] of [
  ["x86_64", "amd64"],
  ["aarch64", "arm64"],
]) {
  test(`${arch} downloads cosign-linux-${expected} and rejects a wrong digest`, () => {
    const fixture = setup();
    const result = run(
      `ghcr.io/marinatedconcrete/kairos-fedora@${DIGEST}`,
      fixture,
      { STUB_ARCH: arch },
    );
    assert.equal(result.status, 1);
    assert.match(result.curlCalls, new RegExp(`/cosign-linux-${expected}\\n$`));
    assert.match(result.stderr, /The cosign download has sha256 /);
    assert.equal(result.cosignArgs, "");
  });
}

test("an unsupported architecture fails before any download", () => {
  const fixture = setup();
  const result = run(
    `ghcr.io/marinatedconcrete/kairos-fedora@${DIGEST}`,
    fixture,
    { STUB_ARCH: "riscv64" },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unsupported architecture: riscv64/);
  assert.equal(result.curlCalls, "");
});

test("an operating system other than Linux fails before any download", () => {
  const fixture = setup();
  const result = run(
    `ghcr.io/marinatedconcrete/kairos-fedora@${DIGEST}`,
    fixture,
    { STUB_OS: "Darwin" },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /runs only on Linux/);
  assert.equal(result.curlCalls, "");
});

test("both cosign pins use the same version", () => {
  const text = readFileSync(scriptPath, "utf8");
  const versions = [...text.matchAll(/^COSIGN_\w+_VERSION=(\S+)$/gm)].map(
    (match) => match[1],
  );
  assert.equal(versions.length, 2);
  assert.equal(new Set(versions).size, 1);
});

test("both cosign digests have 64 lower case hex characters", () => {
  const text = readFileSync(scriptPath, "utf8");
  const digests = [...text.matchAll(/^COSIGN_\w+_DIGEST=(\S*)$/gm)].map(
    (match) => match[1],
  );
  assert.equal(digests.length, 2);
  for (const digest of digests) {
    assert.match(
      digest,
      /^[a-f0-9]{64}$/,
      `the digest "${digest}" is not a sha256 in the form that Renovate reads`,
    );
  }
});

test("the cosign pins have different digests", () => {
  const text = readFileSync(scriptPath, "utf8");
  const digests = [...text.matchAll(/^COSIGN_\w+_DIGEST=(\S*)$/gm)].map(
    (match) => match[1],
  );
  assert.equal(digests.length, 2);
  assert.notEqual(
    digests[0],
    digests[1],
    "AMD64 and ARM64 have the same digest, so one pin is wrong",
  );
});

// The table must match the workflows that sign images. A workflow that signs an
// image and has no table entry makes the action reject a valid image.
const workflowDirectory = join(repository, ".github", "workflows");
const workflowText = (file) =>
  readFileSync(join(workflowDirectory, file), "utf8");

test("each table workflow signs and verifies with the identity of the action", () => {
  for (const file of new Set(table.map(([, workflow]) => workflow))) {
    const text = workflowText(file);
    assert.match(text, /cosign sign /, `${file} does not sign`);
    assert.ok(
      text.includes(`/.github/workflows/${file}@refs/heads/main`),
      `${file} does not verify with its own identity`,
    );
  }
});

test("each workflow that signs an image has table entries", () => {
  const signing = readdirSync(workflowDirectory).filter((file) =>
    /cosign sign /.test(workflowText(file)),
  );
  assert.deepEqual(
    [...new Set(table.map(([, workflow]) => workflow))].sort(),
    signing.sort(),
  );
});

test("the images that release-package.yml signs match the table", () => {
  const needs = /\n {2}sign:\n {4}needs:\n\s*\[([^\]]*)\]/.exec(
    workflowText("release-package.yml"),
  );
  assert.ok(needs, "release-package.yml has no sign job with a needs list");
  const signed = needs[1]
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
    .sort();
  const listed = table
    .filter(([, file]) => file === "release-package.yml")
    .map(([name]) => name)
    .sort();
  assert.deepEqual(listed, signed);
});

test("image-devcontainer-base.yml signs devcontainer-base", () => {
  assert.ok(
    workflowText("image-devcontainer-base.yml").includes(
      "IMAGE: ghcr.io/${{ github.repository_owner }}/devcontainer-base\n",
    ),
  );
  assert.ok(
    table.some(
      ([name, file]) =>
        name === "devcontainer-base" && file === "image-devcontainer-base.yml",
    ),
  );
});
