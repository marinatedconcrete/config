import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

function run(t, script, status = 0) {
  const dir = mkdtempSync(join(tmpdir(), "kairos-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const result = spawnSync(
    "bash",
    ["-c", 'source ./e2e.sh\nmkdir -p "$logs_dir"\n' + script],
    {
      cwd: import.meta.dirname,
      encoding: "utf8",
      env: { HOME: dir, PATH: process.env.PATH, E2E_WORKDIR: dir },
      timeout: 5000,
    },
  );
  if (result.error) throw result.error;
  assert.equal(result.status, status, result.stderr);
  return result.stdout.trim();
}

test("the boot deadline uses seconds and rejects unknown units", (t) => {
  for (const [value, seconds] of [
    ["8", 8],
    ["8s", 8],
    ["15m", 900],
    ["2h", 7200],
  ]) {
    assert.equal(run(t, `duration_to_seconds ${value}`), String(seconds));
  }
  run(t, "duration_to_seconds 2d", 1);
  run(t, "duration_to_seconds 1m30s", 1);
});

test("a supplied ISO must exist and bypasses the image build", (t) => {
  const setup = 'docker() { exit 99; }\nKAIROS_ISO="$E2E_WORKDIR/local.iso"';
  run(t, setup + "\nbuild_installer_iso unused", 1);
  run(
    t,
    setup +
      '\ntouch "$KAIROS_ISO"\ntest "$(build_installer_iso unused)" = "$KAIROS_ISO"',
  );
});

test("the installer uses a top-level ISO and fails without one", (t) => {
  const setup = `
    docker() { :; }
    touch "$logs_dir/nested.iso"
  `;
  run(t, setup + "build_installer_iso image", 1);
  run(
    t,
    setup +
      `
    touch "$E2E_WORKDIR/installer.iso"
    test "$(build_installer_iso image)" = "$E2E_WORKDIR/installer.iso"
  `,
  );
});

test("a failed build cannot pass with a stale ISO", (t) => {
  run(
    t,
    `
    touch "$E2E_WORKDIR/old.iso"
    docker() { return 42; }
    iso_path="$(build_installer_iso image)"
  `,
    42,
  );
});

test("SSH must negotiate a supported post-quantum algorithm", (t) => {
  for (const [algorithm, status] of [
    ["mlkem768x25519-sha256", 0],
    ["sntrup761x25519-sha512", 0],
    ["sntrup761x25519-sha512@openssh.com", 0],
    ["curve25519-sha256", 1],
    ["mlkem768x25519-sha256-extra", 1],
    ["", 1],
  ]) {
    run(
      t,
      `
      ssh_cmd() { echo "debug1: kex: algorithm: ${algorithm}" >&2; }
      check_ssh_pqc first-boot
    `,
      status,
    );
  }
});

test("a failed SSH connection cannot pass even with a valid algorithm", (t) => {
  run(
    t,
    `
    ssh_cmd() { echo "debug1: kex: algorithm: mlkem768x25519-sha256" >&2; return 2; }
    check_ssh_pqc after-reboot
  `,
    1,
  );
});

test("failed diagnostics preserve the original failure and run cleanup", (t) => {
  const output = run(
    t,
    `
    collect_ssh_diagnostics() { echo diagnostics; return 1; }
    cleanup_qemu() { echo cleanup; }
    trap on_exit EXIT
    exit 42
  `,
    42,
  );
  assert.equal(output, "diagnostics\ncleanup");
});
