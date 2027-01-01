import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocument } from "yaml";

// The StatefulSet runs generate-init-mongo.sh and shutdown-mongo.js from the
// mongodb-scripts ConfigMap at /scripts. The play checks that the StatefulSet
// becomes ready and that the Service has an endpoint. It never checks the file
// mode of the script volume or the read-only flag of the mount. These checks
// read the parsed component file and select each item by volume name and
// container name. A change of key order or of indentation keeps the same
// result. The checks need no cluster and no kustomize binary.
//
// A mode check reads the digits that the file writes for the mode, because the
// API server reads a YAML octal scalar and a decimal number as two modes and
// only the digits say which mode the file states. A mode that the file writes
// as `0555` states a read-only mode with execute, and a mode that the file
// writes as `365` states a different mode.

// The digits that give a write permission in an octal mode.
const WRITE_DIGITS = ["2", "3", "6", "7"];
// The digits that give an execute permission in an octal mode.
const EXECUTE_DIGITS = ["1", "3", "5", "7"];

const here = dirname(fileURLToPath(import.meta.url));
const component = join(here, "../../components/unifi-network-application");

function read(name) {
  return readFileSync(join(component, name), "utf8");
}

// The value of one key in a map node, or undefined when the key is absent.
function get(node, key) {
  return node?.get(key, true);
}

// The value of a path of keys from a node. Each key takes one call, because a
// string with dots is one key name.
function path(node, ...keys) {
  let current = node;
  for (const key of keys) {
    current = get(current, key);
  }
  return current;
}

function nameOf(node) {
  return get(node, "name")?.value;
}

// Each container and each init container of the Pod.
function podContainers(doc) {
  const pod = path(doc, "spec", "template", "spec");
  return [
    ...(get(pod, "containers")?.items ?? []),
    ...(get(pod, "initContainers")?.items ?? []),
  ];
}

// The digits that the file writes for a mode scalar, without the leading zero
// and without the quotes of a quoted scalar.
function modeDigits(node) {
  return node.srcToken.source
    .replace(/["']/g, "")
    .replace(/^0[oO]?/, "")
    .split("");
}

test("the script volume gives the script no write permission and keeps the execute permission", () => {
  const doc = parseDocument(read("statefulset.yml"), {
    keepSourceTokens: true,
  });
  const volume = (
    path(doc, "spec", "template", "spec", "volumes")?.items ?? []
  ).find((node) => nameOf(node) === "mongodb-scripts");
  assert.ok(volume, "The Pod spec needs a volume named mongodb-scripts.");

  const configMap = get(volume, "configMap");
  assert.ok(configMap, "The mongodb-scripts volume needs a configMap source.");
  assert.equal(get(configMap, "name")?.value, "una-mongodb-scripts-configmap");

  // One `items` entry can state a mode for one key of the ConfigMap. That mode
  // is the mode of the script, so read it first and read the volume default
  // after it.
  let modeNode = get(configMap, "defaultMode");
  for (const item of get(configMap, "items")?.items ?? []) {
    if (get(item, "key")?.value !== "generate-init-mongo.sh") {
      continue;
    }
    const itemMode = get(item, "mode");
    if (itemMode) {
      modeNode = itemMode;
      break;
    }
  }
  assert.ok(modeNode, "The script volume needs a mode for the script.");

  const digits = modeDigits(modeNode);
  assert.equal(
    WRITE_DIGITS.some((digit) => digits.includes(digit)),
    false,
    `The mode of the script states a write permission: ${modeNode.srcToken.source}.`,
  );
  assert.equal(
    EXECUTE_DIGITS.some((digit) => digits.includes(digit)),
    true,
    `The mode of the script states no execute permission: ${modeNode.srcToken.source}.`,
  );
});

test("the /scripts mount of the script volume is read-only", () => {
  const doc = parseDocument(read("statefulset.yml"), {
    keepSourceTokens: true,
  });
  const mounts = podContainers(doc).flatMap((container) =>
    (get(container, "volumeMounts")?.items ?? [])
      .filter((node) => nameOf(node) === "mongodb-scripts")
      .map((node) => ({ container: nameOf(container), node })),
  );

  // The mongodb container runs shutdown-mongo.js, and the init-mongodb init
  // container runs generate-init-mongo.sh. Both of them mount the volume.
  assert.deepEqual(
    mounts.map((mount) => mount.container),
    ["mongodb", "init-mongodb"],
  );
  for (const { container, node } of mounts) {
    assert.equal(
      get(node, "mountPath")?.value,
      "/scripts",
      `The ${container} container must mount the volume at /scripts.`,
    );
    assert.equal(
      get(node, "readOnly")?.value,
      true,
      `The ${container} container must mount the volume read-only.`,
    );
  }
});
