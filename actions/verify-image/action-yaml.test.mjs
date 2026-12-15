import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// These tests read action.yml and the workflow that calls the action. They
// check the input contract, the composite step, and the pinned image inputs.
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

// Remove a trailing comment. A comment starts at a "#" that follows a space
// or starts the line. Quoted text keeps its "#".
function stripComment(line) {
  let quote = "";
  for (let at = 0; at < line.length; at += 1) {
    const char = line[at];
    if (quote !== "") {
      if (char === quote) quote = "";
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === "#" && (at === 0 || line[at - 1] === " ")) {
      return line.slice(0, at);
    }
  }
  return line;
}

const blockMarkers = new Set(["|", "|-", "|+", ">", ">-", ">+"]);

// Turn a document into rows. A row is one mapping key or one sequence item.
// A sequence item gets a row of its own and a second row for its content, so
// the content sits at the indent that a nested key would use. A block scalar
// becomes one string and its lines never read as keys.
function rows(text) {
  const raw = text.split("\n");
  const out = [];
  for (let at = 0; at < raw.length; at += 1) {
    const line = stripComment(raw[at]).replace(/\s+$/, "");
    const trimmed = line.trim();
    const indent = line.length - line.trimStart().length;
    if (trimmed === "" || trimmed === "---" || trimmed === "...") continue;
    if (/^-(\s|$)/.test(trimmed)) {
      out.push({ indent, seq: true });
      const content = trimmed.replace(/^-\s*/, "");
      out.push({ indent: indent + 2, seq: false, text: content });
      const key = splitKey(content);
      if (key !== null && blockMarkers.has(key.value)) {
        const deeper = [];
        while (
          at + 1 < raw.length &&
          raw[at + 1].trim() !== "" &&
          raw[at + 1].length - raw[at + 1].trimStart().length > indent
        ) {
          at += 1;
          deeper.push(raw[at].trim());
        }
        out[out.length - 1].block = deeper.join("\n");
      }
      continue;
    }
    out.push({ indent, seq: false, text: trimmed });
    const key = splitKey(trimmed);
    if (key !== null && blockMarkers.has(key.value)) {
      const deeper = [];
      while (
        at + 1 < raw.length &&
        raw[at + 1].trim() !== "" &&
        raw[at + 1].length - raw[at + 1].trimStart().length > indent
      ) {
        at += 1;
        deeper.push(raw[at].trim());
      }
      out[out.length - 1].block = deeper.join("\n");
    }
  }
  return out;
}

