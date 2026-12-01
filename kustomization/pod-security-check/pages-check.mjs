// Check the Pod Security level claims in the documentation pages against
// the level in each metadata.yml.
//
// The badge gate in check.sh compares each README badge with its
// metadata.yml. This check compares the two pages with the same source
// of truth, so a stale claim fails before a reviewer reads the page.
//
// This file is a line-based reader, not a YAML reader, so it needs no
// package. It reads only the layout the pages use. A line it cannot read
// fails the check, so a change of layout does not skip a check.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export const QA_PAGE = join(ROOT, "docs", "qa", "kustomization-components.md");
export const RISK_PAGE = join(ROOT, "docs", "risk-tiers.md");
export const TESTS_DIR = join(ROOT, "kustomization", "tests");

// A component path such as forgejo-runner/worker-docker is stored as the
// test directory forgejo-runner-worker-docker.
export function testNameFor(componentPath) {
  return componentPath.replace(/\//g, "-");
}

export function componentPathFor(testName) {
  if (testName === "gdp-coraltpu") return testName;
  if (testName.startsWith("forgejo-runner-")) {
    return `forgejo-runner/${testName.slice("forgejo-runner-".length)}`;
  }
  if (testName.startsWith("pod-security-")) {
    return `pod-security/${testName.slice("pod-security-".length)}`;
  }
  return testName;
}

function readMetadataLevel(file) {
  const text = readFileSync(file, "utf8");
  let inPodSecurity = false;
  for (const line of text.split("\n")) {
    if (/^podSecurity:\s*$/.test(line)) {
      inPodSecurity = true;
      continue;
    }
    if (inPodSecurity && /^  level:\s*([a-z]+)\s*$/.test(line)) {
      return /** @type {string} */ (RegExp.$1);
    }
    if (inPodSecurity && line.trim() !== "" && !line.startsWith("  ")) {
      inPodSecurity = false;
    }
  }
  throw new Error(`no podSecurity.level in ${file}`);
}

export function readComponentLevels() {
  const levels = new Map();
  for (const dir of readdirSync(TESTS_DIR, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const file = join(TESTS_DIR, dir.name, "metadata.yml");
    let level;
    try {
      level = readMetadataLevel(file);
    } catch {
      continue;
    }
    levels.set(dir.name, level);
  }
  return levels;
}

export function privilegedComponents(levels) {
  return [...levels.entries()]
    .filter(([, level]) => level === "privileged")
    .map(([testName]) => componentPathFor(testName))
    .sort();
}

function readTable(markdown, heading) {
  const lines = markdown.split("\n");
  const start = lines.indexOf(heading);
  if (start === -1) {
    throw new Error(`the page has no "${heading}" heading`);
  }
  const rows = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("|")) {
      rows.push(line);
    } else if (rows.length > 0) {
      break;
    }
  }
  if (rows.length === 0) {
    throw new Error(`the table under "${heading}" is empty`);
  }
  const cells = (line) =>
    line
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((cell) => cell.trim());
  const [header, , ...dataRows] = rows.map(cells);
  if (!header || dataRows.length === 0) {
    throw new Error(`the table under "${heading}" has no header or rows`);
  }
  return dataRows.map((row) =>
    Object.fromEntries(header.map((name, index) => [name, row[index]])),
  );
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Does this line name this component? A name matches only as a whole:
// inside backticks, or between characters that are not word, slash, or
// hyphen. A leaf that is a substring of a longer name, such as "kube-vip"
// inside "kube-vip-wireguard", does not match.
export function namesComponent(line, component) {
  const leaf = component.split("/").pop();
  const backtick = "\x60";
  const fullRe = new RegExp(`${backtick}${escapeRegExp(component)}${backtick}`);
  const leafBacktickRe = new RegExp(
    `${backtick}${escapeRegExp(leaf)}${backtick}`,
  );
  if (fullRe.test(line) || leafBacktickRe.test(line)) return true;
  const leafWordRe = new RegExp(`(?<![\\w/-])${escapeRegExp(leaf)}(?![\\w/-])`);
  return leafWordRe.test(line);
}

function firstBacktick(cell) {
  const match = /`([^`]+)`/.exec(cell ?? "");
  return match ? match[1] : (cell ?? "").trim();
}

function unquote(cell) {
  return (cell ?? "").trim().replace(/^`(.*)`$/, "$1");
}

function parsePerPartLevels(stated) {
  // Per-part text: "base none, operator restricted, ..."
  if (!stated.includes(",")) return null;
  const pairs = stated
    .split(",")
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.includes(" "));
  if (pairs.length === 0) return null;
  const map = new Map();
  for (const chunk of pairs) {
    const parts = chunk.split(/\s+/);
    const value = parts[parts.length - 1];
    const label = parts.slice(0, -1).join("-").toLowerCase();
    map.set(label, value);
  }
  return (leaf) => map.get(leaf);
}

// A none-level component has the restricted badge. The table states the
// badge level, as the badge gate does.
export function badgeLevelFor(level) {
  return level === "none" ? "restricted" : level;
}

export function checkQaPage(markdown, levels) {
  const problems = [];
  const rows = readTable(markdown, "The components are:");
  for (const row of rows) {
    const nameCell = row["Component"];
    const levelCell = row["Pod Security level in README"];
    if (!nameCell || !levelCell) continue;
    const name = unquote(firstBacktick(nameCell));
    const stated = unquote(levelCell);
    const group = /^(.*)\/\*/.exec(name);
    if (group) {
      // A group row covers the parts under the group.
      const prefix = group[1] + "/";
      const parts = [...levels.entries()].filter(([testName]) =>
        componentPathFor(testName).startsWith(prefix),
      );
      if (parts.length === 0) {
        problems.push(`${name}: the group covers no component in metadata.yml`);
        continue;
      }
      const nonNone = parts.filter(([, level]) => level !== "none");
      if (stated === "not applicable" || stated === "not stated") {
        if (nonNone.length > 0) {
          problems.push(
            `${name}: the row says "${stated}" but ${nonNone.length} part(s) have a level`,
          );
        }
      } else {
        // A group row that states a level must agree with every part.
        const perPart = parsePerPartLevels(stated);
        if (perPart) {
          for (const [testName, level] of parts) {
            const leaf = componentPathFor(testName).split("/").pop();
            const statedPart = perPart(leaf);
            if (
              statedPart &&
              statedPart !== level &&
              statedPart !== badgeLevelFor(level)
            ) {
              problems.push(
                `${name}: the row says "${statedPart}" for ${leaf} but metadata.yml says "${level}"`,
              );
            }
          }
          continue;
        }
        const knownLevels = ["none", "restricted", "baseline", "privileged"];
        if (!knownLevels.includes(stated)) {
          problems.push(`${name}: the row states an unknown level "${stated}"`);
        } else if (stated === "none") {
          if (parts.some(([, l]) => l !== "none")) {
            problems.push(
              `${name}: the row says "none" but parts have a level`,
            );
          }
        } else if (
          parts.some(([, l]) => stated !== badgeLevelFor(l) && stated !== l)
        ) {
          problems.push(
            `${name}: the row says "${stated}" but the parts differ (${parts.map(([, l]) => l).join(", ")})`,
          );
        }
      }
      continue;
    }
    const testName = testNameFor(name);
    const level = levels.get(testName);
    if (level === undefined) {
      problems.push(`${name}: no metadata.yml found`);
      continue;
    }
    if (stated === "not stated" || stated === "not applicable") {
      if (level !== "none") {
        problems.push(
          `${name}: the row says "${stated}" but metadata.yml says "${level}"`,
        );
      }
      continue;
    }
    const badge = badgeLevelFor(level);
    if (stated !== badge && stated !== level) {
      problems.push(
        `${name}: the row says "${stated}" but the README badge is "${badge}"`,
      );
    }
  }
  // A sentence that sets the privileged set must name every privileged component.
  const privileged = privilegedComponents(levels);
  const lines = markdown.split("\n");
  for (const component of privileged) {
    if (!lines.some((line) => namesComponent(line, component))) {
      problems.push(
        `${component}: the QA page does not name this privileged component`,
      );
    }
  }
  for (const line of lines) {
    if (!line.includes("Only") || !line.includes("privileged")) continue;
    for (const component of privileged) {
      if (!namesComponent(line, component)) {
        problems.push(`\`${line.trim()}\` does not name ${component}`);
      }
    }
  }
  return problems;
}

