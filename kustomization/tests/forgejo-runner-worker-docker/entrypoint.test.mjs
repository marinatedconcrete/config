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

// The Worker mounts this script from the docker-entrypoint-configmap and runs
// it as the entrypoint of the nested Docker daemon. The script names three
// absolute paths: /dev/kmsg, /var/lib/docker, and /usr/local/bin. This test
// runs the script with /bin/sh in a temporary directory. A copy replaces each
// absolute path with a path under that directory, and every other byte stays
// the same, so the test runs the real branches.
//
// The script runs in a Kata guest, so the test covers the virtiofs branch and
// the other filesystem branch with a stub `df` earlier on PATH. The mknod and
// mount calls need root, so the stubs for them only record the call.

const here = dirname(fileURLToPath(import.meta.url));
const scriptPath = join(
  here,
  "../../components/forgejo-runner/worker-docker/entrypoint.sh",
);
const source = readFileSync(scriptPath, "utf8");

// Each replacement swaps an absolute path for a path under the temporary
// directory. A test below proves that the copy changes no other byte.
const REPLACEMENTS = [
  ["/dev/kmsg", "dev-kmsg"],
  ["/var/lib/docker", "var-lib-docker"],
  ["/usr/local/bin/dockerd-entrypoint.sh", "dockerd-entrypoint.sh"],
];

function prepare(dir) {
  const copy = join(dir, "entrypoint.sh");
  let body = source;
  for (const [from, to] of REPLACEMENTS) {
    body = body.split(from).join(join(dir, to));
  }
  writeFileSync(copy, body);
  chmodSync(copy, 0o755);
}

function stub(dir, name, body) {
  const file = join(dir, "bin", name);
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, 0o755);
}

function withTree(actions) {
  const dir = mkdtempSync(join(tmpdir(), "worker-docker-entrypoint-"));
  mkdirSync(join(dir, "bin"));
  prepare(dir);
  actions(dir);
  return dir;
}

function run(dir, args) {
  return spawnSync("/bin/sh", ["./entrypoint.sh", ...(args || [])], {
    cwd: dir,
    encoding: "utf8",
    env: {
      PATH: `${join(dir, "bin")}:${process.env.PATH}`,
      CALL_LOG: join(dir, "calls"),
    },
  });
}

function dockerd(dir, text) {
  const file = join(dir, "dockerd-entrypoint.sh");
  writeFileSync(file, `#!/bin/sh\n${text || 'printf "dockerd started\\n"'}\n`);
  chmodSync(file, 0o755);
}

// A stub that appends its own name and arguments to the call log.
function recorder(dir, name) {
  stub(
    dir,
    name,
    `printf "%s\\n" "${name}-context $*" >> "${join(dir, "calls")}"`,
  );
}

function calls(dir) {
  const file = join(dir, "calls");
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

test("the copy changes the three absolute paths and no other byte", () => {
  const dir = withTree(() => {});
  const copy = readFileSync(join(dir, "entrypoint.sh"), "utf8");
  rmSync(dir, { recursive: true, force: true });
  let restored = copy;
  for (const [from, to] of REPLACEMENTS) {
    restored = restored.split(join(dir, to)).join(from);
  }
  assert.equal(restored, source);
  // The script names /dev/kmsg in the comment, the test, and the mknod
  // argument, and this copy keeps that count.
  assert.equal(
    (copy.match(/dev-kmsg/g) || []).length,
    (source.match(/\/dev\/kmsg/g) || []).length,
  );
});

test("a normal guest starts dockerd and calls no other command", () => {
  const dir = withTree((d) => {
    // The guest has /dev/kmsg and /var/lib/docker is not on virtiofs.
    writeFileSync(join(d, "dev-kmsg"), "");
    writeFileSync(join(d, "calls"), "");
    stub(d, "df", 'printf "src ext4\\n"');
    dockerd(d);
    recorder(d, "mknod");
    recorder(d, "mount");
  });
  const result = run(dir);
  const recorded = calls(dir);
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "dockerd started\n");
  assert.equal(result.stderr, "");
  assert.equal(recorded, "");
});

test("an absent /dev/kmsg gets a character device node with the kmsg numbers", () => {
  const dir = withTree((d) => {
    writeFileSync(join(d, "calls"), "");
    stub(d, "df", 'printf "src ext4\\n"');
    dockerd(d);
    recorder(d, "mknod");
    recorder(d, "mount");
  });
  const result = run(dir);
  const recorded = calls(dir);
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(recorded, `mknod-context ${join(dir, "dev-kmsg")} c 1 11\n`);
});

test("a failed mknod does not stop the start of dockerd", () => {
  const dir = withTree((d) => {
    writeFileSync(join(d, "calls"), "");
    stub(d, "df", 'printf "src ext4\\n"');
    dockerd(d);
    stub(
      d,
      "mknod",
      `printf "mknod-context $*\\n" >> "${join(d, "calls")}"; printf "mknod: not permitted\\n" >&2; exit 1`,
    );
    recorder(d, "mount");
  });
  const result = run(dir);
  const recorded = calls(dir);
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "dockerd started\n");
  assert.equal(result.stderr, "mknod: not permitted\n");
  assert.equal(recorded, `mknod-context ${join(dir, "dev-kmsg")} c 1 11\n`);
});

