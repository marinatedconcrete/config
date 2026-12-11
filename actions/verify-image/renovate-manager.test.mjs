import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// These tests apply the regex manager of renovate.json to verify.sh with the
// JavaScript regular expression engine. Renovate uses the RE2 engine. This
// test does not run Renovate or RE2.

const here = dirname(fileURLToPath(import.meta.url));
const repository = join(here, "..", "..");
const scriptRelativePath = "actions/verify-image/verify.sh";
const scriptText = readFileSync(join(repository, scriptRelativePath), "utf8");
const config = JSON.parse(
  readFileSync(join(repository, "renovate.json"), "utf8"),
);

// This test supports only the /pattern/ form of a file pattern.
function toRegExp(text) {
  const match = /^\/(.*)\/$/s.exec(text);
  assert.ok(match, `not a /regex/ string: ${text}`);
  return new RegExp(match[1]);
}

// The manager for the tool images of the other action also reads actions/*.sh.
// It finds no match in verify.sh.
const managers = config.customManagers.filter((candidate) =>
  candidate.managerFilePatterns?.some((pattern) =>
    toRegExp(pattern).test(scriptRelativePath),
  ),
);

test("the manager finds the version and the digest of each cosign binary", () => {
  const found = managers
    .flatMap((manager) => manager.matchStrings)
    .flatMap((text) =>
      [...scriptText.matchAll(new RegExp(text, "g"))].map((match) => ({
        datasource: match.groups.datasource,
        depName: match.groups.depName,
        currentValue: match.groups.currentValue,
        currentDigest: match.groups.currentDigest,
      })),
    );
  assert.equal(found.length, 2);
  for (const dependency of found) {
    assert.equal(dependency.datasource, "github-release-attachments");
    assert.equal(dependency.depName, "sigstore/cosign");
    assert.match(dependency.currentValue, /^v3\.\d+\.\d+$/);
    assert.match(dependency.currentDigest, /^[a-f0-9]{64}$/);
  }
  assert.notEqual(found[0].currentDigest, found[1].currentDigest);
});
