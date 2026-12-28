// Check the image build file names that the repository states.
//
// Three places name the build file of each image:
//
// - The table in the Scope section of docs/qa/images.md.
// - The file: key of each docker/build-push-action step in
//   .github/workflows/image-<name>.yml. A step with no file: key builds the
//   name that Buildx looks for in the context directory.
// - The directory that holds the build file, which the just hado-lint recipe
//   finds by its name pattern.
//
// The three names drift apart in silence. hadolint reads every file that its
// pattern selects, so a renamed file stays checked under its new name. The
// workflow reads one name only, so a rename that misses the workflow breaks
// the image build. The QA table states a name that no reader uses, so a stale
// row sends a reviewer to a file that does not exist.
//
// This check compares the three names for each image directory.
//
// Usage: node scripts/image-build-file-check.mjs
// Run the script from the repository root. The script reads the files that git tracks.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const IMAGES_DIR = "images";
export const WORKFLOWS_DIR = ".github/workflows";
export const QA_PAGE = "docs/qa/images.md";
export const BUILD_FILE_TABLE_HEADING = "## Scope";

// The build file that a workflow step reads when the step names no file: key.
// Buildx looks for this name in the context directory.
export const DEFAULT_BUILD_FILE = "Dockerfile";

// An image directory that holds no build file. Each entry names the reason.
export const NO_BUILD_FILE_EXCEPTIONS = [
  {
    dir: "images/kairos-fedora",
    reason:
      "The Kairos build runs in the kairos-init container. The directory holds the ISO settings and its tests, not a build file.",
  },
];

export function trackedFiles() {
  return execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

// Return the path of the build file in one image directory, or null.
// Buildx and the hado-lint recipe accept the names Dockerfile, Containerfile,
// and the Containerfile.* form. Two build files in one directory are a problem,
// so the check reports the count instead of picking one.
export function buildFilesIn(files, dir) {
  const prefix = `${dir}/`;
  return files
    .filter(
      (file) =>
        file.startsWith(prefix) &&
        !file.slice(prefix.length).includes("/") &&
        /(^|\/)[^\/]*erfile(\.[^\/]+)?$/.test(file),
    )
    .sort();
}

// Read the table under the Scope heading. Each row holds the image name and
// the build file that the page states.
export function tableRows(markdown) {
  const lines = markdown.split("\n");
  const start = lines.indexOf(BUILD_FILE_TABLE_HEADING);
  if (start === -1) {
    throw new Error(`${QA_PAGE} has no "${BUILD_FILE_TABLE_HEADING}" heading.`);
  }
  const rows = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("|")) rows.push(line);
    else if (rows.length > 0) break;
  }
  const cells = (line) =>
    line
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((cell) => cell.trim());
  const [header, , ...dataRows] = rows.map(cells);
  if (!header || dataRows.length === 0) {
    throw new Error(
      `the table under "${BUILD_FILE_TABLE_HEADING}" has no rows.`,
    );
  }
  const index = Object.fromEntries(header.map((name, i) => [name, i]));
  if (!("Image" in index) || !("Build file" in index))
    throw new Error(
      `the table under "${BUILD_FILE_TABLE_HEADING}" has no Image or Build file column.`,
    );
  return dataRows.map((row) => ({
    image: row[index.Image].replace(/`/g, ""),
    stated: row[index["Build file"]].replace(/`/g, ""),
  }));
}

// Return the path that one workflow names in its build steps, or null.
// The check reads each docker/build-push-action step. A step with no file key
// builds the default name that Buildx looks for in the context directory.
export function workflowBuildFile(workflowText, dir) {
  const lines = workflowText.split("\n");
  const found = [];
  for (const [index, line] of lines.entries()) {
    if (!/uses:\s*docker\/build-push-action@/.test(line)) continue;
    let key = null;
    for (const follow of lines.slice(index + 1)) {
      // A line that starts in column 1 ends the step. The keys of one step sit
      // deeper in the file than the uses key.
      if (/^\S/.test(follow)) break;
      const match = /^\s+file:\s*(\S+)\s*$/.exec(follow);
      if (match) key = match[1];
    }
    found.push(key ?? `${dir}/${DEFAULT_BUILD_FILE}`);
  }
  return found.length === 0 ? null : found;
}

