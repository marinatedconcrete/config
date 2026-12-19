import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The boot waits of e2e.sh wait for a guest or for the end of a VM. No test
// called them. `wait_for_qemu_exit` returns the status of the VM, or 124 and
// stops the VM when the deadline passes. `wait_for_ssh` and
// `reboot_and_wait_for_ssh` stop the script when the VM exits or the deadline
// passes, and each one sets `ssh_ready` on the success path. `wait_for_hostname`
// stops the script for the same reasons and keeps the last hostname result.
// `run_guest_checks` runs the guest checks in order and stops the script on the
// first failure. `require_cmd` stops the script for a command that is not in
// PATH.
//
// The harness takes the functions of e2e.sh and sets each setting to a
// temporary directory. It does not run main(). A fake ssh records each command
// and answers it by name. The tests use no QEMU, no VM, and no network. A fake
// sleep counts five seconds in `SECONDS` for each retry of a deadline wait and
// returns at once, so the loop body of a case adds its own step and the case
// reaches ten seconds after two steps. Each shell process of the harness is
// cheap but not free, so a case that needs more than a few loop bodies is a
// case to shrink, not a case to time. The watchdog sleep of `wait_for_qemu_exit`
// stays a real sleep.
//
// Each run sets the boot deadline to five seconds after the inherited
// environment, so a zero deadline from the caller cannot change an outcome. A
// deadline case sets its own value and overrides that setting.
//
// The guest cases check the required operations and their order, not the text
// of an operation. The VM workflow runs the actual commands and checks their
// results.
//
// A newline in the expected list is written as a separate argument to
// `assert.deepEqual`, so a helper that issues the wrong command fails here.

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
    // The fake clock of a deadline test. The polling sleep of a deadline wait
    // is five seconds. This function stands before the source of e2e.sh, so
    // every polling call gets the fake, which counts five seconds in `SECONDS`
    // and returns at once. A case then reaches its deadline after two steps and
    // waits on no real sleep. The watchdog sleep of `wait_for_qemu_exit` is
    // `$timeout_seconds`, so that call stays real, and the script of a QEMU VM
    // calls `command sleep`.
    'sleep() { if [[ "$1" == 5 ]]; then ((SECONDS += 5)); else command sleep "$@"; fi }',
    ...lines.slice(start, end - 1),
    `script_dir="${dir}"`,
    `repo_root="${dir}"`,
    `E2E_WORKDIR="${dir}/work"`,
    'logs_dir="${E2E_WORKDIR}/logs"',
    `ssh_key="${dir}/work/id_ed25519"`,
    "E2E_SSH_PORT=10022",
    "E2E_K3S_TIMEOUT=1m",
    'E2E_BOOT_TIMEOUT="${E2E_BOOT_TIMEOUT:-5s}"',
    'guest_hostname="kairos-fedora-e2e"',
    'qemu_pid=""',
    "ssh_ready=0",
    'phase="host"',
    "",
  ].join("\n");
}

function prepare() {
  const dir = mkdtempSync(join(tmpdir(), "boot-waits-"));
  mkdirSync(join(dir, "work", "logs"), { recursive: true });
  return dir;
}

// The fake ssh drops the options and the destination of ssh_cmd, records the
// remote command, and answers it by name. The `test` command of the reboot wait
// reports the new boot only after the reboot, which it records in a file. The
// fake stops at once when it finds no destination, so a changed destination
// fails a test and does not loop.
function fakeSsh(dir) {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    join(bin, "ssh"),
    [
      "#!/usr/bin/env bash",
      "set -euo pipefail",
      'while (( $# )) && [[ "$1" == -* || "$1" == /* ]]; do shift; done',
      'while (( $# )) && [[ "$1" != "kairos@127.0.0.1" ]]; do shift; done',
      "if (( $# == 0 )); then",
      "    printf 'fake ssh: no destination kairos@127.0.0.1\\n' >&2",
      "    exit 255",
      "fi",
      "shift",
      'command="$*"',
      'printf "%s\\n" "$command" >>"${FAKE_SSH_LOG}"',
      'if [[ -n "${FAKE_SSH_FAIL_MATCH:-}" && "$command" == *"${FAKE_SSH_FAIL_MATCH}"* ]]; then',
      "    exit 255",
      "fi",
      'case "$command" in',
      '    true) exit "${FAKE_SSH_TRUE_STATUS:-0}" ;;',
      "    hostname)",
      '        if [[ "${FAKE_SSH_HOSTNAME_EMPTY:-0}" == 1 ]]; then exit "${FAKE_SSH_HOSTNAME_STATUS:-0}"; fi',
      '        printf "%s\\n" "${FAKE_SSH_HOSTNAME:-kairos-fedora-e2e}"; exit "${FAKE_SSH_HOSTNAME_STATUS:-0}" ;;',
      '    "cat /proc/sys/kernel/random/boot_id")',
      '        if [[ -f "${FAKE_SSH_REBOOTED}" ]]; then printf "boot-2\\n"; else printf "boot-1\\n"; fi',
      "        exit 0",
      "        ;;",
      '    "sudo -n systemctl reboot")',
      '        if [[ "${FAKE_SSH_NO_REBOOT:-0}" != 1 ]]; then : >"${FAKE_SSH_REBOOTED}"; fi',
      '        exit "${FAKE_SSH_REBOOT_STATUS:-0}"',
      "        ;;",
      `    'test "$(cat /proc/sys/kernel/random/boot_id)"'*)`,
      '        if [[ -f "${FAKE_SSH_REBOOTED}" ]]; then exit "${FAKE_SSH_REBOOT_TEST_STATUS:-0}"; else exit 1; fi',
      "        ;;",
      "esac",
      "exit 0",
      "",
    ].join("\n"),
  );
  chmodSync(join(bin, "ssh"), 0o755);
}

