// Check that the kube-vip version is one value in every place that states it.
//
// Four places state the kube-vip version:
//
// - The KUBE_VIP_VERSION pin in the codegen-kube-vip recipe in the justfile.
// - The newTag value in each of the two kube-vip component kustomization.yml files.
// - The app.kubernetes.io/version label in each of the three generated manifests.
//
// The recipe writes the label from the image it runs, so the label can hold the
// version of another release. The codegen workflow runs on a branch push only,
// so a repair on main does not reach the generated files until a branch run
// rewrites them. Issue #1578 records this drift and #1589 repaired the labels by
// hand. This check compares the four values, so a drift fails a check instead of
// reaching a pull request.
//
// Usage: node scripts/kube-vip-version-check.mjs
// Run the script from the repository root.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const JUSTFILE = "justfile";
export const COMPONENTS = [
  "kustomization/components/kube-vip/kustomization.yml",
  "kustomization/components/kube-vip-wireguard/kustomization.yml",
];
export const MANIFESTS = [
  "kustomization/components/kube-vip/daemonset/vip.yml",
  "kustomization/components/kube-vip/daemonset/services.yml",
  "kustomization/components/kube-vip-wireguard/daemonset/wireguard.yml",
];

// Return the KUBE_VIP_VERSION value that the codegen recipe pins, or throw.
export function justfileVersion(text) {
  const match = /^\s+KUBE_VIP_VERSION=(v\S+)\s*$/m.exec(text);
  if (!match) {
    throw new Error(`no KUBE_VIP_VERSION pin in ${JUSTFILE}.`);
  }
  return match[1];
}

// Return every newTag value that names the kube-vip image, or throw when the
// file states none. A component can also pin another image, so the check reads
// the tag that sits on the kube-vip image line only.
export function componentVersions(text, file) {
  const versions = [];
  const lines = text.split("\n");
  for (const [index, line] of lines.entries()) {
    if (!/newTag:\s*v?\d/.test(line)) continue;
    const image = imageFor(lines, index);
    if (image === null || !image.includes("kube-vip")) continue;
    const match = /newTag:\s*(v[\w.+-]+)(@sha256:[a-f0-9]{64})?\s*$/.exec(line);
    if (!match) {
      throw new Error(
        `${file}:${index + 1} has a newTag that the check cannot read: ${line.trim()}`,
      );
    }
    versions.push(match[1]);
  }
  if (versions.length === 0) {
    throw new Error(`${file} states no kube-vip newTag.`);
  }
  return versions;
}

// Return the image name that one newTag line belongs to, or null. A newTag line
// sits under one "- name:" entry of the images list. The scan walks up to the
// list start and stops at a line that ends the list.
function imageFor(lines, index) {
  for (let i = index - 1; i >= 0; i--) {
    const line = lines[i];
    if (/^\s*images:\s*$/.test(line)) return null;
    const name = /^\s*-\s*name:\s*(\S+)\s*$/.exec(line);
    if (name) return name[1];
    if (line.trim() !== "" && !/^\s/.test(line)) return null;
  }
  return null;
}

// Return every app.kubernetes.io/version value in one generated manifest.
export function manifestVersions(text, file) {
  const versions = [];
  for (const line of text.split("\n")) {
    const match = /^\s+app\.kubernetes\.io\/version:\s*(.*)\s*$/.exec(line);
    if (match === null) continue;
    // The YAML value may carry quotes. A quoted value holds the same text as
    // the bare form, so the reader strips one pair of matching quotes.
    const value = match[1]
      .replace(/^"(.*)"$/, "$1")
      .replace(/^\'(.*)\'$/, "$1");
    versions.push(value);
  }
  if (versions.length === 0) {
    throw new Error(`${file} states no app.kubernetes.io/version label.`);
  }
  if (versions.length !== 2) {
    throw new Error(
      `${file} holds ${versions.length} app.kubernetes.io/version labels. The generated DaemonSets hold two, one on the DaemonSet and one on the pod template.`,
    );
  }
  return versions;
}

export function checkKubeVipVersion({ justfileText, components, manifests }) {
  let expected;
  try {
    expected = justfileVersion(justfileText);
  } catch (error) {
    return [error.message];
  }
  const problems = [];
  const compare = (value, where) => {
    if (value !== expected) {
      problems.push(
        `${where} states ${value}. The KUBE_VIP_VERSION pin in ${JUSTFILE} states ${expected}.`,
      );
    }
  };
  for (const [file, text] of components) {
    let versions;
    try {
      versions = componentVersions(text, file);
    } catch (error) {
      problems.push(error.message);
      continue;
    }
    for (const version of versions) compare(version, file);
  }
  for (const [file, text] of manifests) {
    let versions;
    try {
      versions = manifestVersions(text, file);
    } catch (error) {
      problems.push(error.message);
      continue;
    }
    for (const version of versions) compare(version, file);
  }
  return problems;
}

function main() {
  const read = (file) => readFileSync(file, "utf8");
  const problems = checkKubeVipVersion({
    justfileText: read(JUSTFILE),
    components: COMPONENTS.map((file) => [file, read(file)]),
    manifests: MANIFESTS.map((file) => [file, read(file)]),
  });
  for (const problem of problems) console.error(`FAIL: ${problem}`);
  if (problems.length > 0) process.exit(1);
  console.log(
    "Checked the kube-vip version pin, the component tags, and the generated manifests. No problems found.",
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
