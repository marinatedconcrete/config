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

// The kairos-fedora Containerfile runs configure.sh after the Kairos
// initialization and customization.sh before it. The image build needs the
// base image, so no unit test ran the two scripts before this file. The e2e
// guest checks read sshd.service and sshd.socket only, so a dropped unit, a
// dropped firewall port, or a dropped GRUB line reached a booted guest and no
// test.
//
// The tests put fake systemctl, firewall-offline-cmd, and dnf commands first
// on PATH. Each fake writes its name and then one line per argument, so a test
// reads each argument on its own. The scripts need no root access and no
// systemd. The configure test copies the script, because its last step appends
// to a fixed path under /etc.

const here = dirname(fileURLToPath(import.meta.url));
const configure = join(here, "build_files", "configure.sh");
const customization = join(here, "build_files", "customization.sh");

// Make a directory with a bin directory and the branding directory of the
// script. The copy of configure.sh writes to the copy, so a test reads the file
// inside the test directory. A test gives the exit status of each fake, so one
// command can fail.
function setup(t, status = {}) {
  const dir = mkdtempSync(join(tmpdir(), "kairos-build-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  const branding = join(dir, "etc", "kairos", "branding");
  mkdirSync(branding, { recursive: true });
  writeFileSync(join(branding, "grubmenu.cfg"), "existing line\n");
  for (const name of ["systemctl", "firewall-offline-cmd", "dnf"]) {
    writeFileSync(
      join(bin, name),
      [
        "#!/usr/bin/env bash",
        `printf '${name}\\n' >> "\${CALL_LOG}"`,
        'for arg in "$@"; do',
        '  printf "%s\\n" "$arg" >> "${CALL_LOG}"',
        "done",
        `exit '${status[name] ?? 0}'`,
        "",
      ].join("\n"),
    );
    chmodSync(join(bin, name), 0o755);
  }
  // The copy has the fixed path in the test directory.
  const source = readFileSync(configure, "utf8");
  const fixed = "/etc/kairos/branding/grubmenu.cfg";
  if (!source.includes(fixed)) {
    throw new Error("configure.sh does not write the branding file.");
  }
  const script = join(dir, "configure.sh");
  writeFileSync(
    script,
    source.split(fixed).join(join(branding, "grubmenu.cfg")),
  );
  return { dir, bin, script, grub: join(branding, "grubmenu.cfg") };
}

// Run a script with the fake commands. The caller gives the script path and
// the caller gives HOME, because customization.sh does not read it.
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
  const names = ["systemctl", "firewall-offline-cmd", "dnf"];
  const list = [];
  for (const line of log(files)) {
    if (line === "") continue;
    if (names.includes(line)) list.push({ name: line, args: [] });
    else list[list.length - 1].args.push(line);
  }
  return list;
}

function argsOf(files, name) {
  return parsed(files)
    .filter((call) => call.name === name)
    .map((call) => call.args);
}

test("configure masks and enables the expected units", (t) => {
  const files = setup(t);
  const result = run(files, files.script);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  // Compare the names of each operation in sorted order. The order of names
  // inside one call does not change what systemctl does, so a reorder must
  // pass. The calls must stay separate and in order, because the mask of
  // firewalld comes after the port rules.
  const calls = argsOf(files, "systemctl").map(([operation, ...units]) => [
    operation,
    ...units.toSorted(),
  ]);
  assert.deepEqual(calls, [
    ["mask", "sshd.socket"],
    ["enable", "sshd.service"],
    [
      "mask",
      "multipathd-queueing.service",
      "multipathd.service",
      "multipathd.socket",
    ],
    ["enable", "iscsi-init.service", "iscsid.service", "iscsid.socket"],
    ["mask", "NetworkManager-wait-online.service", "NetworkManager.service"],
    ["enable", "systemd-networkd.service", "systemd-resolved.service"],
    ["mask", "firewalld"],
  ]);
});

test("configure opens the Kubernetes ports and keeps the firewall off", (t) => {
  const files = setup(t);
  const result = run(files, files.script);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(argsOf(files, "firewall-offline-cmd"), [
    ["--add-port=6443/tcp"],
    ["--add-port=2379-2380/tcp"],
    ["--add-port=8472/udp"],
    ["--add-port=10250/tcp"],
  ]);
});

test("configure appends the GRUB tpm guard after the existing text", (t) => {
  const files = setup(t);
  const result = run(files, files.script);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  // Compare each appended line without leading whitespace. GRUB reads the
  // indent as a difference only for readability, so a wider indent must pass.
  const appended = readFileSync(files.grub, "utf8")
    .split("\n")
    .map((line) => line.trimStart());
  assert.deepEqual(appended.slice(0, 5), [
    "existing line",
    "",
    'if [ "${grub_platform}" = "efi" ]; then',
    "rmmod tpm",
    "fi",
  ]);
  assert.ok(appended[5] === "", "the appended text ends with a newline");
});

test("configure stops before the GRUB text when a mask fails", (t) => {
  const files = setup(t, { systemctl: "1" });
  const result = run(files, files.script);
  assert.notEqual(result.status, 0, "the script stops at the first mask");
  assert.deepEqual(argsOf(files, "systemctl"), [["mask", "sshd.socket"]]);
  assert.deepEqual(argsOf(files, "firewall-offline-cmd"), []);
  assert.equal(readFileSync(files.grub, "utf8"), "existing line\n");
});

test("customization upgrades and then installs the package list", (t) => {
  const files = setup(t);
  const result = run(files, customization);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const calls = argsOf(files, "dnf");
  assert.equal(calls.length, 2, "the script calls dnf two times");
  assert.deepEqual(calls[0], ["upgrade", "-y"]);
  assert.deepEqual(calls[1].slice(0, 3), [
    "install",
    "-y",
    "--setopt=install_weak_deps=False",
  ]);
  const packages = calls[1].slice(3);
  for (const name of [
    "amd-gpu-firmware",
    "amd-ucode-firmware",
    "intel-gpu-firmware",
    "iwlwifi-mvm-firmware",
    "microcode_ctl",
    "mt7xxx-firmware",
    "linux-firmware",
    "wireless-regdb",
    "hostname",
    "iscsi-initiator-utils",
    "openssh-server",
    "python3-pexpect",
    "rsync",
    "systemd-networkd",
    "systemd-networkd-defaults",
    "tcpdump",
    "vim",
  ]) {
    assert.ok(packages.includes(name), `the list has ${name}`);
  }
  assert.equal(packages.length, 17, "the list has each package once");
});

test("customization stops when the upgrade fails", (t) => {
  const files = setup(t, { dnf: "1" });
  const result = run(files, customization);
  assert.notEqual(result.status, 0, "the upgrade stops the script");
  assert.deepEqual(argsOf(files, "dnf"), [["upgrade", "-y"]]);
});
