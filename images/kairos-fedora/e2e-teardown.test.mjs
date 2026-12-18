import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The teardown of e2e.sh has three helpers. `collect_ssh_diagnostics` copies
// guest facts into the log directory, but only when the SSH connection is
// ready. `on_exit` runs on each exit: it prints the phase and the log directory
// on a failure, collects the diagnostics, stops QEMU, and exits with the same
// status. No test called the three helpers. The `cleanup_qemu` arm has a race
// against a child process, so these tests use it only after that process ends.
//
// The harness takes the functions of e2e.sh and sets each setting to a
// temporary directory. It does not run main(). A fake ssh writes the guest
// facts.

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
    "E2E_K3S_TIMEOUT=1m",
    'qemu_pid=""',
    "ssh_ready=0",
    'phase="host"',
    "",
  ].join("\n");
}

function prepare() {
  const dir = mkdtempSync(join(tmpdir(), "teardown-"));
  mkdirSync(join(dir, "work", "logs"), { recursive: true });
  return dir;
}

// The fake ssh answers each remote command with a fixed line, so a file name
// and its content show that the helper ran the command. It answers only the
// destination of ssh_cmd. It stops at once when it finds no such destination,
// so a changed destination fails a test and does not loop.
function fakeSsh(dir) {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    join(bin, "ssh"),
    [
      "#!/usr/bin/env bash",
      'while (( $# )) && [[ "$1" == -* || "$1" == /* ]]; do shift; done',
      'while (( $# )) && [[ "$1" != "kairos@127.0.0.1" ]]; do shift; done',
      "if (( $# == 0 )); then",
      "    printf 'fake ssh: no destination kairos@127.0.0.1\\n' >&2",
      "    exit 255",
      "fi",
      "shift",
      'printf "answer for %s\\n" "$*"',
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

const logsOf = (dir) => readdirSync(join(dir, "work", "logs")).sort();

test("the diagnostics copy the five guest facts when SSH is ready", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(dir, "ssh_ready=1\ncollect_ssh_diagnostics");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "==> Collecting guest diagnostics\n");
    assert.deepEqual(logsOf(dir), [
      "guest-journalctl-b.log",
      "guest-k3s-nodes.txt",
      "guest-k3s-pods.txt",
      "guest-os-release.txt",
      "guest-systemctl-failed.txt",
    ]);
    assert.match(
      readFileSync(join(dir, "work", "logs", "guest-os-release.txt"), "utf8"),
      /^answer for cat \/etc\/os-release$/m,
    );
    assert.match(
      readFileSync(join(dir, "work", "logs", "guest-journalctl-b.log"), "utf8"),
      /^answer for sudo -n journalctl -b --no-pager$/m,
    );
    assert.match(
      readFileSync(join(dir, "work", "logs", "guest-k3s-nodes.txt"), "utf8"),
      /^answer for sudo -n env KUBECONFIG=\/etc\/rancher\/k3s\/k3s.yaml k3s kubectl get nodes -o wide$/m,
    );
    assert.match(
      readFileSync(join(dir, "work", "logs", "guest-k3s-pods.txt"), "utf8"),
      /answer for sudo -n env KUBECONFIG=\/etc\/rancher\/k3s\/k3s.yaml k3s kubectl get pods -A -o wide$/m,
    );
    assert.match(
      readFileSync(
        join(dir, "work", "logs", "guest-systemctl-failed.txt"),
        "utf8",
      ),
      /^answer for sudo -n systemctl --failed --no-pager$/m,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A change to the ssh destination of ssh_cmd must make the fake client fail at
// once. A fake client that consumed all arguments would loop on shift, and the
// test run would hang instead of fail.
test("the fake client fails at once when ssh names another destination", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = spawnSync(
      join(dir, "bin", "ssh"),
      [
        "-F",
        "/dev/null",
        "-i",
        "key",
        "-p",
        "10022",
        "kairos@localhost",
        "true",
      ],
      { encoding: "utf8", timeout: 10000 },
    );
    assert.ifError(result.error);
    assert.equal(result.status, 255, result.stderr);
    assert.match(result.stderr, /fake ssh: no destination kairos@127.0.0.1/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the diagnostics copy nothing when SSH is not ready", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(dir, "ssh_ready=0\ncollect_ssh_diagnostics");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.deepEqual(logsOf(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The guest facts stay in the log when a command fails, because a failed e2e
// run needs them. The `|| true` after each command keeps the helper alive.
test("a failed guest command does not stop the diagnostics or the script", () => {
  const dir = prepare();
  try {
    const bin = join(dir, "bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(
      join(bin, "ssh"),
      [
        "#!/usr/bin/env bash",
        'printf "ssh exploded\\n" >&2',
        "exit 255",
        "",
      ].join("\n"),
    );
    chmodSync(join(bin, "ssh"), 0o755);
    const result = run(dir, "ssh_ready=1\ncollect_ssh_diagnostics\necho done");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "done\n");
    assert.equal(logsOf(dir).length, 5);
    assert.equal(
      readFileSync(join(dir, "work", "logs", "guest-k3s-nodes.txt"), "utf8"),
      "ssh exploded\n",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the cleanup does nothing when the QEMU process has ended", () => {
  const dir = prepare();
  try {
    const result = run(
      dir,
      'sleep 0.01 &\nqemu_pid=$!\nwait "$qemu_pid" || true\ncleanup_qemu\necho done',
    );
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "done\n");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a clean exit runs no diagnostics and keeps the status zero", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(dir, "ssh_ready=1\ntrap on_exit EXIT");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
    assert.deepEqual(logsOf(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a failed exit prints the phase, collects the facts, and keeps the status", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(
      dir,
      "ssh_ready=1\nphase=validate\ntrap on_exit EXIT\nfalse",
    );
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.equal(
      result.stderr,
      [
        "E2E failed during phase: validate",
        "==> Collecting guest diagnostics",
        `Logs are in ${join(dir, "work", "logs")}`,
        "",
      ].join("\n"),
    );
    assert.equal(logsOf(dir).length, 5);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
