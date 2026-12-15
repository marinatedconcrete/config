import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Two helpers in e2e.sh read input that the workflow or a manual run gives.
//
// normalize_image_ref removes the `oci:` prefix that AuroraBoot takes and the
// `docker://` prefix that a container tool prints. The validation step of the
// kairos-fedora workflow prints the image with a prefix, and a manual run can
// copy that line. A value with a prefix keeps it only when the helper is
// changed, and AuroraBoot then cannot find the image.
//
// find_latest_iso picks the installer ISO from the work directory. The helper
// sorts the names and takes the last one, so the newest ISO is the one whose
// name sorts last. A name sort alone would pick kairos-fedora-9 over
// kairos-fedora-10. The helper also filters the file type and the top level.

const here = dirname(fileURLToPath(import.meta.url));
const entry = 'main "$@"';

function prepare() {
  const source = readFileSync(join(here, "e2e.sh"), "utf8");
  if (!source.trimEnd().endsWith(entry)) {
    throw new Error('e2e.sh does not end with a main "$@" line.');
  }
  return mkdtempSync(join(tmpdir(), "e2e-ref-unit-"));
}

function run(dir, body, extra = {}) {
  const copy = join(dir, "e2e.sh");
  const source = readFileSync(join(here, "e2e.sh"), "utf8").trimEnd();
  writeFileSync(copy, source.slice(0, -entry.length));
  return spawnSync("bash", ["-c", `source "${copy}"\n${body}`], {
    cwd: join(here, "../.."),
    encoding: "utf8",
    env: { ...process.env, ...extra },
  });
}

function value(body, extra) {
  const dir = prepare();
  try {
    const result = run(dir, body, extra);
    assert.ifError(result.error);
    return result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// A value with no prefix is the common case. It must not lose a character of
// the reference, and the reference can hold a registry port and a digest.
test("an image with no prefix is unchanged", () => {
  for (const image of [
    "ghcr.io/a/b:1",
    "registry.example:5000/a/b@sha256:abc",
  ]) {
    const result = value(`normalize_image_ref ${image}`);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, `${image}\n`);
  }
});

test("an oci prefix is removed", () => {
  const result = value("normalize_image_ref oci:ghcr.io/a/b@sha256:abc");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "ghcr.io/a/b@sha256:abc\n");
});

test("a docker prefix is removed", () => {
  const result = value("normalize_image_ref docker://ghcr.io/a/b:1");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "ghcr.io/a/b:1\n");
});

test("the prefixes are removed in order", () => {
  const result = value("normalize_image_ref oci:docker://ghcr.io/a/b:1");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "ghcr.io/a/b:1\n");
});

// AuroraBoot writes one ISO for each run. The helper sorts by name, so the ISO
// whose name sorts last wins. The test writes the ISO with the higher name
// number first, one second earlier. A modification time sort would pick
// kairos-fedora-10, the later file. The helper returns kairos-fedora-9, so the
// test shows the name order that this helper uses.
test("the name order picks the last name, not the later file", () => {
  const dir = prepare();
  try {
    const work = join(dir, "work");
    spawnSync("bash", [
      "-c",
      `mkdir -p "${work}" && touch "${work}/kairos-fedora-9.iso"`,
    ]);
    spawnSync("bash", ["-c", `sleep 1; touch "${work}/kairos-fedora-10.iso"`]);
    const result = run(dir, "find_latest_iso", { E2E_WORKDIR: work });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      result.stdout,
      `${work}/kairos-fedora-9.iso\n`,
      "the helper sorts by name and takes the last name",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The work directory can hold the extracted disk, the logs, and an ISO from an
// older run. Only the top level of the directory holds the installer ISO. An
// ISO in a subdirectory must not be found, and a file of another type must not
// be found either. The disk names cover both sort orders: `disk` sorts before
// `image.iso`, and `zzz` sorts after it. A helper with no file type filter
// prints `zzz.qcow2` last, so this test fails without the filter.
test("only a top-level ISO counts", () => {
  const dir = prepare();
  try {
    const work = join(dir, "work");
    spawnSync("bash", [
      "-c",
      [
        `mkdir -p "${work}/old"`,
        `touch "${work}/image.iso"`,
        `touch "${work}/old/nested.iso"`,
        `touch "${work}/disk.qcow2"`,
        `touch "${work}/zzz.qcow2"`,
      ].join(" && "),
    ]);
    const result = run(dir, "find_latest_iso", { E2E_WORKDIR: work });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, `${work}/image.iso\n`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
