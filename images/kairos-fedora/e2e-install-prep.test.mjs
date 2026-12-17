import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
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

// main() of e2e.sh prepares the install with two helpers. `find_ovmf_pair`
// writes the firmware code path on its first line and the matching variables
// path on its second line. `generate_cloud_config` writes the cloud config
// with the guest hostname and the public key of the test SSH key. No test
// called the two helpers.
//
// The harness takes the functions of e2e.sh from its `log()` line to its
// `main()` line and sets each setting to a temporary directory. It does not
// run main(), so no test starts QEMU. The harness rewrites the firmware paths
// of find_ovmf_pair into the temporary directory, so a test reads no file of
// the host.

const here = dirname(fileURLToPath(import.meta.url));
const start_line = "log() {";
const end_line = "main() {";

// The candidate firmware paths, in the order of the loop in find_ovmf_pair.
// The harness replaces the system directory with the temporary directory.
const firmware_code_paths = [
  "/usr/share/OVMF/OVMF_CODE_4M.fd",
  "/usr/share/OVMF/OVMF_CODE.fd",
  "/usr/share/edk2/ovmf/OVMF_CODE.fd",
];

function harness(dir) {
  const lines = readFileSync(join(here, "e2e.sh"), "utf8").split("\n");
  const start = lines.indexOf(start_line);
  const end = lines.indexOf(end_line);
  if (start === -1 || end === -1) {
    throw new Error(
      `e2e.sh has no "${start_line}" line or no "${end_line}" line.`,
    );
  }
  // The loop reads three absolute paths. The harness rewrites each one into
  // the temporary directory, so the test never reads the host firmware.
  const body = lines
    .slice(start, end - 1)
    .join("\n")
    .replaceAll("/usr/share/OVMF/", `${dir}/firmware/OVMF/`)
    .replaceAll("/usr/share/edk2/ovmf/", `${dir}/firmware/edk2/ovmf/`);
  return [
    "set -euo pipefail",
    body,
    `script_dir="${dir}"`,
    `repo_root="${dir}"`,
    `E2E_WORKDIR="${dir}/work"`,
    'logs_dir="${E2E_WORKDIR}/logs"',
    `ssh_key="${dir}/work/id_ed25519"`,
    `cloud_config="${dir}/work/install-cloud-config.yaml"`,
    'guest_hostname="kairos-fedora-e2e"',
    "",
  ].join("\n");
}

function prepare() {
  const dir = mkdtempSync(join(tmpdir(), "install-prep-"));
  mkdirSync(join(dir, "work"), { recursive: true });
  return dir;
}

// Write the files of the firmware candidates that the arguments name. A code
// path gets a file in `<dir>/firmware`. The variables file, the code path with
// CODE changed to VARS, gets a file only when vars is true.
function firmware(dir, candidates, { vars = true } = {}) {
  for (const code_path of candidates) {
    const local = join(dir, "firmware", code_path.replace("/usr/share/", ""));
    mkdirSync(dirname(local), { recursive: true });
    writeFileSync(local, "code\n");
    if (vars) writeFileSync(local.replace("CODE", "VARS"), "vars\n");
  }
}

// Write the harness once, so each helper sources the same file.
function harnessScript(dir) {
  const script = join(dir, "harness.sh");
  if (!existsSync(script)) writeFileSync(script, harness(dir));
  return script;
}

// Run a helper of the harness. The first argument after the directory is the
// harness body. The third argument adds directories to PATH.
function run(dir, body, extraPath = []) {
  return spawnSync("bash", ["-c", `source "${harnessScript(dir)}"\n${body}`], {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: [...extraPath, process.env.PATH].join(":"),
    },
  });
}

// The harness reads the cloud config path, not a logs directory path. A test
// that reads the file keeps its own copy of the path.
const cloudConfigOf = (dir) =>
  readFileSync(join(dir, "work", "install-cloud-config.yaml"), "utf8");

