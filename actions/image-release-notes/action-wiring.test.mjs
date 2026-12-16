import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// These tests read action.yml and publish/action.yml and check how each step
// passes the inputs to the scripts. They do not run the action.
//
// The workflows run each step only with the inputs that the image build needs.
// The other inputs keep their defaults, so a step that reads the wrong input,
// or that passes a value to the wrong variable, gives the same output in those
// runs. docs/qa/actions.md records the gap: no test runs the steps of
// action.yml and publish/action.yml, and the wiring of the inputs to the
// scripts has no test.

const here = dirname(fileURLToPath(import.meta.url));
// IMAGE_RELEASE_NOTES_ACTION and IMAGE_RELEASE_NOTES_PUBLISH_ACTION let a
// reviewer run the tests on a changed copy.
const actionPath =
  process.env.IMAGE_RELEASE_NOTES_ACTION ?? join(here, "action.yml");
const publishPath =
  process.env.IMAGE_RELEASE_NOTES_PUBLISH_ACTION ??
  join(here, "publish", "action.yml");
const actionYaml = readFileSync(actionPath, "utf8");
const publishYaml = readFileSync(publishPath, "utf8");

// Read a YAML document that uses the layout of these files: one value on each
// line at a fixed indent. The reader throws on a line that it cannot read, so
// a change of layout fails the test and does not skip a check.
//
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
      while (at + 1 < raw.length) {
        const next = raw[at + 1];
        if (next.trim() === "") {
          // A blank line belongs to the block only when the block continues
          // after it. A blank line before the next key ends the block.
          let after = at + 2;
          while (after < raw.length && raw[after].trim() === "") after += 1;
          if (
            after >= raw.length ||
            raw[after].length - raw[after].trimStart().length <= indent
          ) {
            break;
          }
        } else if (next.length - next.trimStart().length <= indent) {
          break;
        }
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
// Return the map of the inputs that one document declares. Each value is the
// node of one input, with its `description`, `default`, and `required` fields.
function inputs(document) {
  const block = child(document, "inputs");
  assert.ok(block !== null, "the document has no inputs mapping");
  return Object.fromEntries(
    keys(block).map((name) => [name, child(block, name)]),
  );
}

// Return the composite steps of one document.
function steps(document) {
  const runs = child(document, "runs");
  assert.ok(runs !== null, "the document has no runs mapping");
  assert.equal(valueOf(runs, "using"), "composite");
  const list = items(child(runs, "steps"));
  assert.ok(list.length > 0, "the document has no composite steps");
  return list;
}

// Return one step by id, and stop the test when the id is absent or repeated.
function stepById(list, id) {
  const found = list.filter((step) => valueOf(step, "id") === id);
  assert.equal(
    found.length,
    1,
    `the document has ${found.length} steps with the id "${id}"`,
  );
  return found[0];
}

// Return the env mapping of one step.
function env(step) {
  const block = child(step, "env");
  assert.ok(block !== null, `the step "${valueOf(step, "name")}" has no env`);
  return block;
}

// Return the env mapping of one step as an object of text values.
function envMap(step) {
  const block = env(step);
  return Object.fromEntries(
    keys(block).map((name) => [name, valueOf(block, name)]),
  );
}

// Read the arguments of one call in a run block. The reader removes the
// indentation of a block, so one argument starts at one flag line. The call
// keeps the order, so the list also shows that the step passes each argument
// one time and passes no other argument.
function argumentsOf(script) {
  const args = [];
  for (const line of script.split("\n")) {
    const flag = /^(--[a-z-]+) (.*)$/.exec(line);
    if (flag) args.push({ flag: flag[1], value: flag[2] });
  }
  return args;
}

const token = "${{ github.token }}";
const actionPathExpression = "${{ github.action_path }}";

const action = () => readYaml(actionYaml);
const publish = () => readYaml(publishYaml);

test("action.yml declares the inputs, the defaults, and the required inputs", () => {
  const declared = inputs(action());
  assert.deepEqual(Object.keys(declared).sort(), [
    "artifact-name",
    "component",
    "components-script",
    "containerfile",
    "directory",
    "highlight-packages",
    "image",
    "package-type",
    "tag",
    "target",
    "token",
    "version",
  ]);
  const defaults = Object.fromEntries(
    Object.entries(declared).map(([name, node]) => [
      name,
      valueOf(node, "default"),
    ]),
  );
  assert.deepEqual(defaults, {
    "artifact-name": '""',
    component: null,
    "components-script": '""',
    containerfile: '""',
    directory: "build/release",
    "highlight-packages": '""',
    image: null,
    "package-type": "rpm",
    tag: '""',
    target: '""',
    token,
    version: '""',
  });
  const required = Object.entries(declared)
    .filter(([, node]) => valueOf(node, "required") === "true")
    .map(([name]) => name);
  assert.deepEqual(required, ["component", "image"]);
});

test("action.yml passes only declared inputs to the steps", () => {
  const declared = inputs(action());
  const passed = [];
  for (const step of steps(action())) {
    if (child(step, "env") === null) continue;
    for (const [name, value] of Object.entries(envMap(step))) {
      const expression = /^\$\{\{ inputs\.([\w-]+) \}\}$/.exec(value);
      if (expression === null) continue;
      assert.ok(
        declared[expression[1]] !== undefined,
        `the step "${valueOf(step, "name")}" reads the input "${expression[1]}", which action.yml does not declare`,
      );
      passed.push({ input: expression[1], name });
    }
  }
  const used = [];
  walk(action(), (node) => {
    for (const match of (node.value ?? "").matchAll(
      /\$\{\{ inputs\.([\w-]+) \}\}/g,
    )) {
      used.push(match[1]);
    }
  });
  const missing = Object.keys(declared).filter((name) => !used.includes(name));
  assert.deepEqual(missing, [], "action.yml does not use the input");
});

test("action.yml passes the inputs of previous-sbom.sh in the previous release step", () => {
  const step = stepById(steps(action()), "previous_release");
  assert.deepEqual(envMap(step), {
    ACTION_PATH: actionPathExpression,
    COMPONENT: "${{ inputs.component }}",
    DIRECTORY: "${{ inputs.directory }}",
    GH_REPO: "${{ github.repository }}",
    GH_TOKEN: "${{ inputs.token }}",
    TAG: "${{ inputs.tag }}",
  });
  const run = valueOf(step, "run");
  assert.match(run, /^set -euo pipefail$/m);
  assert.match(
    run,
    /^tag="\$\(bash "\$\{ACTION_PATH\}\/previous-sbom\.sh" \\$/m,
  );
  assert.deepEqual(argumentsOf(run), [
    { flag: "--component", value: '"$COMPONENT" \\' },
    { flag: "--current-tag", value: '"$TAG" \\' },
    { flag: "--directory", value: '"$DIRECTORY")"' },
  ]);
  assert.match(run, /^echo "tag=\$\{tag\}" >> "\$GITHUB_OUTPUT"$/m);
});

test("action.yml passes the inputs of release-notes.sh in the generate step", () => {
  const step = stepById(steps(action()), "generate");
  assert.deepEqual(envMap(step), {
    ACTION_PATH: actionPathExpression,
    COMPONENT: "${{ inputs.component }}",
    COMPONENTS_SCRIPT: "${{ inputs.components-script }}",
    CONTAINERFILE: "${{ inputs.containerfile }}",
    DIRECTORY: "${{ inputs.directory }}",
    HIGHLIGHT_PACKAGES: "${{ inputs.highlight-packages }}",
    IMAGE: "${{ inputs.image }}",
    PACKAGE_TYPE: "${{ inputs.package-type }}",
    PREVIOUS_TAG: "${{ steps.previous_release.outputs.tag }}",
    TARGET: "${{ inputs.target }}",
    VERSION: "${{ inputs.version }}",
  });
  const run = valueOf(step, "run");
  assert.match(run, /^set -euo pipefail$/m);
  assert.match(run, /^notes="\$\{DIRECTORY\}\/\$\{COMPONENT\}-notes\.md"$/m);
  assert.match(
    run,
    /^sbom="\$\{DIRECTORY\}\/\$\{COMPONENT\}-sbom\.cdx\.json"$/m,
  );
  assert.match(run, /^bash "\$\{ACTION_PATH\}\/release-notes\.sh" \\$/m);
  assert.deepEqual(argumentsOf(run), [
    { flag: "--components-script", value: '"$COMPONENTS_SCRIPT" \\' },
    { flag: "--containerfile", value: '"$CONTAINERFILE" \\' },
    { flag: "--highlights", value: '"$HIGHLIGHT_PACKAGES" \\' },
    { flag: "--image", value: '"$IMAGE" \\' },
    { flag: "--notes", value: '"$notes" \\' },
    { flag: "--package-type", value: '"$PACKAGE_TYPE" \\' },
    {
      flag: "--previous-sbom",
      value: '"${DIRECTORY}/previous/${COMPONENT}-sbom.cdx.json" \\',
    },
    { flag: "--previous-tag", value: '"$PREVIOUS_TAG" \\' },
    { flag: "--sbom", value: '"$sbom" \\' },
    { flag: "--target", value: '"$TARGET" \\' },
    { flag: "--version", value: '"$VERSION"' },
  ]);
  assert.match(run, /^echo "notes-path=\$\{notes\}" >> "\$GITHUB_OUTPUT"$/m);
  assert.match(run, /^echo "sbom-path=\$\{sbom\}" >> "\$GITHUB_OUTPUT"$/m);
  assert.match(run, /^cat "\$notes" >> "\$GITHUB_STEP_SUMMARY"$/m);
});

test("action.yml names the step outputs that the next step and the outputs use", () => {
  const outputs = child(action(), "outputs");
  assert.ok(outputs !== null, "the action has no outputs mapping");
  assert.deepEqual(keys(outputs).sort(), [
    "artifact-name",
    "notes-path",
    "previous-tag",
    "sbom-path",
  ]);
  assert.equal(
    valueOf(child(outputs, "notes-path"), "value"),
    "${{ steps.generate.outputs.notes-path }}",
  );
  assert.equal(
    valueOf(child(outputs, "sbom-path"), "value"),
    "${{ steps.generate.outputs.sbom-path }}",
  );
  assert.equal(
    valueOf(child(outputs, "previous-tag"), "value"),
    "${{ steps.previous_release.outputs.tag }}",
  );
  assert.equal(
    valueOf(child(outputs, "artifact-name"), "value"),
    "${{ inputs.artifact-name }}",
  );
});

test("action.yml reads only declared inputs and declared step outputs", () => {
  const declared = inputs(action());
  const stepOutputs = {
    previous_release: ["tag"],
    generate: ["notes-path", "sbom-path"],
  };
  const bad = [];
  walk(action(), (node) => {
    // A step condition has no "${{ }}", so this reads each value for both
    // forms. A misspelled name in an `if` would otherwise pass, and the step
    // that the condition guards would never run.
    const value = node.value ?? "";
    for (const match of value.matchAll(/\binputs\.([\w-]+)/g)) {
      if (declared[match[1]] === undefined) {
        bad.push(`inputs.${match[1]}`);
      }
    }
    for (const match of value.matchAll(
      /\bsteps\.([\w-]+)\.outputs\.([\w-]+)/g,
    )) {
      if (!(stepOutputs[match[1]] ?? []).includes(match[2])) {
        bad.push(`steps.${match[1]}.outputs.${match[2]}`);
      }
    }
  });
  assert.deepEqual(bad, []);
});

test("action.yml uploads the notes only when it has an artifact name", () => {
  const uploads = steps(action()).filter((step) =>
    /^actions\/upload-artifact@/.test(valueOf(step, "uses") ?? ""),
  );
  assert.equal(
    uploads.length,
    1,
    `the action has ${uploads.length} steps that use actions/upload-artifact`,
  );
  const step = uploads[0];
  // The condition has no "${{ }}". Pin it, so a change to the comparison that
  // disables the upload fails this test.
  assert.equal(valueOf(step, "if"), "inputs.artifact-name != ''");
  assert.match(
    valueOf(step, "uses"),
    /^actions\/upload-artifact@[0-9a-f]{40}$/,
    "the step does not pin the action to a full commit SHA",
  );
  const inputsOfStep = child(step, "with");
  assert.ok(inputsOfStep !== null, "the upload step has no with mapping");
  assert.deepEqual(keys(inputsOfStep).sort(), [
    "if-no-files-found",
    "name",
    "path",
  ]);
  assert.equal(valueOf(inputsOfStep, "name"), "${{ inputs.artifact-name }}");
  assert.equal(valueOf(inputsOfStep, "if-no-files-found"), "error");
  assert.deepEqual(valueOf(inputsOfStep, "path").split("\n"), [
    "${{ inputs.directory }}/${{ inputs.component }}-sbom.cdx.json",
    "${{ inputs.directory }}/${{ inputs.component }}-notes.md",
  ]);
});

test("publish/action.yml passes each input to publish.sh", () => {
  assert.deepEqual(Object.keys(inputs(publish())).sort(), [
    "component",
    "directory",
    "tag",
    "token",
  ]);
  const step = steps(publish())[0];
  assert.notEqual(step, undefined);
  assert.equal(
    step.children.filter((item) => item.key === "id").length,
    0,
    "the publish step declares an id, but the action has no output",
  );
  assert.deepEqual(envMap(step), {
    ACTION_PATH: actionPathExpression,
    COMPONENT: "${{ inputs.component }}",
    DIRECTORY: "${{ inputs.directory }}",
    GH_TOKEN: "${{ inputs.token }}",
    TAG: "${{ inputs.tag }}",
  });
  const run = valueOf(step, "run");
  assert.match(run, /^set -euo pipefail$/m);
  assert.match(run, /^bash "\$\{ACTION_PATH\}\/publish\.sh" \\$/m);
  assert.deepEqual(argumentsOf(run), [
    { flag: "--component", value: '"$COMPONENT" \\' },
    { flag: "--directory", value: '"$DIRECTORY" \\' },
    { flag: "--tag", value: '"$TAG"' },
  ]);
});
