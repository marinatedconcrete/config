import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ROOT,
  badgeLevelFor,
  checkPages,
  componentPathFor,
  privilegedComponents,
  readComponentLevels,
  testNameFor,
} from "./pages-check.mjs";

const here = dirname(fileURLToPath(import.meta.url));

const levels = () =>
  new Map([
    ["kube-vip", "privileged"],
    ["kube-vip-wireguard", "privileged"],
    ["forgejo-runner-worker-buildah", "privileged"],
    ["forgejo-runner-worker-docker", "privileged"],
    ["forgejo-runner-base", "none"],
    ["forgejo-runner-operator", "restricted"],
    ["forgejo-runner-worker-container", "restricted"],
    ["redis", "restricted"],
    ["priorityclass", "none"],
    ["gdp-coraltpu", "none"],
    ["pod-security-enforce-privileged", "none"],
  ]);

const table = (rows) =>
  [
    "The components are:",
    "",
    "| Component | Released package | Pod Security level in README | Test |",
    "|  --- |  --- |  --- |  --- |",
    ...rows,
  ].join("\n");

const qaPage = (
  componentRows,
  onlyLine = "- Only `kube-vip` and `kube-vip-wireguard` run at the privileged level. A new privileged component needs a reason in the pull request.",
) => ["# QA", "", table(componentRows), "", onlyLine].join("\n");

const riskPage = (rows) =>
  [
    "# Risk tiers",
    "",
    "| Part | Tier | Why |",
    "| --- | --- | --- |",
    ...rows,
  ].join("\n");

const kubePrivilegedRow =
  "| [`kube-vip`](x) and [`kube-vip-wireguard`](y) | High | They run DaemonSets at the privileged level. |";

test("a page that says a privileged component is not privileged fails", () => {
  const qa = qaPage([
    "| `kube-vip` | `kustomize-kube-vip` | baseline | `kube-vip` |",
    "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | restricted | `kube-vip-wireguard` |",
    "| `forgejo-runner/worker-buildah` | `kustomize-forgejo-runner` | restricted | `forgejo-runner-worker-buildah` |",
    "| `forgejo-runner/worker-docker` | `kustomize-forgejo-runner` | baseline | `forgejo-runner-worker-docker` |",
    "| `forgejo-runner/*` (5 components) | `kustomize-forgejo-runner` | restricted | `forgejo-runner-*` |",
    "| `redis` | none | restricted | `none` |",
  ]);
  const problems = checkPages(qa, riskPage([kubePrivilegedRow]), levels());
  assert.ok(
    problems.some((p) => p.includes("kube-vip") && p.includes("baseline")),
    `expected a kube-vip level problem, got: ${problems.join(" | ")}`,
  );
  assert.ok(
    problems.some((p) => p.includes("kube-vip-wireguard")),
    `expected a kube-vip-wireguard problem, got: ${problems.join(" | ")}`,
  );
});

test("a page that names a privileged set and misses a member fails", () => {
  const qa = qaPage([
    "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
    "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | privileged | `kube-vip-wireguard` |",
    "| `forgejo-runner/worker-buildah` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-buildah` |",
    "| `forgejo-runner/worker-docker` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-docker` |",
    "| `forgejo-runner/*` (5 components) | `kustomize-forgejo-runner` | privileged | `forgejo-runner-*` |",
    "| `redis` | none | restricted | `none` |",
  ]);
  const problems = checkPages(qa, riskPage([kubePrivilegedRow]), levels());
  assert.ok(
    problems.some((p) =>
      p.includes("does not name forgejo-runner/worker-buildah"),
    ),
    `expected a missing privileged component problem, got: ${problems.join(" | ")}`,
  );
  assert.ok(
    problems.some((p) =>
      p.includes("does not name forgejo-runner/worker-docker"),
    ),
    `expected a missing privileged component problem, got: ${problems.join(" | ")}`,
  );
});

test("overlapping names: a privileged-set sentence that names only the longer name fails", () => {
  const qa = qaPage(
    [
      "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
      "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | privileged | `kube-vip-wireguard` |",
      "| `forgejo-runner/worker-buildah` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-buildah` |",
      "| `forgejo-runner/worker-docker` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-docker` |",
      "| `redis` | none | restricted | `none` |",
    ],
    "- Only `kube-vip-wireguard`, `forgejo-runner/worker-buildah`, and `forgejo-runner/worker-docker` run at the privileged level.",
  );
  const risk = riskPage([
    "| [`kube-vip`](x) and [`kube-vip-wireguard`](y) | High | They run DaemonSets at the privileged level. |",
    "| [`forgejo-runner/worker-buildah`](z) and [`forgejo-runner/worker-docker`](w) | High | They run privileged job containers. |",
  ]);
  const problems = checkPages(qa, risk, levels());
  assert.ok(
    problems.some((p) => p.includes("does not name kube-vip")),
    `expected the privileged-set sentence to be rejected for missing kube-vip, got: ${problems.join(" | ")}`,
  );
});