export function imageDirs(files) {
  const prefix = `${IMAGES_DIR}/`;
  return [
    ...new Set(
      files
        .filter((file) => file.startsWith(prefix))
        .map((file) => file.slice(prefix.length).split("/")[0]),
    ),
  ].sort();
}

export function checkImageBuildFiles({ files, qaMarkdown, readWorkflow }) {
  const problems = [];
  const dirs = imageDirs(files);
  let rows;
  try {
    rows = tableRows(qaMarkdown);
  } catch (error) {
    return [error.message];
  }
  const stated = new Map(rows.map((row) => [row.image, row.stated]));

  for (const image of stated.keys()) {
    if (!dirs.includes(image)) {
      problems.push(
        `${QA_PAGE}: the table names "${image}", but ${IMAGES_DIR}/${image} does not hold any file.`,
      );
    }
  }

  for (const image of dirs) {
    const dir = `${IMAGES_DIR}/${image}`;
    const buildFiles = buildFilesIn(files, dir);
    const found =
      buildFiles.length === 1 ? buildFiles[0].slice(dir.length + 1) : null;
    if (buildFiles.length > 1) {
      problems.push(
        `${dir} holds ${buildFiles.length} build files (${buildFiles.join(", ")}). Keep one build file per image directory.`,
      );
    }
    const exempt = NO_BUILD_FILE_EXCEPTIONS.some((entry) => entry.dir === dir);
    if (found === null && !exempt) {
      problems.push(
        `${dir} holds no build file. Add one, or add the directory to NO_BUILD_FILE_EXCEPTIONS with its reason.`,
      );
    }
    if (!stated.has(image)) {
      problems.push(
        `${QA_PAGE}: the table has no row for ${image}. Add the row with its build file.`,
      );
    } else if (found === null) {
      if (stated.get(image) !== "none") {
        problems.push(
          `${QA_PAGE}: the table states "${stated.get(image)}" as the build file of ${image}, but the directory holds no build file.`,
        );
      }
    } else if (stated.get(image) !== found) {
      problems.push(
        `${QA_PAGE}: the table states "${stated.get(image)}" as the build file of ${image}, but the directory holds ${found}.`,
      );
    }
    if (found === null) continue;

    const workflow = `${WORKFLOWS_DIR}/image-${image}.yml`;
    let text;
    try {
      text = readWorkflow(workflow);
    } catch {
      problems.push(
        `${workflow} does not exist, so no check builds ${dir}/${found}. Add the image workflow, or state the build command of this image in the ${QA_PAGE} Manual QA section.`,
      );
      continue;
    }
    const named = workflowBuildFile(text, dir);
    if (named === null) {
      problems.push(
        `${workflow} has no docker/build-push-action step, so no check builds ${dir}/${found}.`,
      );
      continue;
    }
    for (const path of named) {
      if (!files.includes(path)) {
        problems.push(
          `${workflow} builds ${path}, which the repository does not track. The image build fails when Buildx looks for this file.`,
        );
      } else if (buildFiles.length === 1 && path !== `${dir}/${found}`) {
        problems.push(
          `${workflow} builds ${path}, but ${dir} holds ${found}. Use the same build file name in both places.`,
        );
      }
    }
  }
  return problems;
}

function main() {
  const files = trackedFiles();
  const problems = checkImageBuildFiles({
    files,
    qaMarkdown: readFileSync(QA_PAGE, "utf8"),
    readWorkflow: (path) => {
      if (!files.includes(path)) throw new Error(`no ${path}`);
      return readFileSync(path, "utf8");
    },
  });
  for (const problem of problems) console.error(`FAIL: ${problem}`);
  if (problems.length > 0) process.exit(1);
  console.log(
    `Checked the image build files, the image workflows, and the ${QA_PAGE} table. No problems found.`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
