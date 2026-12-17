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

// start_qemu starts one QEMU boot and records the boot settings. The install
// boot attaches the installer ISO and forwards the web UI port. The validate
// boot attaches the installed disk and forwards the SSH port. A wrong argument
// stops the boot, and the run then fails far from the cause. The helper also
// copies the firmware variable file, writes the argument list to the logs, and
// records the process id.
//
// The test puts a fake qemu-system-x86_64 first in PATH. The fake writes its
// pid and its arguments to a file, so the test reads the call without a VM.
// The script ends with a `main "$@"` line. The test sources a copy that drops
// that line, so it calls the helper without a run of the script.

const here = dirname(fileURLToPath(import.meta.url));
const entry = 'main "$@"';

function prepare() {
  const source = readFileSync(join(here, "e2e.sh"), "utf8");
  if (!source.trimEnd().endsWith(entry)) {
    throw new Error('e2e.sh does not end with a main "$@" line.');
  }
  return mkdtempSync(join(tmpdir(), "e2e-qemu-unit-"));
}

// The fake writes its own pid first and then one argument per line. The helper
// starts it in the background, so a test waits for the pid before it reads the
// records.
function fakeQemu(dir) {
  const bin = join(dir, "bin");
  const log = join(dir, "qemu.log");
  mkdirSync(bin);
  writeFileSync(
    join(bin, "qemu-system-x86_64"),
    [
      "#!/usr/bin/env bash",
      'printf "pid=%s\\n" "$$" >> "${QEMU_CALL_LOG}"',
      'printf "%s\\n" "$@" >> "${QEMU_CALL_LOG}"',
      "printf 'fake stdout\\n'",
      "printf 'fake stderr\\n' >&2",
      "",
    ].join("\n"),
  );
  chmodSync(join(bin, "qemu-system-x86_64"), 0o755);
  return { bin, log };
}