test("a table row that says not applicable for a group with levels fails", () => {
  const qa = qaPage([
    "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
    "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | privileged | `kube-vip-wireguard` |",
    "| `forgejo-runner/*` (5 components) | `kustomize-forgejo-runner` | not applicable | `forgejo-runner-*` |",
    "| `redis` | none | restricted | `none` |",
  ]);
  const problems = checkPages(qa, riskPage([kubePrivilegedRow]), levels());
  assert.ok(
    problems.some(
      (p) => p.includes("forgejo-runner/*") && p.includes("not applicable"),
    ),
    `expected a group row problem, got: ${problems.join(" | ")}`,
  );
});

test("a table row that says not stated for a component with a badge fails", () => {
  const qa = qaPage([
    "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
    "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | privileged | `kube-vip-wireguard` |",
    "| `redis` | none | not stated | `none` |",
  ]);
  const problems = checkPages(qa, riskPage([kubePrivilegedRow]), levels());
  assert.ok(
    problems.some((p) => p.includes("redis") && p.includes("not stated")),
    `expected a redis row problem, got: ${problems.join(" | ")}`,
  );
});

test("a risk map with no High row for the privileged Forgejo parts fails", () => {
  const qa = qaPage(
    [
      "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
      "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | privileged | `kube-vip-wireguard` |",
      "| `forgejo-runner/worker-buildah` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-buildah` |",
      "| `forgejo-runner/worker-docker` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-docker` |",
      "| `redis` | none | restricted | `none` |",
    ],
    "- Only `kube-vip`, `kube-vip-wireguard`, `forgejo-runner/worker-buildah`, and `forgejo-runner/worker-docker` run at the privileged level.",
  );
  const problems = checkPages(qa, riskPage([kubePrivilegedRow]), levels());
  assert.ok(
    problems.some((p) => p.includes("no High row")),
    `expected a risk tier problem, got: ${problems.join(" | ")}`,
  );
});

test("the pages pass when the claims match the metadata", () => {
  const qa = qaPage(
    [
      "| `kube-vip` | `kustomize-kube-vip` | privileged | `kube-vip` |",
      "| `kube-vip-wireguard` | `kustomize-kube-vip-wireguard` | privileged | `kube-vip-wireguard` |",
      "| `forgejo-runner/base` | `kustomize-forgejo-runner` | none | `forgejo-runner-base` |",
      "| `forgejo-runner/operator` | `kustomize-forgejo-runner` | restricted | `forgejo-runner-operator` |",
      "| `forgejo-runner/worker-buildah` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-buildah` |",
      "| `forgejo-runner/worker-container` | `kustomize-forgejo-runner` | restricted | `forgejo-runner-worker-container` |",
      "| `forgejo-runner/worker-docker` | `kustomize-forgejo-runner` | privileged | `forgejo-runner-worker-docker` |",
      "| `redis` | none | restricted | `none` |",
      "| `priorityclass` | `kustomize-priorityclass` | restricted | `priorityclass` |",
    ],
    "- Only `kube-vip`, `kube-vip-wireguard`, `forgejo-runner/worker-buildah`, and `forgejo-runner/worker-docker` run at the privileged level.",
  );
  const risk = riskPage([
    "| [`kube-vip`](x) and [`kube-vip-wireguard`](y) | High | They run DaemonSets at the privileged level. |",
    "| [`forgejo-runner/worker-buildah`](z) and [`forgejo-runner/worker-docker`](w) | High | They run privileged job containers. |",
  ]);
  assert.deepEqual(checkPages(qa, risk, levels()), []);
});

test("the reader reads the real pages and their levels", () => {
  const live = readComponentLevels();
  assert.ok(live.size > 10, `expected at least 10 levels, got ${live.size}`);
  assert.equal(live.get("kube-vip"), "privileged");
  assert.equal(live.get("forgejo-runner-worker-docker"), "privileged");
  assert.equal(live.get("redis"), "restricted");
  assert.equal(live.get("priorityclass"), "none");
  assert.equal(live.get("forgejo-runner-base"), "none");
  assert.ok(
    privilegedComponents(live).includes("forgejo-runner/worker-buildah"),
  );
  assert.ok(
    privilegedComponents(live).includes("forgejo-runner/worker-docker"),
  );
  assert.equal(badgeLevelFor("none"), "restricted");
  assert.equal(badgeLevelFor("privileged"), "privileged");
  assert.equal(
    testNameFor("forgejo-runner/worker-docker"),
    "forgejo-runner-worker-docker",
  );
  assert.equal(
    componentPathFor("forgejo-runner-worker-docker"),
    "forgejo-runner/worker-docker",
  );
});