// Split one line into a key and a value. A key has no space and takes its
// text up to the first ":", so a value can hold other ":" characters. A line
// with no key is a scalar.
function splitKey(text) {
  const match =
    /^([^:#\s][^:]*):(?:\s+(.*))?$/.exec(text) ??
    /^(["'][^"']*["']):(?:\s+(.*))?$/.exec(text);
  if (match === null) return null;
  return {
    key: match[1].replace(/^["']|["']$/g, ""),
    value: (match[2] ?? "").trim(),
  };
}

// Keys a mapping can never hold. The YAML parser treats "<<" as a merge key,
// and it ignores a repeated key in one mapping, so either one is a way to hide
// a second step, a second input, or a second value. No document in the action
// package has a use for them.
const noOpKeys = new Set(["<<"]);

// Build one node from the rows. A mapping has keys at one indent. A sequence
// takes the deeper rows of each item as that item's fields. A merge key or a
// repeated key in one mapping fails the test, because the parser drops it.
function block(list, start, indent) {
  const children = [];
  let at = start;
  const seq = at < list.length && list[at].seq && list[at].indent === indent;
  if (seq) {
    while (at < list.length && list[at].indent === indent && list[at].seq) {
      at += 1;
      const node = { key: null, value: null, children: [] };
      if (at < list.length && list[at].indent > indent) {
        const made = block(list, at, list[at].indent);
        node.children = made.children;
        at = made.at;
      }
      children.push(node);
    }
    return { children, at, seq: true };
  }
  const seen = new Set();
  while (at < list.length && list[at].indent === indent && !list[at].seq) {
    const row = list[at];
    const key = splitKey(row.text);
    if (key === null) {
      children.push({ key: null, value: row.text, children: [] });
      at += 1;
      continue;
    }
    assert.ok(
      !noOpKeys.has(key.key),
      `the document has the key "${key.key}", which a YAML parser drops`,
    );
    assert.ok(
      !seen.has(key.key),
      `the document has the key "${key.key}" twice in one mapping`,
    );
    seen.add(key.key);
    const node = { key: key.key, value: row.block ?? key.value, children: [] };
    at += 1;
    if (node.value === "" && at < list.length && list[at].indent > indent) {
      const made = block(list, at, list[at].indent);
      node.children = made.children;
      at = made.at;
    }
    children.push(node);
  }
  return { children, at, seq: false };
}

function readYaml(text) {
  const list = rows(text);
  const root = block(list, 0, list.length === 0 ? 0 : list[0].indent);
  return { key: null, value: null, children: root.children };
}

// Return the child with one key, or null.
function child(node, key) {
  return (node.children ?? []).find((item) => item.key === key) ?? null;
}

// Return the keys of one mapping, in document order.
function keys(node) {
  return node.children
    .filter((item) => item.key !== null)
    .map((item) => item.key);
}

// Return the sequence items of one node.
function items(node) {
  return node.children.filter((item) => item.key === null);
}

// Return the scalar text of one child, or null.
function valueOf(node, key) {
  const found = child(node, key);
  return found === null ? null : found.value;
}

// Visit one node and every node below it.
function walk(node, visit) {
  visit(node);
  for (const item of node.children ?? []) walk(item, visit);
}

// Return the steps of every sequence named "steps" in a document.
function stepLists(document) {
  const lists = [];
  walk(document, (node) => {
    if (node.key !== "steps") return;
    lists.push(items(node));
  });
  return lists;
}

const actionImage =
  /^ghcr\.io\/marinatedconcrete\/[a-z0-9-]+(:[^@]+)?@sha256:[a-f0-9]{64}$/;
const actionUse = "actions/verify-image";

test("the action declares exactly one input, the required image input", () => {
  const inputs = child(readYaml(actionYaml), "inputs");
  assert.ok(inputs !== null, "the action has no inputs mapping");
  assert.deepEqual(
    keys(inputs),
    ["image"],
    "the action declares another input",
  );
  const image = child(inputs, "image");
  assert.deepEqual(
    keys(image).sort(),
    ["description", "required"],
    "the image input has another key, such as a second input",
  );
  assert.equal(valueOf(image, "required"), "true");
});

test("the action keeps exactly one composite bash step to verify.sh", () => {
  const runs = child(readYaml(actionYaml), "runs");
  assert.ok(runs !== null, "the action has no runs mapping");
  assert.deepEqual(keys(runs).sort(), ["steps", "using"]);
  assert.equal(valueOf(runs, "using"), "composite");
  const steps = child(runs, "steps");
  assert.ok(steps !== null, "the action has no steps");
  const list = items(steps);
  assert.equal(list.length, 1, `the action has ${list.length} composite steps`);
  const step = list[0];
  assert.deepEqual(
    keys(step).sort(),
    ["env", "name", "run", "shell"],
    "the single step has another key, such as a second step",
  );
  assert.equal(valueOf(step, "shell"), "bash");
  assert.equal(valueOf(step, "run"), 'bash "${ACTION_PATH}/verify.sh"');
  const env = child(step, "env");
  assert.ok(env !== null, "the step has no env block");
  assert.deepEqual(keys(env).sort(), ["ACTION_PATH", "COSIGN_BIN", "IMAGE"]);
  assert.equal(valueOf(env, "IMAGE"), "${{ inputs.image }}");
  assert.equal(valueOf(env, "ACTION_PATH"), "${{ github.action_path }}");
});

test("the action clears COSIGN_BIN so a job cannot supply its own cosign", () => {
  const runs = child(readYaml(actionYaml), "runs");
  const step = items(child(runs, "steps"))[0];
  assert.equal(
    valueOf(child(step, "env") ?? { children: [] }, "COSIGN_BIN"),
    '""',
    "the step does not clear COSIGN_BIN",
  );
});

test("every verify-image step in the workflow supplies an input digest", () => {
  const steps = stepLists(readYaml(workflow)).flat();
  assert.ok(steps.length > 0, "the workflow has no steps");
  const wrong = [];
  const uses = [];
  for (const step of steps) {
    const use = valueOf(step, "uses");
    if (use === null) continue;
    const bare = use.replace(/^\.\//, "");
    if (bare.includes("verify-image") && bare !== actionUse) wrong.push(use);
    if (bare === actionUse) uses.push(step);
  }
  assert.deepEqual(wrong, [], "a step uses a path that is not the action");
  assert.ok(uses.length >= 2, "the workflow uses the action too few times");
  for (const step of uses) {
    const withBlock = child(step, "with");
    assert.ok(
      withBlock !== null,
      `the step "${valueOf(step, "name")}" passes no inputs to the action`,
    );
    assert.deepEqual(
      keys(withBlock),
      ["image"],
      `the step "${valueOf(step, "name")}" passes another input`,
    );
    const image = valueOf(withBlock, "image");
    assert.ok(
      actionImage.test(image),
      `the workflow passes an image with no pinned digest to the action: ${image}`,
    );
  }
});
