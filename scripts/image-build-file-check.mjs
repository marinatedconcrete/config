// Check the image build file names that the repository states.
//
// Three places name the build file of each image:
//
// - The table in the Scope section of docs/qa/images.md.
// - The file: key of each docker/build-push-action step in
//   .github/workflows/image-<name>.yml. A step with no file: key builds the
//   name that Buildx looks for in the context directory.
// - The directory that holds the build file, which the just hado-lint recipe
//   selects by the two exact names Containerfile and Dockerfile.
//
// The three names drift apart in silence. hadolint reads every file that the
// recipe selects by those two names, so a renamed file stays checked under
// its new name. The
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

export function trackedFiles() {
  return execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

// Return the path of the build file in one image directory, or null.
// Buildx and the hado-lint recipe accept the two exact names Dockerfile and
// Containerfile. Two build files in one directory are a problem, so the check
// reports the count instead of picking one.
export function buildFilesIn(files, dir) {
  const prefix = `${dir}/`;
  return files
    .filter(
      (file) =>
        file.startsWith(prefix) &&
        !file.slice(prefix.length).includes("/") &&
        /(^|\/)(Dockerfile|Containerfile)$/.test(file),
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

// Return the file: and context: values of every docker/build-push-action step
// in one workflow, or null when the workflow holds no such step. The reader
// walks the YAML lines as a tree: a step holds the keys of one "with:" block
// only, so a value that a later step sets cannot reach an earlier step. A step
// with no file key builds the default name that Buildx looks for in its own
// context, so the reader resolves each default against the context of that
// step and falls back to the image directory when the step sets no context.
export function workflowBuildFiles(workflowText, dir) {
  const lines = workflowText.split("\n");
  const strip = (value) => value.replace(/^["\']|["\']$/g, "");
  const columnOf = (line) => line.length - line.trimStart().length;
  const steps = [];
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (line.trim() === "" || line.trimStart().startsWith("#")) continue;
    // A step can start with a "name:" key, or it can start with the "uses:"
    // key when it names no step name. The reader reads both forms.
    const uses = /^-?\s*uses:\s*(\S+)/.exec(line.trimStart());
    if (!uses || !uses[1].startsWith("docker/build-push-action@")) continue;
    const step = { file: null, context: null };
    steps.push(step);
    const column = columnOf(line);
    // The keys of one step sit deeper in the file than the uses key. A line at
    // the same depth or shallower ends the step, so the step holds its own keys
    // only. A sequence item, a line that starts with "- ", is a nested list at
    // the same block level, so it does not end the step. The reader keeps the
    // value of the first "file:" key of the step.
    for (const follow of lines.slice(index + 1)) {
      if (follow.trim() === "" || follow.trimStart().startsWith("#")) continue;
      if (columnOf(follow) < column) break;
      if (columnOf(follow) === column && /^-\s/.test(follow.trimStart())) break;
      const key = /^([\w-]+):\s*(.*)$/.exec(follow.trimStart());
      if (key === null) continue;
      if (key[1] === "file" && step.file === null) step.file = strip(key[2]);
      if (key[1] === "context" && step.context === null)
        step.context = strip(key[2]);
    }
  }
  if (steps.length === 0) return null;
  return steps.map((step) => {
    // A step with no file key builds the default name in its own context.
    const context = step.context ?? dir;
    return step.file ?? `${context}/${DEFAULT_BUILD_FILE}`;
  });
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
    if (buildFiles.length > 1) continue;
    if (found === null) {
      problems.push(`${dir} holds no build file. Add one.`);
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
    const named = workflowBuildFiles(text, dir);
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
