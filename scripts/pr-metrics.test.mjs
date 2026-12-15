import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ADOPTED_LABEL,
  DEFAULT_WINDOW_DAYS,
  EXCLUDED_AUTHOR,
  HIVE_PR_LABELS,
  listPullRequests,
  main,
  parseArgs,
  renderSummary,
  summarize,
} from "./pr-metrics.mjs";

const now = new Date("2026-06-30T00:00:00Z");
const pr = (state, closedAt, ...labels) => ({
  state,
  closedAt,
  labels: labels.map((name) => ({ name })),
});
const hive = (state, closedAt) => pr(state, closedAt, HIVE_PR_LABELS[0], "bug");

test("no matching pull requests gives zero counts and no rate", () => {
  const result = summarize(
    [pr("MERGED", "2026-06-29T00:00:00Z", "author/human"), pr("OPEN", null)],
    { now, windowDays: 30 },
  );
  for (const counts of [result.allTime, result.window]) {
    assert.deepEqual(counts, {
      merged: 0,
      closedUnmerged: 0,
      open: 0,
      acceptanceRate: null,
    });
  }
  assert.match(renderSummary(result), /n\/a/);
});

test("counts merged, closed unmerged, and open for Hive pull requests only", () => {
  const { allTime } = summarize(
    [
      hive("MERGED", "2026-06-01T00:00:00Z"),
      hive("MERGED", "2026-01-01T00:00:00Z"),
      hive("MERGED", "2026-01-02T00:00:00Z"),
      hive("CLOSED", "2026-06-02T00:00:00Z"),
      hive("OPEN", null),
      pr("MERGED", "2026-06-01T00:00:00Z", "author/human"),
    ],
    { now, windowDays: 30 },
  );
  assert.deepEqual(allTime, {
    merged: 3,
    closedUnmerged: 1,
    open: 1,
    acceptanceRate: 0.75,
  });
});

test("the window counts pull requests closed inside it and every open one", () => {
  const { window } = summarize(
    [
      hive("MERGED", "2026-06-20T00:00:00Z"),
      hive("CLOSED", "2026-06-25T00:00:00Z"),
      hive("MERGED", "2026-01-01T00:00:00Z"),
      hive("OPEN", null),
    ],
    { now, windowDays: 30 },
  );
  assert.deepEqual(window, {
    merged: 1,
    closedUnmerged: 1,
    open: 1,
    acceptanceRate: 0.5,
  });
});

test("only open pull requests gives no rate and no divide by zero", () => {
  const { allTime } = summarize([hive("OPEN", null)], { now, windowDays: 30 });
  assert.deepEqual(allTime, {
    merged: 0,
    closedUnmerged: 0,
    open: 1,
    acceptanceRate: null,
  });
});

test("the summary table shows the rate as a percentage", () => {
  const markdown = renderSummary(
    summarize(
      [
        hive("MERGED", "2026-06-24T00:00:00Z"),
        hive("CLOSED", "2026-06-25T00:00:00Z"),
        hive("MERGED", "2026-06-26T00:00:00Z"),
      ],
      { now, windowDays: 7 },
    ),
  );
  assert.match(markdown, /\| All time \| 2 \| 1 \| 0 \| 66\.7% \|/);
  assert.match(markdown, /\| Last 7 days \| 2 \| 1 \| 0 \| 66\.7% \|/);
});

test("ignores pull requests from the release app even with the Hive label", () => {
  const { allTime } = summarize(
    [
      {
        ...hive("MERGED", "2026-06-01T00:00:00Z"),
        author: { login: EXCLUDED_AUTHOR },
      },
      { ...hive("OPEN", null), author: { login: EXCLUDED_AUTHOR } },
      {
        ...hive("MERGED", "2026-06-01T00:00:00Z"),
        author: { login: "app/other" },
      },
    ],
    { now, windowDays: 30 },
  );
  assert.deepEqual(allTime, {
    merged: 1,
    closedUnmerged: 0,
    open: 0,
    acceptanceRate: 1,
  });
});

