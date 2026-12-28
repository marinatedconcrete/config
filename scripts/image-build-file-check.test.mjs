import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_BUILD_FILE,
  buildFilesIn,
  checkImageBuildFiles,
  imageDirs,
  tableRows,
  workflowBuildFile,
} from "./image-build-file-check.mjs";

const QA_TABLE = [
  "## Scope",
  "",
  "| Image | Build file | Version source |",
  "| ----- | ---------- | -------------- |",
  "| `alpha` | `Containerfile` | release-please |",
  "| `beta` | `Dockerfile` | CalVer |",
  "",
].join("\n");

const WORKFLOW = (lines) => lines.join("\n");

const BUILD_STEP = (file) =>
  [
    "      - name: Build Image",
    "        uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc # v7.4.0",
    "        with:",
    "          context: images/alpha",
    file === null ? null : `          file: ${file}`,
    "          push: false",
    "      - name: Smoke Test Image",
    "        run: true",
  ].filter((line) => line !== null);

const FILES = [
  "images/alpha/Containerfile",
  "images/alpha/build_files/install.sh",
  "images/beta/Dockerfile",
  "images/beta/root/init.sh",
  ".github/workflows/image-alpha.yml",
  ".github/workflows/image-beta.yml",
];

function run({ files = FILES, qaMarkdown = QA_TABLE, workflows = {} } = {}) {
  return checkImageBuildFiles({
    files,
    qaMarkdown,
    readWorkflow: (path) => {
      if (Object.hasOwn(workflows, path)) return workflows[path];
      const image = path
        .replace(/^\.github\/workflows\/image-/, "")
        .replace(/\.yml$/, "");
      if (!files.some((file) => file.startsWith(`images/${image}/`)))
        throw new Error(`no ${path}`);
      return WORKFLOW(
        BUILD_STEP(
          `images/${image}/${buildFilesIn(files, `images/${image}`)[0]?.split("/").pop() ?? DEFAULT_BUILD_FILE}`,
        ),
      );
    },
  });
}

test("the table and the workflows agree with the directories", () => {
  assert.deepEqual(
    run({
      workflows: {
        ".github/workflows/image-alpha.yml": WORKFLOW(
          BUILD_STEP("images/alpha/Containerfile"),
        ),
        ".github/workflows/image-beta.yml": WORKFLOW(BUILD_STEP(null)),
      },
    }),
    [],
  );
});

test("a workflow that names a file the repository does not track fails", () => {
  const problems = run({
    workflows: {
      ".github/workflows/image-alpha.yml": WORKFLOW(
        BUILD_STEP("images/alpha/Dockerfile"),
      ),
    },
  });
  assert.equal(problems.length, 1);
  assert.match(
    problems[0],
    /image-alpha\.yml builds images\/alpha\/Dockerfile/,
  );
  assert.match(problems[0], /does not track/);
});

test("a stale build file name in the table fails", () => {
  const stale = QA_TABLE.replace("`Containerfile`", "`Dockerfile`");
  const problems = run({
    qaMarkdown: stale,
    workflows: {
      ".github/workflows/image-alpha.yml": WORKFLOW(
        BUILD_STEP("images/alpha/Containerfile"),
      ),
    },
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /states "Dockerfile" as the build file of alpha/);
});

test("a directory with no row in the table fails", () => {
  const withoutRow = QA_TABLE.replace(
    "| `beta` | `Dockerfile` | CalVer |\n",
    "",
  );
  const problems = run({ qaMarkdown: withoutRow });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /the table has no row for beta/);
});

test("a row for a directory that no file holds fails", () => {
  const problems = run({
    files: FILES.filter((file) => !file.startsWith("images/beta/")),
  });
  assert.ok(
    problems.some((problem) =>
      /the table names "beta", but images\/beta does not hold any file/.test(
        problem,
      ),
    ),
  );
});

test("a workflow with no build step fails", () => {
  const problems = run({
    workflows: {
      ".github/workflows/image-beta.yml": WORKFLOW(["jobs:", "  build:", []]),
    },
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /has no docker\/build-push-action step/);
});

test("a workflow that is missing fails", () => {
  const problems = checkImageBuildFiles({
    files: FILES.filter((file) => file !== ".github/workflows/image-beta.yml"),
    qaMarkdown: QA_TABLE,
    readWorkflow: (path) => {
      if (path === ".github/workflows/image-beta.yml")
        throw new Error(`no ${path}`);
      return WORKFLOW(BUILD_STEP("images/alpha/Containerfile"));
    },
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /image-beta\.yml does not exist/);
});

test("two build files in one directory fail", () => {
  const files = [...FILES, "images/beta/Containerfile"];
  const problems = run({
    files,
    workflows: {
      ".github/workflows/image-beta.yml": WORKFLOW(
        BUILD_STEP("images/beta/Containerfile"),
      ),
    },
  });
  assert.ok(problems.some((problem) => /holds 2 build files/.test(problem)));
});

test("a table without the build file column fails the reader", () => {
  assert.throws(
    () =>
      tableRows(
        [
          "## Scope",
          "",
          "| Image | Version |",
          "| --- | --- |",
          "| `alpha` | x |",
        ].join("\n"),
      ),
    /no Image or Build file column/,
  );
});

test("the reader reports a page without the heading", () => {
  assert.deepEqual(run({ qaMarkdown: "# QA\n" }), [
    'docs/qa/images.md has no "## Scope" heading.',
  ]);
});

test("buildFilesIn reads the top level of one directory only", () => {
  assert.deepEqual(buildFilesIn(FILES, "images/alpha"), [
    "images/alpha/Containerfile",
  ]);
  assert.deepEqual(buildFilesIn(FILES, "images/beta"), [
    "images/beta/Dockerfile",
  ]);
  assert.deepEqual(
    buildFilesIn([...FILES, "images/beta/root/Containerfile"], "images/beta"),
    ["images/beta/Dockerfile"],
  );
});

test("workflowBuildFile reads each build step of a workflow", () => {
  const text = [
    ...BUILD_STEP("images/e2fsprogs/Containerfile"),
    ...BUILD_STEP(null),
  ].join("\n");
  assert.deepEqual(workflowBuildFile(text, "images/e2fsprogs"), [
    "images/e2fsprogs/Containerfile",
    `images/e2fsprogs/${DEFAULT_BUILD_FILE}`,
  ]);
});

test("imageDirs reads one entry per directory", () => {
  assert.deepEqual(imageDirs(FILES), ["alpha", "beta"]);
});