function run(dir, body, env = {}) {
  const script = join(dir, "harness.sh");
  writeFileSync(script, harness(dir));
  return spawnSync("bash", ["-c", `source "${script}"\n${body}`], {
    cwd: dir,
    encoding: "utf8",
    stdin: "ignore",
    env: {
      ...process.env,
      // A zero deadline from the caller would end a success case before its
      // first step. A deadline case overrides this value in `env`.
      E2E_BOOT_TIMEOUT: "5s",
      PATH: `${join(dir, "bin")}:${process.env.PATH}`,
      FAKE_SSH_LOG: join(dir, "ssh.log"),
      FAKE_SSH_REBOOTED: join(dir, "rebooted"),
      ...env,
    },
  });
}

const callsOf = (dir) => {
  const log = join(dir, "ssh.log");
  if (!existsSync(log)) return [];
  return readFileSync(log, "utf8").trimEnd().split("\n");
};

const logsOf = (dir) => readdirSync(join(dir, "work", "logs")).sort();

// A VM that ends before the deadline is normal, but its status is the result.
// A helper that returns success for an early exit fails here.
test("the QEMU wait returns the status of the VM", () => {
  const dir = prepare();
  try {
    const result = run(
      dir,
      [
        "bash -c 'sleep 0.02; exit 7' &",
        "qemu_pid=$!",
        "if wait_for_qemu_exit 1s; then echo status=0; else echo status=$?; fi",
        "",
      ].join("\n"),
    );
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "status=7\n");
    assert.equal(result.stderr, "");
    assert.deepEqual(logsOf(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A VM that runs past the install deadline is a failure. The watchdog returns
// 124 and stops the VM, and the helper removes its marker. The wait takes the
// one second deadline and not the thirty seconds of the VM. The child records
// TERM, so a child that ends without a signal cannot pass this case.
test("the QEMU wait returns 124 and stops the VM at the deadline", () => {
  const dir = prepare();
  // The child keeps the output descriptors of this script, so its script
  // writes them to a file. The test then does not wait for the child. The
  // script reports TERM and ends at once, so a stop and a natural end differ.
  const child_stopped = join(dir, "child-stopped");
  const child_script = join(dir, "vm.sh");
  writeFileSync(
    child_script,
    [
      "#!/usr/bin/env bash",
      `trap 'printf "term\\n" >>"${child_stopped}"; exit 0' TERM`,
      // A loop of command sleeps, so the harness sleep function cannot make
      // the child end without a signal. The child ends on its own after
      // thirty seconds, so the test does not keep its descriptors.
      "while (( SECONDS < 30 )); do command sleep 1; done",
      "",
    ].join("\n"),
  );
  try {
    const result = run(
      dir,
      [
        `bash "${child_script}" >/dev/null 2>&1 &`,
        "qemu_pid=$!",
        "start=$SECONDS",
        "if wait_for_qemu_exit 1s; then echo status=0; else echo status=$?; fi",
        `if [[ "$(cat "${child_stopped}" 2>/dev/null)" == term ]]; then echo term; else echo no-term; fi`,
        "if ((SECONDS - start < 5)); then echo fast; else echo slow; fi",
        "",
      ].join("\n"),
    );
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    // The child ends on its own after thirty seconds, so a test that waits
    // for it reports "slow". A wait that did not stop the child reports
    // "no-term" and "slow".
    assert.equal(result.stdout, "status=124\nterm\nfast\n");
    assert.deepEqual(logsOf(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The case checks the ready flag, the SSH request, and the log file. It does
// not check the progress text, so a change of that wording keeps this case.
test("the SSH wait sets the ready flag when the client connects", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(dir, "wait_for_ssh\necho ready=$ssh_ready");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "ready=1\n");
    assert.deepEqual(callsOf(dir), ["true"]);
    assert.deepEqual(logsOf(dir), ["ssh-wait-last.log"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the SSH wait stops the script when the VM has ended", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(
      dir,
      'sleep 0.01 &\nqemu_pid=$!\nwait "$qemu_pid" || true\nwait_for_ssh',
    );
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.match(
      result.stderr,
      /ERROR: QEMU validation VM exited before SSH became reachable/,
    );
    assert.deepEqual(callsOf(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the SSH wait stops the script at the deadline", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(dir, "wait_for_ssh", {
      E2E_BOOT_TIMEOUT: "10s",
      FAKE_SSH_TRUE_STATUS: "255",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.match(
      result.stderr,
      /ERROR: SSH did not become reachable before 10s/,
    );
    assert.ok(callsOf(dir).length >= 2, "the SSH wait must try again");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The reboot wait reads the first boot id, reboots the guest, and then waits
// for a different id. The fake reports the new id only after the reboot.
test("the reboot wait sets the ready flag when the boot id changes", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(dir, "reboot_and_wait_for_ssh\necho ready=$ssh_ready");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "ready=1\n");
    assert.deepEqual(callsOf(dir), [
      "cat /proc/sys/kernel/random/boot_id",
      "sudo -n systemctl reboot",
      "test \"$(cat /proc/sys/kernel/random/boot_id)\" != 'boot-1'",
    ]);
    assert.deepEqual(logsOf(dir), ["ssh-reboot-wait-last.log"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the reboot wait stops the script when the VM has ended", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(
      dir,
      'sleep 0.01 &\nqemu_pid=$!\nwait "$qemu_pid" || true\nreboot_and_wait_for_ssh',
    );
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.match(
      result.stderr,
      /ERROR: QEMU validation VM exited while rebooting/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// An SSH client that cannot connect after the reboot must loop again. A
// helper that returns after one attempt without a connection fails here.
test("the reboot wait stops the script at the deadline", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(dir, "reboot_and_wait_for_ssh", {
      E2E_BOOT_TIMEOUT: "10s",
      FAKE_SSH_REBOOT_TEST_STATUS: "255",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.match(
      result.stderr,
      /ERROR: SSH did not become reachable after reboot before 10s/,
    );
    assert.doesNotMatch(result.stderr, /==> Waiting for SSH/);
    assert.ok(
      callsOf(dir).filter((command) => command.startsWith("test ")).length >= 2,
      "the reboot wait must try the SSH connection again",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the hostname wait returns for the expected hostname", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(dir, "wait_for_hostname\necho done");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "done\n");
    assert.deepEqual(callsOf(dir), ["hostname"]);
    assert.deepEqual(logsOf(dir), ["ssh-hostname-wait-last.log"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A wait that ignores the hostname must loop until the deadline. At the ten
// second deadline with five second steps, the wait makes two requests. The last
// result names the guest and not the start value, so an ignored hostname fails
// here.
test("the hostname wait stops the script with the last result", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(dir, "wait_for_hostname", {
      E2E_BOOT_TIMEOUT: "10s",
      FAKE_SSH_HOSTNAME: "other",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.match(
      result.stderr,
      /ERROR: Expected hostname 'kairos-fedora-e2e' within 10s\. Last result: 'other'/,
    );
    assert.ok(
      callsOf(dir).length >= 2,
      "the hostname wait must request the hostname again",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A hostname request that prints no text, with a success status, returns an
// empty name. The wait must read that as a wrong name, keep the wait, and try
// again. A wait that accepts an empty result ends at once here.
test("the hostname wait keeps the wait after a failed request", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(dir, "wait_for_hostname", {
      E2E_BOOT_TIMEOUT: "10s",
      FAKE_SSH_HOSTNAME_EMPTY: "1",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.match(
      result.stderr,
      /ERROR: Expected hostname 'kairos-fedora-e2e' within 10s\. Last result: '<empty>'/,
    );
    assert.ok(
      callsOf(dir).length >= 2,
      "the hostname wait must request the hostname again",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the hostname wait stops the script when the VM has ended", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(
      dir,
      'sleep 0.01 &\nqemu_pid=$!\nwait "$qemu_pid" || true\nwait_for_hostname',
    );
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.match(
      result.stderr,
      /ERROR: QEMU validation VM exited while waiting for the hostname/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The checks run in the order of run_guest_checks. Each row is a required
// operation of a check and a short match for it. A helper that skips an
// operation fails here. A helper that swaps two operations fails here only when
// the earlier operation is a condition of the later one, as the Fedora check is
// for every later check and the enabled sshd service is for its active check.
// An operation that has no relation to the one before it may change position.
// The patterns do not copy the text of e2e.sh, so a change of whitespace or of
// a polling interval keeps this case. The case checks the operations that must
// run and their dependency order. The VM workflow checks the meaning of each
// command. The socket row does not match the `!` of its command, so removing
// that `!` reverses the check and this case still passes; the VM workflow fails
// on a reversal.
test("the guest checks run each guest command in order", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(dir, "run_guest_checks\necho done");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "done\n");
    const calls = callsOf(dir);
    const checks = [
      ["the Fedora release check", /os-release.*fedora/],
      ["the sshd enable check", /systemctl is-enabled --quiet sshd\.service/],
      ["the sshd active check", /systemctl is-active --quiet sshd\.service/],
      ["the sshd socket check", /systemctl is-enabled sshd\.socket/],
      ["the sshd socket active check", /is-active --quiet sshd\.socket/],
      ["the Kairos boot state check", /kairos-agent state get boot/],
      ["the k3s ready poll", /systemctl is-active --quiet k3s/],
      ["the node ready wait", /kubectl wait --for=condition=Ready nodes/],
      ["the pod list", /kubectl get pods -A -o wide/],
      ["the failed unit check", /systemctl --failed --no-legend/],
    ];
    // A later check that depends on an earlier one must run after it. The
    // Fedora check is a condition of every later check, and the enabled sshd
    // service is a condition of its active check. Other checks are independent.
    const after = [
      ["the Fedora release check", "the sshd enable check"],
      ["the Fedora release check", "the sshd active check"],
      ["the Fedora release check", "the sshd socket check"],
      ["the Fedora release check", "the sshd socket active check"],
      ["the Fedora release check", "the Kairos boot state check"],
      ["the Fedora release check", "the k3s ready poll"],
      ["the Fedora release check", "the node ready wait"],
      ["the Fedora release check", "the pod list"],
      ["the Fedora release check", "the failed unit check"],
      ["the sshd enable check", "the sshd active check"],
    ];
    const positionOf = (name) => {
      const row = checks.find(([check_name]) => check_name === name);
      assert.ok(row, `${name} is not in the list of checks`);
      const found = calls.findIndex((call) => row[1].test(call));
      assert.notEqual(found, -1, `${name} must run`);
      return found;
    };
    for (const [name, pattern] of checks) {
      assert.ok(
        calls.some((call) => pattern.test(call)),
        `${name} must run`,
      );
    }
    for (const [earlier, later] of after) {
      assert.ok(
        positionOf(earlier) < positionOf(later),
        `${later} must run after ${earlier}`,
      );
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The case fails the Fedora request by a match of the operation, not by the
// text of the command. A failed guest command must stop the script before a
// later call. The test does not copy the full Fedora grep command.
test("a failed guest check stops the script", () => {
  const dir = prepare();
  try {
    fakeSsh(dir);
    const result = run(dir, "run_guest_checks\necho done", {
      FAKE_SSH_FAIL_MATCH: "os-release",
    });
    // The guest command fails under `set -e`, so the shell ends with the status
    // of that command. The helper has no `die` arm on this path.
    assert.ifError(result.error);
    assert.equal(result.status, 255, result.stderr);
    assert.equal(result.stdout, "");
    const calls = callsOf(dir);
    assert.equal(calls.length, 1, "no later call may run after a failed check");
    assert.match(calls[0], /os-release/);
    assert.doesNotMatch(calls[0], /sshd|kairos-agent|kubectl|systemctl/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the command check returns for a command in PATH", () => {
  const dir = prepare();
  try {
    const result = run(dir, "require_cmd bash\necho done");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "done\n");
    assert.equal(result.stderr, "");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the command check stops the script for a missing command", () => {
  const dir = prepare();
  try {
    const result = run(dir, "require_cmd no-such-command-here");
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(
      result.stderr,
      "ERROR: missing required command: no-such-command-here\n",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