test("summarize uses a replacement label list and drops the default labels", () => {
  const pullRequests = [
    pr("CLOSED", "2026-06-01T00:00:00Z", HIVE_PR_LABELS[0]),
    pr("MERGED", "2026-06-01T00:00:00Z", "author/other"),
  ];
  const replaced = summarize(pullRequests, {
    now,
    windowDays: 30,
    labels: ["author/other"],
  });
  assert.equal(replaced.allTime.merged, 1);
  assert.equal(replaced.allTime.closedUnmerged, 0);
  assert.match(
    renderSummary(replaced, ["author/other"]),
    /Pull requests with one of these labels: `author\/other`\./,
  );
  const defaults = summarize(pullRequests, { now, windowDays: 30 });
  assert.equal(defaults.allTime.merged, 0);
  assert.equal(defaults.allTime.closedUnmerged, 1);
  assert.match(renderSummary(defaults), /`author\/hive`, `author\/clanker`/);
});

test("counts both Hive labels", () => {
  const { allTime } = summarize(
    HIVE_PR_LABELS.map((label) => pr("MERGED", "2026-06-01T00:00:00Z", label)),
    { now, windowDays: 30 },
  );
  assert.equal(allTime.merged, 2);
});

test("ignores Hive pull requests that Hive adopted from a person", () => {
  const { allTime } = summarize(
    [
      pr("MERGED", "2026-06-01T00:00:00Z", HIVE_PR_LABELS[0], ADOPTED_LABEL),
      pr("MERGED", "2026-06-01T00:00:00Z", HIVE_PR_LABELS[1]),
    ],
    { now, windowDays: 30 },
  );
  assert.equal(allTime.merged, 1);
});

const modulePath = fileURLToPath(new URL("./pr-metrics.mjs", import.meta.url));

function tempDir(prefix) {
  return mkdtempSync(path.join(os.tmpdir(), prefix));
}

// A runner for gh that returns the pull requests and records its arguments.
function fakeRunner(pullRequests, record) {
  return async (command, args) => {
    if (record) record.push({ command, args });
    return { stdout: JSON.stringify(pullRequests), stderr: "" };
  };
}

test("parseArgs gives the default window and no summary file for an empty list", () => {
  assert.deepEqual(parseArgs([]), {
    windowDays: DEFAULT_WINDOW_DAYS,
    summaryFile: undefined,
  });
});

// Each option alone, with the other one at its default. The test below reads
// both options in one argument list.
test("parseArgs reads the window as a number and the summary file on its own", () => {
  assert.deepEqual(parseArgs(["--window-days", "7"]), {
    windowDays: 7,
    summaryFile: undefined,
  });
  assert.deepEqual(parseArgs(["--summary-file", "/tmp/summary.md"]), {
    windowDays: DEFAULT_WINDOW_DAYS,
    summaryFile: "/tmp/summary.md",
  });
});

test("parseArgs reads the window and the summary file in any order", () => {
  assert.deepEqual(
    parseArgs(["--window-days", "7", "--summary-file", "/s.md"]),
    {
      windowDays: 7,
      summaryFile: "/s.md",
    },
  );
  assert.deepEqual(
    parseArgs(["--summary-file", "/s.md", "--window-days", "1"]),
    {
      windowDays: 1,
      summaryFile: "/s.md",
    },
  );
});

test("parseArgs rejects an unknown argument and names it", () => {
  assert.throws(() => parseArgs(["--days", "7"]), /Unknown argument: --days/);
  assert.throws(() => parseArgs(["--window-days", "7", "x"]), {
    message: /Unknown argument: x/,
  });
});

test("parseArgs rejects a window that is not a positive number", () => {
  for (const value of ["0", "-1", "abc", ""]) {
    assert.throws(
      () => parseArgs(["--window-days", value]),
      /--window-days must be a positive number/,
      value,
    );
  }
  assert.throws(
    () => parseArgs(["--window-days"]),
    /--window-days must be a positive number/,
  );
});

