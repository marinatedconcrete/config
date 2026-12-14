import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// These tests read action.yml and the workflow that calls the action. They
// check the input contract, the composite steps, and the pinned image inputs.
// They do not run the action.
// VERIFY_IMAGE_ACTION and VERIFY_IMAGE_WORKFLOW let a reviewer run the tests
// on a changed copy.

const here = dirname(fileURLToPath(import.meta.url));
const repository = join(here, "..", "..");
const actionPath = process.env.VERIFY_IMAGE_ACTION ?? join(here, "action.yml");
const workflowPath =
  process.env.VERIFY_IMAGE_WORKFLOW ??
  join(repository, ".github", "workflows", "verify-image.yml");
const actionYaml = readFileSync(actionPath, "utf8");
const workflow = readFileSync(workflowPath, "utf8");

// Return one block of a YAML document. A block starts with a key at column 0,
// and it continues through the indented lines that follow it. An empty key
// gives an empty block, so a removed section fails a later check.
function block(text, key) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line === `${key}:`);
  assert.ok(start !== -1, `no top-level "${key}:" in the document`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^\S/.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n");
}

// Return the value lines of one field. A field starts at an indent, and its
// value continues on the indented lines that follow it. The value is text
// with each line trimmed. A field that is absent gives null.
function fieldValue(lines, indent, name) {
  const prefix = " ".repeat(indent) + name + ":";
  const index = lines.findIndex((line) => line.startsWith(prefix));
  if (index === -1) return null;
  const first = lines[index].slice(prefix.length).trim();
  if (first !== "") return first;
  const deeper = [];
  for (const line of lines.slice(index + 1)) {
    if (line.trim() === "") continue;
    if (!line.startsWith(" ".repeat(indent + 1))) break;
    deeper.push(line.trim());
  }
  return deeper.join("\n");
}

// Return the names of the entries at one indent in a block. An entry has the
// form `<indent><name>:`.
function entryNames(blockText, indent) {
  const prefix = " ".repeat(indent);
  return blockText
    .split("\n")
    .filter((line) => line.startsWith(prefix) && !line.startsWith(prefix + " "))
    .map((line) => /^([^:#\s][^:]*):/.exec(line.slice(prefix.length)))
    .filter(Boolean)
    .map((match) => match[1]);
}

test("the action declares exactly one input, the required image input", () => {
  const inputs = block(actionYaml, "inputs");
  assert.deepEqual(entryNames(inputs, 2), ["image"]);
  const lines = inputs.split("\n");
  const imageLines = lines.slice(lines.findIndex((l) => l === "  image:") + 1);
  assert.deepEqual(entryNames(imageLines.join("\n"), 4), [
    "description",
    "required",
  ]);
  assert.equal(fieldValue(lines, 4, "required"), "true");
});

test("the action keeps exactly one composite bash step to verify.sh", () => {
  const runs = block(actionYaml, "runs");
  const lines = runs.split("\n");
  assert.equal(fieldValue(lines, 2, "using"), "composite");
  assert.deepEqual(entryNames(runs, 2), ["using", "steps"]);
  const steps = lines.slice(lines.findIndex((l) => l === "  steps:") + 1);
  const stepLines = steps.slice(steps.findIndex((l) => l.startsWith("    - ")));
  const names = stepLines
    .filter((line) => /^      [A-Za-z-]+:/.test(line))
    .map((line) => /^      ([A-Za-z-]+):/.exec(line)[1]);
  assert.deepEqual(names, ["env", "shell", "run"]);
  const env = stepLines.slice(
    stepLines.findIndex((l) => l === "      env:") + 1,
  );
  assert.deepEqual(
    entryNames(env.join("\n"), 8).filter((name) => name !== ""),
    ["ACTION_PATH", "COSIGN_BIN", "IMAGE"],
  );
  assert.equal(fieldValue(stepLines, 6, "shell"), "bash");
  assert.equal(
    fieldValue(stepLines, 6, "run"),
    'bash "${ACTION_PATH}/verify.sh"',
  );
});

test("the action clears COSIGN_BIN so a job cannot supply its own cosign", () => {
  const runs = block(actionYaml, "runs");
  const lines = runs.split("\n");
  const env = lines.slice(lines.findIndex((l) => /^\s+env:$/.test(l)) + 1);
  assert.equal(
    fieldValue(env, 8, "COSIGN_BIN"),
    '""',
    "the step does not clear COSIGN_BIN",
  );
});

// Return the image inputs of each step that uses the local verify-image action.
// A step block runs from the `uses:` line to the next line at a lower indent.
// A use of the action by a path with a trailing slash counts as another use,
// so the test rejects an action path that no real local call can match.
const actionUse = /^actions\/verify-image$/;

function actionImages(text) {
  const lines = text.split("\n");
  const found = [];
  for (
    let index = lines.findIndex((line) => /^\s+uses:/.test(line));
    index !== -1;
    index = lines.findIndex((line, at) => at > index && /^\s+uses:/.test(line))
  ) {
    const use = /^(\s*)uses:\s*(\S+)/.exec(lines[index]);
    if (!actionUse.test(use[2].slice(2))) continue;
    const indent = use[1].length;
    const images = [];
    for (const line of lines.slice(index + 1)) {
      if (line.trim() === "") break;
      const deeper = /^(\s+)\S/.exec(line);
      const key = /^(\S)/.exec(line);
      if (key || (deeper && deeper[1].length < indent)) break;
      const image = /^\s+image:\s*(\S+)\s*$/.exec(line);
      if (image) images.push(image[1]);
    }
    found.push(images);
  }
  return found;
}

test("every verify-image step in the workflow supplies an input digest", () => {
  const uses = workflow
    .split("\n")
    .map((line) => /^\s+uses:\s*(\S+)/.exec(line))
    .filter(Boolean)
    .map((match) => match[1]);
  const wrong = uses.filter(
    (use) =>
      use.replace(/^\.\//, "").includes("verify-image") &&
      !actionUse.test(use.replace(/^\.\//, "")),
  );
  assert.deepEqual(wrong, [], "a step uses a path that is not the action");
  const steps = actionImages(workflow);
  assert.ok(steps.length >= 2, "the workflow uses the action too few times");
  for (const images of steps) {
    assert.equal(images.length, 1, `one step passes ${images.length} images`);
    assert.match(
      images[0],
      /^ghcr\.io\/marinatedconcrete\/[a-z0-9-]+(:[^@]+)?@sha256:[a-f0-9]{64}$/,
      `the workflow passes an image with no pinned digest to the action: ${images[0]}`,
    );
  }
});
