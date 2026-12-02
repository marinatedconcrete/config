import test from "node:test";
import assert from "node:assert/strict";
import { promoteImage, verifyPublishedImage } from "./image.mjs";

const digest = `sha256:${"a".repeat(64)}`;
const other = `sha256:${"b".repeat(64)}`;
function registry(existing, denied = false) {
  const calls = [];
  const run = (_, args) => {
    calls.push(args);
    if (args[2] === "create") {
      existing = digest;
      return "";
    }
    if (args[3].includes("@")) return `Digest: ${digest}\n`;
    if (denied)
      throw Object.assign(new Error("Denied"), {
        stderr: Buffer.from("unauthorized"),
      });
    if (!existing)
      throw Object.assign(new Error("Missing"), {
        stderr: Buffer.from("manifest unknown"),
      });
    return `Digest: ${existing}\n`;
  };
  return { calls, run };
}

test("image promotion copies the digest without a rebuild or a new index", () => {
  const { calls, run } = registry();
  promoteImage("registry/example", "1.0.0", digest, run);
  assert.deepEqual(
    calls.find((args) => args[2] === "create"),
    [
      "buildx",
      "imagetools",
      "create",
      "--prefer-index=false",
      "--tag",
      "registry/example:1.0.0",
      `registry/example@${digest}`,
    ],
  );
});

test("identical image publication does not write the version tag", () => {
  const { calls, run } = registry(digest);
  promoteImage("registry/example", "1.0.0", digest, run);
  assert(calls.every((args) => args[2] === "inspect"));
});

test("conflicting image publication preserves the existing version tag", () => {
  const { calls, run } = registry(other);
  assert.throws(
    () => promoteImage("registry/example", "1.0.0", digest, run),
    /different digest/,
  );
  assert(calls.every((args) => args[2] === "inspect"));
});

test("registry authentication failure is not treated as a missing image", () => {
  const { calls, run } = registry(null, true);
  assert.throws(
    () => promoteImage("registry/example", "1.0.0", digest, run),
    /Denied/,
  );
  assert(calls.every((args) => args[2] === "inspect"));
});

test("a promotion stops when the registry returns no digest", () => {
  const calls = [];
  const run = (_, args) => {
    calls.push(args);
    return "Digest: not-a-digest\n";
  };
  assert.throws(
    () => promoteImage("registry/example", "1.0.0", digest, run),
    /Registry response has no digest/,
  );
  assert.deepEqual(calls, [
    ["buildx", "imagetools", "inspect", `registry/example@${digest}`],
  ]);
});

test("a promotion stops when the tested digest is not in the registry", () => {
  const calls = [];
  const run = (_, args) => {
    calls.push(args);
    if (args[3].includes("@")) return `Digest: ${other}\n`;
    return `Digest: ${digest}\n`;
  };
  assert.throws(
    () => promoteImage("registry/example", "1.0.0", digest, run),
    /Validated image is unavailable/,
  );
  // The version tag is never read, so the promotion writes nothing else.
  assert.deepEqual(calls, [
    ["buildx", "imagetools", "inspect", `registry/example@${digest}`],
  ]);
});

test("a promotion stops when the new tag has another digest after the create", () => {
  const calls = [];
  let targetReads = 0;
  const run = (_, args) => {
    calls.push(args);
    if (args[3].includes("@")) return `Digest: ${digest}\n`;
    if (args[2] === "create") return "";
    targetReads += 1;
    // The version tag is missing before the create, so the optional read
    // returns null and the create runs. The next read reports another digest.
    if (targetReads === 1) {
      throw Object.assign(new Error("Missing"), {
        stderr: Buffer.from("manifest unknown"),
      });
    }
    return `Digest: ${other}\n`;
  };
  assert.throws(
    () => promoteImage("registry/example", "1.0.0", digest, run),
    /Published image digest differs/,
  );
  assert.equal(
    calls.filter((args) => args[2] === "create").length,
    1,
    "the promotion writes the tag once",
  );
});

test("a promotion rethrows a registry error that has no stderr", () => {
  const calls = [];
  const run = (_, args) => {
    calls.push(args);
    if (args[3].includes("@")) return `Digest: ${digest}\n`;
    // The optional read fails without stderr, so it is not a missing image.
    throw new Error("connect timeout");
  };
  assert.throws(
    () => promoteImage("registry/example", "1.0.0", digest, run),
    /connect timeout/,
  );
  // The promotion reads the tested digest once and never writes the tag.
  assert.deepEqual(calls, [
    ["buildx", "imagetools", "inspect", `registry/example@${digest}`],
    ["buildx", "imagetools", "inspect", "registry/example:1.0.0"],
  ]);
  assert(calls.every((args) => args[2] === "inspect"));
});

for (const existing of [digest, other, null]) {
  test(`published image verification never writes: ${existing}`, () => {
    const { calls, run } = registry(existing);
    if (existing === digest)
      verifyPublishedImage("registry/example", "1.0.0", digest, run);
    else
      assert.throws(() =>
        verifyPublishedImage("registry/example", "1.0.0", digest, run),
      );
    assert(calls.every((args) => args[2] === "inspect"));
  });
}
