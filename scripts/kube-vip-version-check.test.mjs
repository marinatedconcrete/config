import test from "node:test";
import assert from "node:assert/strict";
import {
  componentVersions,
  checkKubeVipVersion,
  justfileVersion,
  manifestVersions,
} from "./kube-vip-version-check.mjs";

const justfile = (version) =>
  [
    "# Generate the kube-vip manifests.",
    "codegen-kube-vip:",
    "    # renovate: datasource=docker depName=ghcr.io/kube-vip/kube-vip",
    `    KUBE_VIP_VERSION=${version}`,
    "    KUBE_VIP_DIGEST=sha256:6ffacb684a7931640c402e41c027e3a45ec687df648eb3ade28943893248312f",
    "",
  ].join("\n");

const component = (tag) =>
  [
    "---",
    "kind: Component",
    "",
    "images:",
    "  - name: ghcr.io/kube-vip/kube-vip",
    `    newTag: ${tag}`,
    "resources:",
    "  - daemonset/vip.yml",
    "",
  ].join("\n");

const manifest = (version) =>
  [
    "# @codegen-command: just codegen-kube-vip",
    "# @generated",
    "---",
    "apiVersion: apps/v1",
    "kind: DaemonSet",
    "metadata:",
    "  labels:",
    "    app.kubernetes.io/name: kube-vip-ds",
    `    app.kubernetes.io/version: ${version}`,
    "spec:",
    "  template:",
    "    metadata:",
    "      labels:",
    `        app.kubernetes.io/version: ${version}`,
    "",
  ].join("\n");

const VERSION = "v1.3.3";
const TAG = `${VERSION}@sha256:6ffacb684a7931640c402e41c027e3a45ec687df648eb3ade28943893248312f`;

const run = ({
  version = VERSION,
  componentTag = TAG,
  manifestVersion = VERSION,
} = {}) =>
  checkKubeVipVersion({
    justfileText: justfile(version),
    components: [
      [
        "kustomization/components/kube-vip/kustomization.yml",
        component(componentTag),
      ],
    ],
    manifests: [
      [
        "kustomization/components/kube-vip/daemonset/vip.yml",
        manifest(manifestVersion),
      ],
    ],
  });

test("the four places hold one version", () => {
  assert.deepEqual(run(), []);
});

test("a manifest label that drifts fails", () => {
  const problems = run({ manifestVersion: "v1.3.2" });
  assert.equal(problems.length, 2);
  assert.match(
    problems[0],
    /states v1\.3\.2\. The KUBE_VIP_VERSION pin in justfile states v1\.3\.3/,
  );
});

test("a component tag that drifts fails", () => {
  const problems = run({
    componentTag:
      "v1.3.2@sha256:6ffacb684a7931640c402e41c027e3a45ec687df648eb3ade28943893248312f",
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /kustomization\.yml states v1\.3\.2/);
});

test("a pin that the recipe drops fails the whole check", () => {
  assert.deepEqual(
    checkKubeVipVersion({
      justfileText: "codegen-kube-vip:\n    echo hi\n",
      components: [],
      manifests: [],
    }),
    ["no KUBE_VIP_VERSION pin in justfile."],
  );
});

test("a component that pins another image is skipped", () => {
  const text = [
    "images:",
    "  - name: busybox",
    "    newTag: 1.36.0",
    "  - name: ghcr.io/kube-vip/kube-vip",
    `    newTag: ${TAG}`,
  ].join("\n");
  assert.deepEqual(componentVersions(text, "k.yml"), [VERSION]);
});

test("a component with no kube-vip image fails the reader", () => {
  assert.throws(
    () =>
      componentVersions(
        "images:\n  - name: busybox\n    newTag: 1.36.0\n",
        "k.yml",
      ),
    /states no kube-vip newTag/,
  );
});

test("a manifest with no version label fails the reader", () => {
  assert.throws(
    () => manifestVersions("---\nkind: ClusterRole\n", "r.yml"),
    /states no app\.kubernetes\.io\/version label/,
  );
});

test("justfileVersion reads the pin", () => {
  assert.equal(justfileVersion(justfile(VERSION)), VERSION);
  assert.throws(
    () => justfileVersion("codegen-kube-vip:\n"),
    /no KUBE_VIP_VERSION pin/,
  );
});

test("manifestVersions reads both label lines", () => {
  assert.deepEqual(manifestVersions(manifest(VERSION), "vip.yml"), [
    VERSION,
    VERSION,
  ]);
});

test("a newTag line that names no release holds no tag to read", () => {
  const text = [
    "images:",
    "  - name: ghcr.io/kube-vip/kube-vip",
    "    newTag: latest",
  ].join("\n");
  assert.throws(
    () => componentVersions(text, "k.yml"),
    /states no kube-vip newTag/,
  );
});

test("a newTag under no image entry becomes one problem", () => {
  const problems = checkKubeVipVersion({
    justfileText: justfile(VERSION),
    components: [
      [
        "k.yml",
        ["patches:", "  - target:", "    newTag: v1.0.0", ""].join("\n"),
      ],
    ],
    manifests: [],
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /states no kube-vip newTag/);
});

test("a manifest that the reader rejects becomes one problem", () => {
  const problems = checkKubeVipVersion({
    justfileText: justfile(VERSION),
    components: [],
    manifests: [["r.yml", "---\nkind: ClusterRole\n"]],
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /states no app\.kubernetes\.io\/version label/);
});

test("a newTag that reaches the top of the file fails the reader", () => {
  assert.throws(
    () => componentVersions(["  - newTag: v1.0.0", ""].join("\n"), "k.yml"),
    /states no kube-vip newTag/,
  );
});

test("manifestVersions strips one pair of quotes", () => {
  const text = manifest(VERSION).replace(
    `app.kubernetes.io/version: ${VERSION}`,
    `app.kubernetes.io/version: "${VERSION}"`,
  );
  assert.deepEqual(manifestVersions(text, "vip.yml"), [VERSION, VERSION]);
});

test("a manifest with one version label fails the reader", () => {
  const text = manifest(VERSION).replace(
    `\n        app.kubernetes.io/version: ${VERSION}`,
    "",
  );
  assert.throws(
    () => manifestVersions(text, "vip.yml"),
    /holds 1 app\.kubernetes\.io\/version labels/,
  );
});
