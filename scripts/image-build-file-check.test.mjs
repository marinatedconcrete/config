import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_BUILD_FILE,
  buildFilesIn,
  checkImageBuildFiles,
  imageDirs,
  tableRows,
  workflowBuildFiles,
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

const BUILD_STEP = (file, context = "images/alpha") =>
  [
    "      - name: Build Image",
    "        uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc # v7.4.0",
    "        with:",
    `          context: ${context}`,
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
        ".github/workflows/image-beta.yml": WORKFLOW(
          BUILD_STEP(null, "images/beta"),
        ),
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
  assert.equal(problems.length, 1);
  assert.match(problems[0], /holds 2 build files/);
});

test("a directory that holds no build file fails", () => {
  const withoutBuild = FILES.filter(
    (file) => file !== "images/beta/Dockerfile",
  );
  const problems = run({
    files: withoutBuild,
    workflows: {
      ".github/workflows/image-beta.yml": WORKFLOW(
        BUILD_STEP("images/beta/init.sh", "images/beta"),
      ),
    },
  });
  assert.ok(
    problems.some((problem) =>
      /images\/beta holds no build file/.test(problem),
    ),
  );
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

test("buildFilesIn keeps only the two exact build file names", () => {
  const stray = [
    ...FILES,
    "images/alpha/Containerfile.bak",
    "images/alpha/dockerfile-notes.txt",
    "images/alpha/myerfile.orig",
  ];
  assert.deepEqual(buildFilesIn(stray, "images/alpha"), [
    "images/alpha/Containerfile",
  ]);
});

test("workflowBuildFiles reads each build step with its own keys", () => {
  const text = [
    ...BUILD_STEP("images/e2fsprogs/Containerfile", "images/e2fsprogs"),
    ...BUILD_STEP(null, "images/e2fsprogs"),
  ].join("\n");
  assert.deepEqual(workflowBuildFiles(text, "images/e2fsprogs"), [
    "images/e2fsprogs/Containerfile",
    `images/e2fsprogs/${DEFAULT_BUILD_FILE}`,
  ]);
});

test("a step keeps its own file key when the next step names one", () => {
  // The two-step form with the default first and an explicit Containerfile
  // second. The reader must not carry the second file value into the first
  // step, and it must resolve each default against its own context.
  const text = [
    ...BUILD_STEP(null, "images/alpha"),
    ...BUILD_STEP("images/beta/Containerfile", "images/beta"),
  ].join("\n");
  assert.deepEqual(workflowBuildFiles(text, "images/alpha"), [
    "images/alpha/Dockerfile",
    "images/beta/Containerfile",
  ]);
});

test("a step with no context key resolves its default against the directory", () => {
  const text = [
    "      - name: Build Image",
    "        uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc # v7.4.0",
    "        with:",
    "          push: false",
  ].join("\n");
  assert.deepEqual(workflowBuildFiles(text, "images/alpha"), [
    `images/alpha/${DEFAULT_BUILD_FILE}`,
  ]);
});

test("an unnamed step holds its own stale file path", () => {
  // A valid build step can start with the uses key when it names no step name.
  // The named build after it sets a file key, and the unnamed build keeps its
  // own stale path. The named build must not hide the unnamed one.
  const text = [
    "      - uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc # v7.4.0",
    "        with:",
    "          context: images/alpha",
    "          file: images/alpha/Gonefile",
    "      - name: Build Image",
    "        uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc # v7.4.0",
    "        with:",
    "          context: images/alpha",
    "          file: images/alpha/Containerfile",
  ].join("\n");
  assert.deepEqual(workflowBuildFiles(text, "images/alpha"), [
    "images/alpha/Gonefile",
    "images/alpha/Containerfile",
  ]);
});

test("imageDirs reads one entry per directory", () => {
  assert.deepEqual(imageDirs(FILES), ["alpha", "beta"]);
});

test("a workflow that builds a different name in a tracked directory fails", () => {
  // The directory holds one tracked build file. The workflow names another
  // path that the repository also tracks, so the mismatch branch runs.
  const files = [...FILES, "images/beta/build_files/Containerfile"];
  const problems = run({
    files,
    workflows: {
      ".github/workflows/image-beta.yml": WORKFLOW(
        BUILD_STEP("images/beta/build_files/Containerfile", "images/beta"),
      ),
    },
  });
  assert.equal(problems.length, 1);
  assert.match(
    problems[0],
    /image-beta\.yml builds images\/beta\/build_files\/Containerfile, but images\/beta holds Dockerfile/,
  );
});

test("a heading with no rows fails the reader", () => {
  assert.deepEqual(run({ qaMarkdown: "## Scope\n\n" }), [
    'the table under "## Scope" has no rows.',
  ]);
});