test("the first firmware candidate with a complete pair is the pair", () => {
  const dir = prepare();
  try {
    firmware(dir, firmware_code_paths);
    // The first candidate keeps a variables file and no code file. The loop
    // must skip it and take the second candidate.
    rmSync(join(dir, "firmware", "OVMF", "OVMF_CODE_4M.fd"));
    const result = run(dir, "find_ovmf_pair");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      result.stdout,
      [
        join(dir, "firmware", "OVMF", "OVMF_CODE.fd"),
        join(dir, "firmware", "OVMF", "OVMF_VARS.fd"),
        "",
      ].join("\n"),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the first candidate wins when all firmware files exist", () => {
  const dir = prepare();
  try {
    firmware(dir, firmware_code_paths);
    const result = run(dir, "find_ovmf_pair");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      result.stdout,
      [
        join(dir, "firmware", "OVMF", "OVMF_CODE_4M.fd"),
        join(dir, "firmware", "OVMF", "OVMF_VARS_4M.fd"),
        "",
      ].join("\n"),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a code file without a variables file is skipped", () => {
  const dir = prepare();
  try {
    // Only the last candidate has a pair. The first two have a code file and
    // no variables file, so a loop that reads the code path alone fails.
    firmware(dir, [firmware_code_paths[0], firmware_code_paths[1]], {
      vars: false,
    });
    firmware(dir, [firmware_code_paths[2]]);
    const result = run(dir, "find_ovmf_pair");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      result.stdout,
      [
        join(dir, "firmware", "edk2", "ovmf", "OVMF_CODE.fd"),
        join(dir, "firmware", "edk2", "ovmf", "OVMF_VARS.fd"),
        "",
      ].join("\n"),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("no firmware pair stops main", () => {
  const dir = prepare();
  try {
    const result = run(dir, "find_ovmf_pair");
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /could not find OVMF_CODE\/OVMF_VARS firmware files/,
    );
    assert.equal(result.stdout, "");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The fake ssh-keygen writes the private key and the public key, as the real
// program does, so generate_cloud_config reads a real public key file.
function fakeSshKeygen(dir) {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    join(bin, "ssh-keygen"),
    [
      "#!/usr/bin/env bash",
      'path=""',
      "while (( $# )); do",
      '    if [[ "$1" == -f ]]; then shift; path="$1"; fi',
      "    shift",
      "done",
      '[[ -n "${path:-}" ]] || { printf "fake ssh-keygen: no -f path\\n" >&2; exit 255; }',
      'printf "private key\\n" > "${path}"',
      'printf "ssh-ed25519 AAAA-test-public-key kairos-fedora-e2e\\n" > "${path}.pub"',
      "",
    ].join("\n"),
  );
  chmodSync(join(bin, "ssh-keygen"), 0o755);
}

// A hostname other than the production default. The helper must read the
// setting, so a template with a literal hostname fails this test.
const test_hostname = "install-prep-host";

test("the cloud config sets the hostname, the key user, and the public key", () => {
  const dir = prepare();
  try {
    fakeSshKeygen(dir);
    const result = run(
      dir,
      `guest_hostname="${test_hostname}"\ngenerate_cloud_config`,
      [join(dir, "bin")],
    );
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      cloudConfigOf(dir),
      [
        "#cloud-config",
        `hostname: ${test_hostname}`,
        "users:",
        "  - name: kairos",
        "    groups:",
        "      - admin",
        "    ssh_authorized_keys:",
        "      - ssh-ed25519 AAAA-test-public-key kairos-fedora-e2e",
        "k3s:",
        "  enabled: true",
        "",
      ].join("\n"),
    );
    // The private key file stays in the work directory, not in the config.
    assert.doesNotMatch(cloudConfigOf(dir), /private key/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an existing SSH key is used and not generated again", () => {
  const dir = prepare();
  try {
    fakeSshKeygen(dir);
    writeFileSync(join(dir, "work", "id_ed25519"), "private key\n");
    writeFileSync(
      join(dir, "work", "id_ed25519.pub"),
      "ssh-ed25519 AAAA-existing-key kairos-fedora-e2e\n",
    );
    const result = run(dir, "generate_cloud_config", [join(dir, "bin")]);
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.match(
      cloudConfigOf(dir),
      /^ {6}- ssh-ed25519 AAAA-existing-key kairos-fedora-e2e$/m,
    );
    // The fake ssh-keygen prints an error and exits 255 when it finds no -f
    // path. A changed key path would reach it, so the empty stderr shows that
    // the helper read the existing key.
    assert.equal(result.stderr, "");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a missing public key file stops the helper", () => {
  const dir = prepare();
  try {
    fakeSshKeygen(dir);
    writeFileSync(join(dir, "work", "id_ed25519"), "private key\n");
    const result = run(dir, "generate_cloud_config", [join(dir, "bin")]);
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /id_ed25519\.pub/);
    assert.equal(
      existsSync(join(dir, "work", "install-cloud-config.yaml")),
      false,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