test("a virtiofs /var/lib/docker gets a loop mount of the scratch image", () => {
  const dir = withTree((d) => {
    writeFileSync(join(d, "dev-kmsg"), "");
    writeFileSync(join(d, "calls"), "");
    // df prints two lines. The script reads the second line only, so a first
    // line that holds other text must not change the decision.
    stub(d, "df", 'printf "src ext4\\nsrc virtiofs\\n"');
    dockerd(d);
    recorder(d, "mknod");
    recorder(d, "mount");
  });
  const result = run(dir);
  const recorded = calls(dir);
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    recorded,
    `mount-context -o loop,noatime /mnt/scratch/dind-disk.img ${join(dir, "var-lib-docker")}\n`,
  );
});

test("a host where the df call fails skips the mount", () => {
  const dir = withTree((d) => {
    writeFileSync(join(d, "dev-kmsg"), "");
    writeFileSync(join(d, "calls"), "");
    // The stub writes to stderr only, then exits 1. The script does not capture
    // stderr, so awk reads no line and prints nothing. The comparison is false,
    // so the script skips the mount and the directory is not made.
    stub(
      d,
      "df",
      'printf "df: /var/lib/docker: No such file or directory\\n" >&2; exit 1',
    );
    dockerd(d);
    recorder(d, "mknod");
    recorder(d, "mount");
  });
  const result = run(dir);
  const recorded = calls(dir);
  const created = existsSync(join(dir, "var-lib-docker"));
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  // dockerd starts on a directory that the script did not mount.
  assert.equal(result.stdout, "dockerd started\n");
  assert.equal(recorded, "");
  assert.equal(created, false);
  // The script does not capture the stderr of df, so the error text of a
  // host passes through unchanged.
  assert.equal(
    result.stderr,
    "df: /var/lib/docker: No such file or directory\n",
  );
});

test("the script makes the /var/lib/docker directory before the mount", () => {
  const dir = withTree((d) => {
    writeFileSync(join(d, "dev-kmsg"), "");
    writeFileSync(join(d, "calls"), "");
    stub(d, "df", 'printf "src ext4\\nsrc virtiofs\\n"');
    dockerd(d);
    recorder(d, "mknod");
    // The mount stub fails when its target directory does not exist yet, so a
    // mount moved before the mkdir ends the script with a nonzero status.
    stub(
      d,
      "mount",
      `printf "mount-context $*\\n" >> "${join(d, "calls")}"; [ -d "${join(d, "var-lib-docker")}" ] || exit 33`,
    );
  });
  assert.equal(existsSync(join(dir, "var-lib-docker")), false);
  const result = run(dir);
  const recorded = calls(dir);
  rmSync(dir, { recursive: true, force: true });
  // The mount stub ran, so its target directory existed when the stub ran.
  assert.equal(
    recorded,
    `mount-context -o loop,noatime /mnt/scratch/dind-disk.img ${join(dir, "var-lib-docker")}\n`,
  );
  assert.equal(result.status, 0, result.stderr);
});

test("a failed mount stops the script before dockerd starts", () => {
  const dir = withTree((d) => {
    writeFileSync(join(d, "dev-kmsg"), "");
    writeFileSync(join(d, "calls"), "");
    stub(d, "df", 'printf "src ext4\\nsrc virtiofs\\n"');
    dockerd(d);
    recorder(d, "mknod");
    stub(
      d,
      "mount",
      `printf "mount-context $*\\n" >> "${join(d, "calls")}"; printf "mount: permission denied\\n" >&2; exit 32`,
    );
  });
  const result = run(dir);
  const recorded = calls(dir);
  rmSync(dir, { recursive: true, force: true });
  // set -e ends the script, so dockerd does not start on an unmounted
  // directory.
  assert.equal(result.status, 32);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "mount: permission denied\n");
  assert.equal(
    recorded,
    `mount-context -o loop,noatime /mnt/scratch/dind-disk.img ${join(dir, "var-lib-docker")}\n`,
  );
});

test("a non-virtiofs second line does not mount the loop file", () => {
  const dir = withTree((d) => {
    writeFileSync(join(d, "dev-kmsg"), "");
    writeFileSync(join(d, "calls"), "");
    stub(d, "df", 'printf "src nfs\\nsrc ext4\\n"');
    dockerd(d);
    recorder(d, "mknod");
    recorder(d, "mount");
  });
  const result = run(dir);
  const recorded = calls(dir);
  const created = existsSync(join(dir, "var-lib-docker"));
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(recorded, "");
  assert.equal(created, false);
});

test("the dockerd entrypoint discards the arguments of the script", () => {
  const dir = withTree((d) => {
    writeFileSync(join(d, "dev-kmsg"), "");
    writeFileSync(join(d, "calls"), "");
    stub(d, "df", 'printf "src ext4\\n"');
    // The exec line names no argument, so dockerd must get none even when the
    // script gets one.
    dockerd(d, 'printf "dockerd %s\\n" "$#"');
    recorder(d, "mknod");
    recorder(d, "mount");
  });
  const result = run(dir, ["sentinel"]);
  const recorded = calls(dir);
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "dockerd 0\n");
  assert.equal(recorded, "");
});

test("the script makes dockerd the process that runs, not a child", () => {
  const dir = withTree((d) => {
    writeFileSync(join(d, "dev-kmsg"), "");
    writeFileSync(join(d, "calls"), "");
    stub(d, "df", 'printf "src ext4\\n"');
    // The script uses exec, so the stub replaces the shell and its parent is
    // not the entrypoint script. Without exec, the shell waits for the stub
    // and its parent command line names entrypoint.sh.
    dockerd(
      d,
      'if grep -q entrypoint.sh "/proc/$PPID/cmdline"; then printf "child\\n"; else printf "exec\\n"; fi',
    );
    recorder(d, "mknod");
    recorder(d, "mount");
  });
  const result = run(dir);
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "exec\n");
});