test("listPullRequests asks gh for every pull request and reads the JSON", async () => {
  const record = [];
  const pullRequests = await listPullRequests(
    fakeRunner(
      [pr("MERGED", "2026-06-01T00:00:00Z", HIVE_PR_LABELS[0])],
      record,
    ),
  );
  assert.deepEqual(pullRequests, [
    pr("MERGED", "2026-06-01T00:00:00Z", HIVE_PR_LABELS[0]),
  ]);
  assert.deepEqual(record, [
    {
      command: "gh",
      args: [
        "pr",
        "list",
        "--state",
        "all",
        "--limit",
        "10000",
        "--json",
        "state,closedAt,labels,author",
      ],
    },
  ]);
});

test("listPullRequests lets a gh error reach the caller", async () => {
  const runner = async () => {
    throw new Error("gh: not found");
  };
  await assert.rejects(listPullRequests(runner), /gh: not found/);
});

test("main prints the summary and does not write a file without --summary-file", async () => {
  const logged = [];
  const written = [];
  await main({
    argv: ["--window-days", "7"],
    now,
    runner: fakeRunner([
      pr("MERGED", "2026-06-01T00:00:00Z", HIVE_PR_LABELS[0]),
    ]),
    log: (text) => logged.push(text),
    write: async (...args) => written.push(args),
  });
  assert.equal(logged.length, 1);
  assert.match(logged[0], /^\| All time \| 1 \| 0 \| 0 \| 100\.0% \|/m);
  assert.deepEqual(written, []);
});

test("main prints the summary before the summary file write fails", async () => {
  const logged = [];
  const written = [];
  await assert.rejects(
    main({
      argv: ["--summary-file", "/missing/s.md"],
      now,
      runner: fakeRunner([]),
      log: (text) => logged.push(text),
      write: async (...args) => {
        written.push(args);
        throw Object.assign(new Error("ENOENT: no such file"), {
          code: "ENOENT",
        });
      },
    }),
    /ENOENT/,
  );
  assert.deepEqual(written, [["/missing/s.md", logged[0]]]);
  assert.match(logged[0], /^## Hive pull request acceptance/);
});

test("main appends the same summary that it prints when --summary-file is given", async () => {
  const logged = [];
  const written = [];
  await main({
    argv: ["--summary-file", "/s.md"],
    now,
    runner: fakeRunner([]),
    log: (text) => logged.push(text),
    write: async (...args) => written.push(args),
  });
  assert.equal(logged.length, 1);
  assert.deepEqual(written, [["/s.md", logged[0]]]);
});

test("the script writes the summary file and exits 0", () => {
  const dir = tempDir("pr-metrics-");
  try {
    const stub = path.join(dir, "stub");
    mkdirSync(stub, { recursive: true });
    const gh = path.join(stub, "gh");
    // The stub reads the fixture path from PR_METRICS_FIXTURE, so no path
    // goes into the Bash source. A path inside double quotes would still
    // expand "$" and other characters.
    writeFileSync(gh, `#!/bin/bash\ncat -- "$PR_METRICS_FIXTURE"\n`);
    // execFile runs the stub only when the file is executable.
    chmodSync(gh, 0o755);
    const fixture = path.join(dir, "prs.json");
    writeFileSync(
      fixture,
      JSON.stringify([pr("MERGED", "2026-06-01T00:00:00Z", HIVE_PR_LABELS[0])]),
    );
    const summary = path.join(dir, "summary.md");
    const result = spawnSync(
      process.execPath,
      [modulePath, "--window-days", "7", "--summary-file", summary],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${stub}:${process.env.PATH}`,
          PR_METRICS_FIXTURE: fixture,
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^\| All time \| 1 \| 0 \| 0 \| 100\.0% \|/m);
    assert.equal(readFileSync(summary, "utf8"), `${result.stdout.trimEnd()}\n`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the script exits 1 and names a bad argument", () => {
  const result = spawnSync(process.execPath, [modulePath, "--days", "7"], {
    encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unknown argument: --days/);
});
