import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The e2e test reads its timeouts from environment variables. A value uses the
// suffix `s`, `m`, or `h`, or no suffix for seconds. The QEMU watchdog passes
// the seconds to `sleep`. The boot, SSH, and hostname waits add the seconds to
// `SECONDS`. The workflow sets no timeout variable, so the run uses the
// defaults `25m` and `15m`. The run thus uses the minute branch in CI. A manual
// run with a matching variable uses the other suffix branches.
//
// The script ends with a `main "$@"` line. The tests source a copy that drops
// that line, so they call the helper without a run of the script.

const here = dirname(fileURLToPath(import.meta.url));
const entry = 'main "$@"';

function prepare() {
  const source = readFileSync(join(here, "e2e.sh"), "utf8");
  if (!source.trimEnd().endsWith(entry)) {
    throw new Error('e2e.sh does not end with a main "$@" line.');
  }
  return mkdtempSync(join(tmpdir(), "e2e-unit-"));
}

function run(dir, body) {
  const copy = join(dir, "e2e.sh");
  const source = readFileSync(join(here, "e2e.sh"), "utf8").trimEnd();
  writeFileSync(copy, source.slice(0, -entry.length));
  return spawnSync("bash", ["-c", `source "${copy}"\n${body}`], {
    cwd: join(here, "../.."),
    encoding: "utf8",
  });
}

function seconds(value) {
  const dir = prepare();
  try {
    const result = run(dir, `duration_to_seconds '${value}'`);
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function failure(value) {
  const dir = prepare();
  try {
    return run(dir, `duration_to_seconds '${value}'`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a plain number is a count of seconds", () => {
  assert.equal(seconds("30"), "30\n");
});

test("the s suffix is a count of seconds", () => {
  assert.equal(seconds("30s"), "30\n");
});

test("the m suffix multiplies by 60", () => {
  assert.equal(seconds("30m"), "1800\n");
});

test("the h suffix multiplies by 3600", () => {
  assert.equal(seconds("30h"), "108000\n");
});

test("zero is zero in each form", () => {
  assert.equal(seconds("0"), "0\n");
  assert.equal(seconds("0s"), "0\n");
  assert.equal(seconds("0m"), "0\n");
  assert.equal(seconds("0h"), "0\n");
});

test("a value that the helper cannot read stops the script", () => {
  const result = failure("30 m");
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "ERROR: unsupported duration '30 m', use Ns, Nm, Nh, or plain seconds\n",
  );
});

test("a unit other than seconds, minutes, or hours stops the script", () => {
  for (const value of ["30ms", "30d", "30S", "30 sec", "30minutes"]) {
    const result = failure(value);
    assert.equal(result.status, 1, `the value "${value}" did not stop`);
    assert.equal(result.stdout, "");
    assert.equal(
      result.stderr,
      `ERROR: unsupported duration '${value}', use Ns, Nm, Nh, or plain seconds\n`,
    );
  }
});

// Each value here is not a duration. The helper must stop, not return a number.
test("a broken value stops the script", () => {
  for (const value of ["", "m", "30x", "-5", "1.5h"]) {
    const result = failure(value);
    assert.equal(result.status, 1, `the value "${value}" did not stop`);
    assert.equal(result.stdout, "");
  }
});
