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

// The SSH key exchange check in e2e.sh runs after the first boot and after the
// reboot. It reads the handshake log that the SSH client writes in debug mode.
// The check stops the script on a failed connection, on an algorithm that is
// not post-quantum, and on a log with no algorithm line. These tests use a fake
// ssh that writes the handshake line and exits with a given status. The tests
// need no SSH server, no QEMU, and no network.
//
// The harness takes the functions of e2e.sh and sets each setting to a
// temporary directory. It does not run main(). The fake ssh answers the
// connection that the check makes, so no test opens a real connection.

const here = dirname(fileURLToPath(import.meta.url));
const start_line = "log() {";
const end_line = "main() {";

function harness(dir) {
  const lines = readFileSync(join(here, "e2e.sh"), "utf8").split("\n");
  const start = lines.indexOf(start_line);
  const end = lines.indexOf(end_line);
  if (start === -1 || end === -1) {
    throw new Error(
      `e2e.sh has no "${start_line}" line or no "${end_line}" line.`,
    );
  }
  return [
    "set -euo pipefail",
    ...lines.slice(start, end - 1),
    `script_dir="${dir}"`,
    `repo_root="${dir}"`,
    `E2E_WORKDIR="${dir}/work"`,
    'logs_dir="${E2E_WORKDIR}/logs"',
    `ssh_key="${dir}/work/id_ed25519"`,
    "E2E_SSH_PORT=10022",
    "",
  ].join("\n");
}

function prepare() {
  const dir = mkdtempSync(join(tmpdir(), "ssh-pqc-"));
  mkdirSync(join(dir, "work", "logs"), { recursive: true });
  return dir;
}

// The fake ssh writes the handshake line that the SSH client writes in debug
// mode when it negotiates the algorithm. The real client writes that line only
// when the arguments set `-o LogLevel=DEBUG1`, so the fake ssh reads its own
// arguments and writes the line only then. If the check stops asking for the
// debug level, the fake writes no line and the tests fail. An empty `algorithm`
// writes no line.
function fakeSsh(dir, { status = 0, algorithm = "", stderr = "" } = {}) {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    join(bin, "ssh"),
    [
      "#!/usr/bin/env bash",
      "log_level=",
      "prev=",
      'for arg in "$@"; do',
      '  if [[ "$prev" == "-o" && "$arg" == LogLevel=* ]]; then',
      '    log_level="${arg#LogLevel=}"',
      "  fi",
      '  prev="$arg"',
      "done",
      ...(algorithm
        ? [
            'if [[ "$log_level" == DEBUG1 ]]; then',
            `  printf 'debug1: kex: algorithm: ${algorithm}\\r\\n' >&2`,
            "fi",
          ]
        : []),
      ...(stderr ? [`printf '%s\\n' "${stderr}" >&2`] : []),
      `exit ${status}`,
      "",
    ].join("\n"),
  );
  chmodSync(join(bin, "ssh"), 0o755);
}

function run(dir, body) {
  const script = join(dir, "harness.sh");
  writeFileSync(script, harness(dir));
  return spawnSync("bash", ["-c", `source "${script}"\n${body}`], {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${join(dir, "bin")}:${process.env.PATH}`,
    },
  });
}

function check(dir, body, options) {
  fakeSsh(dir, options);
  return run(dir, body);
}

const algorithms = [
  "mlkem768x25519-sha256",
  "sntrup761x25519-sha512",
  "sntrup761x25519-sha512@openssh.com",
];

test("each accepted algorithm passes in both checks", () => {
  for (const stage of ["first-boot", "after-reboot"]) {
    for (const algorithm of algorithms) {
      const dir = prepare();
      try {
        const result = check(dir, `check_ssh_pqc ${stage}`, { algorithm });
        assert.ifError(result.error);
        assert.equal(result.status, 0, result.stderr);
        assert.equal(
          result.stderr,
          `==> Checking SSH post-quantum key exchange (${stage})\n==> SSH negotiated ${algorithm}\n`,
        );
        assert.equal(
          readFileSync(
            join(dir, "work", "logs", `ssh-kex-${stage}.log`),
            "utf8",
          ),
          `debug1: kex: algorithm: ${algorithm}\r\n`,
        );
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }
});

test("a classical algorithm stops the script", () => {
  const dir = prepare();
  try {
    const result = check(dir, "check_ssh_pqc first-boot", {
      algorithm: "ecdh-sha2-nistp256",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(
      result.stderr.trimEnd().split("\n").at(-1),
      `ERROR: Expected post-quantum SSH key exchange; got 'ecdh-sha2-nistp256'. See ${join(dir, "work", "logs", "ssh-kex-first-boot.log")}`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an algorithm that is only part of an accepted name stops the script", () => {
  const dir = prepare();
  try {
    const result = check(dir, "check_ssh_pqc after-reboot", {
      algorithm: "mlkem768x25519-sha256x",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /got 'mlkem768x25519-sha256x'\./);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A log with no algorithm line is a missing value, not an empty match.
test("a handshake log with no algorithm line stops the script", () => {
  const dir = prepare();
  try {
    const result = check(dir, "check_ssh_pqc first-boot", {});
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /got '<missing>'\./);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a failed SSH connection stops the script before the algorithm read", () => {
  const dir = prepare();
  try {
    const result = check(dir, "check_ssh_pqc after-reboot", {
      status: 255,
      stderr: "ssh: connect to host 127.0.0.1 port 10022: Connection refused",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(
      result.stderr.trimEnd().split("\n").at(-1),
      `ERROR: SSH connection failed. See ${join(dir, "work", "logs", "ssh-kex-after-reboot.log")}`,
    );
    assert.equal(
      readFileSync(
        join(dir, "work", "logs", "ssh-kex-after-reboot.log"),
        "utf8",
      ),
      "ssh: connect to host 127.0.0.1 port 10022: Connection refused\n",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
