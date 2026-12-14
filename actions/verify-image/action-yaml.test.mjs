import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// These tests read action.yml. They check the input contract, the composite
// steps, and the pinned image inputs of the workflow that calls the action.
// They do not run the action.

const here = dirname(fileURLToPath(import.meta.url));
const repository = join(here, "..", "..");
const actionYaml = readFileSync(join(here, "action.yml"), "utf8");
const workflowPath = ".github/workflows/verify-image.yml";
const workflow = readFileSync(join(repository, workflowPath), "utf8");

// Return one block of a YAML document. A block starts with a key at column 0,
// and it continues through the indented lines that follow it.
function block(text, key) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line === `${key}:`);
  assert.ok(start !== -1, `no top-level "${key}:" in the document`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^\S/.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n");
}

test("the action declares one required image input and no other input", () => {
  const inputs = block(actionYaml, "inputs");
  const names = inputs
    .split("\n")
    .map((line) => /^  ([a-z][a-z0-9-]*):$/.exec(line))
    .filter(Boolean)
    .map((match) => match[1]);
  assert.deepEqual(names, ["image"]);
  assert.match(
    inputs.split("  image:")[1],
    /^\s+required: true\s*$/m,
    "the image input is not required",
  );
});

test("the action runs one composite bash step to verify.sh", () => {
  const runs = block(actionYaml, "runs");
  assert.match(runs, /^\s+using: composite\s*$/m);
  const steps = block(actionYaml, "runs").split("\n");
  const names = steps
    .map((step) => /^\s+- name: (.+)$/.exec(step))
    .filter(Boolean)
    .map((match) => match[1]);
  assert.deepEqual(names, ["Verify Image Signature"]);
  assert.match(runs, /^\s+shell: bash\s*$/m);
  assert.match(runs, /verify\.sh"\s*$/m);
});

test("the action clears COSIGN_BIN so only the tests can set it", () => {
  assert.match(
    block(actionYaml, "runs"),
    /^\s+COSIGN_BIN: ""\s*$/m,
    "the step does not clear COSIGN_BIN",
  );
});

// Return the image input of each step that uses the local verify-image action.
// A step keeps its own block, so an image input of another action is not read.
function actionImages(text) {
  return text.split(/^\s+- name: /m).flatMap((step) =>
    /uses: \.\/actions\/verify-image\s*$/m.test(step)
      ? step
          .split("\n")
          .map((line) => /^\s+image: (\S+)$/.exec(line))
          .filter(Boolean)
          .map((match) => match[1])
      : [],
  );
}

test("every verify-image step in the workflow supplies an input digest", () => {
  const images = actionImages(workflow);
  assert.ok(images.length >= 2, "the workflow uses the action too few times");
  for (const image of images) {
    assert.match(
      image,
      /^ghcr\.io\/marinatedconcrete\/[a-z0-9-]+(:[^@]+)?@sha256:[a-f0-9]{64}$/,
      `the workflow passes an image with no pinned digest to the action: ${image}`,
    );
  }
});