// The run gets a work directory and two port values that are not the defaults.
// A hardcoded value then fails the test.
function run(dir, body, env) {
  const copy = join(dir, "e2e.sh");
  const source = readFileSync(join(here, "e2e.sh"), "utf8").trimEnd();
  writeFileSync(copy, source.slice(0, -entry.length));
  return spawnSync("bash", ["-c", `source "${copy}"\n${body}`], {
    cwd: join(here, "../.."),
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

// Each boot gets its own work directory and its own fake. The helper reads the
// work directory at load time, so one run must not write to the files of
// another run.
function boot(dir, mode) {
  const bin = fakeQemu(dir);
  const work = join(dir, "work");
  mkdirSync(join(work, "logs"), { recursive: true });
  const files = {
    code: join(dir, "OVMF_CODE.fd"),
    template: join(dir, "OVMF_VARS.template.fd"),
    iso: join(dir, "installer image.iso"),
    disk: join(work, "kairos-fedora.qcow2"),
    vars: join(work, `OVMF_VARS-${mode}.fd`),
    serial: join(work, "logs", `qemu-${mode}.serial.log`),
    stdout: join(work, "logs", `qemu-${mode}.stdout.log`),
    stderr: join(work, "logs", `qemu-${mode}.stderr.log`),
    cmd: join(work, "logs", `qemu-${mode}.cmd`),
    call: bin.log,
  };
  for (const name of ["code", "template", "iso"]) {
    writeFileSync(files[name], `${name} content\n`);
  }
  const result = run(
    dir,
    [
      `start_qemu ${mode} "${files.iso}" "${files.code}" "${files.template}"`,
      `line="$(<"${files.cmd}")"`,
      'case "$line" in qemu-system-x86_64\\ *) printf "cmd_ok=1\\n" ;; *) printf "cmd_ok=0\\n" ;; esac',
      // Read the line back the way a reader of the log would, so a wrong quote
      // in the %q format shows up as a wrong argument list.
      'eval "set -- ${line#qemu-system-x86_64}"',
      'printf "cmd=%s\\n" "$@"',
      'printf "qemu_pid=%s\\n" "$qemu_pid"',
      'wait "$qemu_pid" || true',
      "",
    ].join("\n"),
    {
      PATH: `${bin.bin}:${process.env.PATH}`,
      QEMU_CALL_LOG: files.call,
      E2E_WORKDIR: work,
      E2E_MEMORY: "4096",
      E2E_CPUS: "3",
      E2E_WEBUI_PORT: "28080",
      E2E_SSH_PORT: "20022",
    },
  );
  return { result, files };
}

// The fake writes its pid first and then its arguments. The record gives the
// real call, so a wrong argument list fails here and not in the VM.
function callRecord(files) {
  const lines = readFileSync(files.call, "utf8").trimEnd().split("\n");
  assert.match(lines[0], /^pid=[0-9]+$/, `the first line is "${lines[0]}"`);
  return { pid: lines[0].slice(4), args: lines.slice(1) };
}

// The arguments of the .cmd file must be the arguments of the call. The helper
// writes the file for a reader, so a wrong quote or a missing argument hides
// the real call.
function cmdRecord(result) {
  const output = result.stdout.trimEnd().split("\n");
  assert.equal(
    output.shift(),
    "cmd_ok=1",
    "the .cmd file does not start with qemu-system-x86_64",
  );
  assert.match(output.pop(), /^qemu_pid=[0-9]+$/);
  return output.map((line) => line.replace(/^cmd=/, ""));
}

// The pid line of the run gives the value of qemu_pid.
function pidOf(result) {
  return result.stdout
    .trimEnd()
    .split("\n")
    .at(-1)
    .replace(/^qemu_pid=/, "");
}

// The base arguments boot the disk with the firmware pair. Every mode starts
// with them, so a missing one fails both modes.
const base = ["-machine", "q35,accel=kvm", "-cpu", "host"];

// The install arguments attach the ISO, set the boot order to the CD-ROM,
// stop after the install, and forward the web UI port.
function installArgs(files) {
  return [
    ...base,
    "-m",
    "4096",
    "-smp",
    "3",
    "-display",
    "none",
    "-monitor",
    "none",
    "-serial",
    `file:${files.serial}`,
    "-device",
    "virtio-rng-pci",
    "-drive",
    `if=pflash,format=raw,readonly=on,file=${files.code}`,
    "-drive",
    `if=pflash,format=raw,file=${files.vars}`,
    "-drive",
    `if=virtio,format=qcow2,file=${files.disk}`,
    "-drive",
    `file=${files.iso},media=cdrom,readonly=on,if=ide`,
    "-boot",
    "order=d,menu=off",
    "-no-reboot",
    "-netdev",
    "user,id=net0,hostfwd=tcp:127.0.0.1:28080-:8080",
    "-device",
    "virtio-net-pci,netdev=net0",
  ];
}

// The validate arguments attach the disk and forward the SSH port. They must
// not attach the ISO or the install boot order.
function validateArgs(files) {
  return [
    ...base,
    "-m",
    "4096",
    "-smp",
    "3",
    "-display",
    "none",
    "-monitor",
    "none",
    "-serial",
    `file:${files.serial}`,
    "-device",
    "virtio-rng-pci",
    "-drive",
    `if=pflash,format=raw,readonly=on,file=${files.code}`,
    "-drive",
    `if=pflash,format=raw,file=${files.vars}`,
    "-drive",
    `if=virtio,format=qcow2,file=${files.disk}`,
    "-boot",
    "order=c,menu=off",
    "-netdev",
    "user,id=net0,hostfwd=tcp:127.0.0.1:20022-:22",
    "-device",
    "virtio-net-pci,netdev=net0",
  ];
}

test("the install boot attaches the ISO and forwards the web UI port", () => {
  const dir = prepare();
  try {
    const { result, files } = boot(dir, "install");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(callRecord(files).args, installArgs(files));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the validate boot attaches the disk and forwards the SSH port", () => {
  const dir = prepare();
  try {
    const { result, files } = boot(dir, "validate");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(callRecord(files).args, validateArgs(files));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The .cmd file is the record that a reader of the logs opens. It must hold
// the real call, so the test compares it with the argument list of the fake.
for (const [mode, expected] of [
  ["install", installArgs],
  ["validate", validateArgs],
]) {
  test(`the .cmd file records the arguments of the ${mode} call`, () => {
    const dir = prepare();
    try {
      const { result, files } = boot(dir, mode);
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(cmdRecord(result), expected(files));
      assert.deepEqual(cmdRecord(result), callRecord(files).args);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

// The helper copies the firmware variable template to a file for the mode.
// QEMU writes the variable store, so the template must stay unchanged for the
// next boot. A missing copy gives QEMU the template, and the next run then
// reads a written store. A file for the wrong mode leaves one boot with no
// store of its own.
for (const mode of ["install", "validate"]) {
  test(`the ${mode} boot copies the firmware variable template`, () => {
    const dir = prepare();
    try {
      const { result, files } = boot(dir, mode);
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(readFileSync(files.vars, "utf8"), "template content\n");
      assert.equal(readFileSync(files.template, "utf8"), "template content\n");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

// The helper records the pid of the QEMU process, because cleanup_qemu and the
// waits kill that pid. A wrong value kills another process or none, and the VM
// stays alive after the test.
test("the pid is the pid of the QEMU process", () => {
  const dir = prepare();
  try {
    const { result, files } = boot(dir, "install");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(pidOf(result), callRecord(files).pid);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The QEMU output goes to one file for the mode. A run that loses the output
// has no record of the boot, and the logs artifact then holds nothing. A file
// for the wrong mode hides the error of one boot in the log of the other.
for (const mode of ["install", "validate"]) {
  test(`the ${mode} boot sends the QEMU output to the mode logs`, () => {
    const dir = prepare();
    try {
      const { result, files } = boot(dir, mode);
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(readFileSync(files.stdout, "utf8"), "fake stdout\n");
      assert.equal(readFileSync(files.stderr, "utf8"), "fake stderr\n");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

// The log line names the mode, because the install and the validate boot write
// the same message with no other difference. A fixed name in the message makes
// the log of one boot name the other boot.
for (const mode of ["install", "validate"]) {
  test(`the log line names the ${mode} mode`, () => {
    const dir = prepare();
    try {
      const { result } = boot(dir, mode);
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stderr);
      assert.match(
        result.stderr,
        new RegExp(`^==> Starting QEMU ${mode} VM\\n`, "m"),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