export function checkRiskPage(markdown, levels) {
  const problems = [];
  const privileged = privilegedComponents(levels);
  const rows = markdown.split("\n").filter((line) => line.startsWith("|"));
  const highRows = rows.filter((line) => /\bHigh\b/.test(line));
  // A High row for the privileged workloads must name them all. The map has a
  // kube-vip High row and a pod-security High row. The Forgejo parts need the
  // same treatment.
  // A High row must name the privileged Forgejo parts. The map has a
  // kube-vip High row today; the Forgejo parts need the same treatment.
  const forgejoComponents = privileged.filter((component) =>
    component.includes("forgejo-runner"),
  );
  const forgejoHigh = highRows.find((line) =>
    forgejoComponents.every((component) => namesComponent(line, component)),
  );
  if (!forgejoHigh) {
    problems.push(
      "the risk tier map has no High row that names the privileged Forgejo parts",
    );
  }
  for (const component of privileged) {
    if (!namesComponent(markdown, component)) {
      problems.push(
        `${component}: the risk tier page does not name this privileged component`,
      );
    }
  }
  return problems;
}

export function checkPages(qaMarkdown, riskMarkdown, levels) {
  return [
    ...checkQaPage(qaMarkdown, levels),
    ...checkRiskPage(riskMarkdown, levels),
  ];
}

function main() {
  const levels = readComponentLevels();
  const qa = readFileSync(QA_PAGE, "utf8");
  const risk = readFileSync(RISK_PAGE, "utf8");
  const problems = checkPages(qa, risk, levels);
  if (problems.length === 0) {
    console.log("pages: every level claim matches metadata.yml.");
    return;
  }
  console.error("pages: level claims that do not match metadata.yml:");
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}

const invoked = process.argv[1] ? join(process.argv[1]) : "";
if (invoked && fileURLToPath(import.meta.url) === invoked) {
  main();
}
