import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  accessSync,
  chmodSync,
  constants,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FILES_JQ,
  PULL_JQ,
  checkPolicy,
  classify,
  escapeCommand,
  isOwned,
  labelPullRequest,
  main,
  matches,
  parsePolicy,
  planLabels,
} from "./path-policy.mjs";

const policy = parsePolicy(
  JSON.stringify({
    rules: [
      { tier: "high", area: "area/ci", paths: [".github/workflows/**"] },
      {
        tier: "medium",
        area: "area/kustomization",
        paths: ["kustomization/**"],
      },
      { tier: "low", area: "area/docs", paths: ["docs/**", "*.md"] },
    ],
  }),
);

test("a double star matches nested paths and names that start with a dot", () => {
  assert.equal(matches("kustomization/a/b/c.yml", "kustomization/**"), true);
  assert.equal(matches("ansible/.config/lint.yml", "ansible/**"), true);
  assert.equal(
    matches(".github/release/.gitignore", ".github/release/**"),
    true,
  );
});

test("a single star stops at a slash and a dot is not a wildcard", () => {
  assert.equal(matches("README.md", "*.md"), true);
  assert.equal(matches("docs/README.md", "*.md"), false);
  assert.equal(matches("README-md", "*.md"), false);
  assert.equal(
    matches(
      ".github/workflows/release-a.yml",
      ".github/workflows/release-*.yml",
    ),
    true,
  );
});

test("a glob matches the whole path, not a part of it", () => {
  assert.equal(matches("x/docs/a.md", "docs/**"), false);
  assert.equal(matches("docs", "docs/**"), false);
});

test("a double star between slashes matches zero or more directories", () => {
  assert.equal(matches("a/b", "a/**/b"), true);
  assert.equal(matches("a/x/y/b", "a/**/b"), true);
  assert.equal(matches("README.md", "**/*.md"), true);
  assert.equal(matches("docs/x.md", "**/*.md"), true);
  assert.equal(matches("ab", "a/**/b"), false);
  assert.equal(matches("a/xb", "a/**/b"), false);
  assert.equal(matches("xb", "**/b"), false);
  assert.equal(matches("b", "**/b"), true);
});

test("a glob keeps its end anchor and treats other characters as text", () => {
  assert.equal(matches("docs/a", "docs/**x"), false);
  assert.equal(matches("docs/ax", "docs/**x"), true);
  assert.equal(matches("a(b)+c|d[e]{f}?.md", "a(b)+c|d[e]{f}?.md"), true);
  assert.equal(matches("ab", "a(b)"), false);
  assert.equal(matches("ab.md", "a?.md"), false);
  assert.equal(matches("a.mdx", "*.md"), false);
  assert.equal(matches("a.md.bak", "*.md"), false);
});

test("a change gets the area of each rule and the highest tier", () => {
  assert.deepEqual(
    classify(policy, ["docs/a.md", ".github/workflows/ci.yml"]),
    { areas: ["area/ci", "area/docs"], tier: "high", unmatched: [] },
  );
  assert.deepEqual(classify(policy, ["README.md"]), {
    areas: ["area/docs"],
    tier: "low",
    unmatched: [],
  });
});

test("the highest tier wins when the high file comes first", () => {
  assert.equal(
    classify(policy, [".github/workflows/ci.yml", "docs/a.md"]).tier,
    "high",
  );
});

test("a file that no rule covers is reported and counts as the highest tier", () => {
  assert.deepEqual(classify(policy, ["mystery.bin"]), {
    areas: [],
    tier: "high",
    unmatched: ["mystery.bin"],
  });
  assert.equal(classify(policy, ["docs/a.md", "mystery.bin"]).tier, "high");
});

test("an empty list of files has no tier", () => {
  assert.deepEqual(classify(policy, []), {
    areas: [],
    tier: null,
    unmatched: [],
  });
});

test("two rules that match one file give the higher tier", () => {
  const both = parsePolicy(
    JSON.stringify({
      rules: [
        { tier: "low", area: "area/docs", paths: ["a/**"] },
        { tier: "high", area: "area/ci", paths: ["a/b.yml"] },
      ],
    }),
  );
  assert.equal(classify(both, ["a/b.yml"]).tier, "high");
});

test("the plan adds missing labels and removes only the area and risk labels", () => {
  const plan = planLabels(
    policy,
    ["docs/a.md"],
    ["area/ci", "risk/high", "stage/050-review-pending", "bug"],
  );
  assert.deepEqual(plan, {
    add: ["area/docs", "risk/low"],
    remove: ["area/ci", "risk/high"],
  });
});

test("the plan removes an area label that the policy no longer names", () => {
  assert.deepEqual(
    planLabels(
      policy,
      ["docs/a.md"],
      ["area/old-name", "area/docs", "risk/low"],
    ),
    { add: [], remove: ["area/old-name"] },
  );
});

test("the plan compares label names without case", () => {
  assert.deepEqual(
    planLabels(policy, ["docs/a.md"], ["Area/Docs", "risk/LOW", "Risk/High"]),
    { add: [], remove: ["Risk/High"] },
  );
});

test("the plan keeps a label that is still right", () => {
  assert.deepEqual(
    planLabels(policy, ["docs/a.md"], ["area/docs", "risk/low"]),
    {
      add: [],
      remove: [],
    },
  );
});

test("an empty pull request loses its owned labels and gains none", () => {
  assert.deepEqual(planLabels(policy, [], ["area/ci", "risk/high", "bug"]), {
    add: [],
    remove: ["area/ci", "risk/high"],
  });
});

test("a label is owned when it starts with area/ or risk/", () => {
  assert.equal(isOwned("area/anything"), true);
  assert.equal(isOwned("Risk/High"), true);
  for (const label of [
    "stage/060-reviewed",
    "role/trusted",
    "bug",
    "areas/x",
  ]) {
    assert.equal(isOwned(label), false);
  }
});

const rule = { tier: "low", area: "area/docs", paths: ["docs/**"] };
for (const [name, change, message] of [
  ["no rules", { rules: [] }, /non-empty list/],
  [
    "a bad tier",
    { rules: [{ ...rule, tier: "urgent" }] },
    /tier must be one of/,
  ],
  [
    "an area with no prefix",
    { rules: [{ ...rule, area: "docs" }] },
    /area must be lower case and start with/,
  ],
  [
    "an area that is only the prefix",
    { rules: [{ ...rule, area: "area/" }] },
    /area must be lower case and start with/,
  ],
  [
    "a role label as an area",
    { rules: [{ ...rule, area: "role/trusted" }] },
    /area must be lower case and start with/,
  ],
  [
    "an area with capital letters",
    { rules: [{ ...rule, area: "area/Docs" }] },
    /lower case/,
  ],
  ["no paths", { rules: [{ ...rule, paths: [] }] }, /paths must be/],
  ["an empty glob", { rules: [{ ...rule, paths: [""] }] }, /paths must be/],
  [
    "a glob that is not text",
    { rules: [{ ...rule, paths: [1] }] },
    /paths must be/,
  ],
]) {
  test(`the policy parser rejects ${name}`, () => {
    assert.throws(() => parsePolicy(JSON.stringify(change)), message);
  });
}

test("the check reports an uncovered file and a glob that matches nothing", () => {
  const errors = checkPolicy(policy, ["docs/a.md", "mystery.bin"]);
  assert.equal(
    errors.some((e) => e.includes('"mystery.bin"')),
    true,
  );
  assert.equal(
    errors.some((e) => e.includes('"kustomization/**"')),
    true,
  );
  assert.equal(
    errors.some((e) => e.includes('"docs/**"')),
    false,
  );
});

test("a workflow command escape covers the percent sign and the line breaks", () => {
  assert.equal(escapeCommand("a%b\r\nc"), "a%25b%0D%0Ac");
});

function fakeGh({
  files,
  labels,
  repoLabels,
  changed = files.length,
  heads = "h1",
  bases = "b1",
}) {
  const counts = [changed].flat();
  const headList = [heads].flat();
  const baseList = [bases].flat();
  const next = (list) => (list.length > 1 ? list.shift() : list[0]);
  const calls = [];
  const state = { labels: [...labels], repoLabels: [...repoLabels] };
  const run = async (args) => {
    calls.push(args);
    const route = args.find((arg) => arg.startsWith("repos/")) ?? "";
    if (args.includes("-X")) return "";
    if (route.endsWith("/pulls/7"))
      return `${next(counts)}\t${next(headList)}\t${next(baseList)}\n`;
    assert.ok(args.includes("--paginate"), `no --paginate in ${route}`);
    assert.ok(route.includes("per_page=100"), `no per_page in ${route}`);
    if (route.includes("/pulls/7/files")) {
      assert.equal(args.at(-1), FILES_JQ);
      return (
        files.map((file) => JSON.stringify([file].flat())).join("\n") + "\n"
      );
    }
    if (route.includes("/issues/7/labels"))
      return state.labels.join("\n") + "\n";
    return state.repoLabels.join("\n") + "\n";
  };
  return { run, calls, state };
}

const writesOf = (calls) => calls.filter((args) => args.includes("-X"));

test("labeling adds with one POST and deletes with an encoded name, and creates no label", async () => {
  const { run, calls } = fakeGh({
    files: ["docs/a.md"],
    labels: ["area/ci", "role/trusted"],
    repoLabels: [],
  });
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run,
  });
  assert.deepEqual(result.add, ["area/docs", "risk/low"]);
  assert.deepEqual(result.remove, ["area/ci"]);
  assert.deepEqual(writesOf(calls), [
    [
      "api",
      "-X",
      "POST",
      "repos/o/r/issues/7/labels",
      "-f",
      "labels[]=area/docs",
      "-f",
      "labels[]=risk/low",
    ],
    ["api", "-X", "DELETE", "repos/o/r/issues/7/labels/area%2Fci"],
  ]);
  assert.equal(
    calls.some((args) =>
      args.some(
        (arg) =>
          arg === "repos/o/r/labels" || arg.startsWith("repos/o/r/labels?"),
      ),
    ),
    false,
  );
});

test("labeling a pull request that is already right makes no write", async () => {
  const { run, calls } = fakeGh({
    files: ["docs/a.md"],
    labels: ["area/docs", "risk/low", "stage/060-reviewed"],
    repoLabels: [],
  });
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run,
  });
  assert.deepEqual([result.add, result.remove], [[], []]);
  assert.deepEqual(writesOf(calls), []);
});

// A real gh error holds the JSON body in stdout and a short text in stderr.
const ghError = () =>
  Object.assign(new Error("Command failed: gh api"), {
    stdout:
      '{"message":"Validation Failed","errors":[{"code":"already_exists"}]}',
    stderr: "gh: Validation Failed (HTTP 422)",
  });

test("labeling goes on when a person removed the label before the delete", async () => {
  const fake = fakeGh({
    files: ["docs/a.md"],
    labels: ["area/ci", "area/docs", "risk/low"],
    repoLabels: [],
  });
  const run = async (args) => {
    if (args.at(2) === "DELETE") {
      fake.state.labels = fake.state.labels.filter((l) => l !== "area/ci");
      throw ghError();
    }
    return fake.run(args);
  };
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run,
  });
  assert.deepEqual(result.remove, ["area/ci"]);
});

test("labeling stops when a delete fails and the label is still on the pull request", async () => {
  const fake = fakeGh({
    files: ["docs/a.md"],
    labels: ["area/ci", "area/docs", "risk/low"],
    repoLabels: [],
  });
  const run = async (args) => {
    if (args.at(2) === "DELETE") throw ghError();
    return fake.run(args);
  };
  await assert.rejects(
    labelPullRequest({ repo: "o/r", number: "7", policy, run }),
    /Command failed/,
  );
});

test("labeling sets the highest risk label and stops when the pull request has more than 3000 files", async () => {
  const { run, calls } = fakeGh({
    files: ["docs/a.md"],
    labels: ["risk/low", "area/docs", "stage/060-reviewed"],
    repoLabels: ["risk/high"],
    changed: 3001,
  });
  await assert.rejects(
    labelPullRequest({ repo: "o/r", number: "7", policy, run }),
    /3001.*risk\/high/,
  );
  assert.deepEqual(writesOf(calls), [
    [
      "api",
      "-X",
      "POST",
      "repos/o/r/issues/7/labels",
      "-f",
      "labels[]=risk/high",
    ],
    ["api", "-X", "DELETE", "repos/o/r/issues/7/labels/risk%2Flow"],
  ]);
});

for (const [name, text] of [
  ["an empty answer", ""],
  ["null", "null\th\tb\n"],
  ["a fraction", "3000.5\th\tb\n"],
  ["a negative number", "-1\th\tb\n"],
]) {
  test(`labeling stops when the count of changed files is ${name}`, async () => {
    const fake = fakeGh({ files: ["docs/a.md"], labels: [], repoLabels: [] });
    const run = async (args) =>
      args.some((a) => a.endsWith("/pulls/7")) ? text : fake.run(args);
    await assert.rejects(
      labelPullRequest({ repo: "o/r", number: "7", policy, run }),
      /no count of changed files/,
    );
    assert.deepEqual(writesOf(fake.calls), []);
  });
}

test("a list shorter than the count cannot lower the risk label", async () => {
  const { run, calls } = fakeGh({
    files: ["docs/a.md"],
    changed: 2,
    labels: ["risk/high", "area/ci"],
    repoLabels: [],
  });
  await assert.rejects(
    labelPullRequest({ repo: "o/r", number: "7", policy, run }),
    /did not agree after 3 reads. No label changed/,
  );
  assert.deepEqual(writesOf(calls), []);
});

test("a count that changes during the read is read again", async () => {
  const { run, calls } = fakeGh({
    files: ["docs/a.md"],
    changed: [2, 2, 1, 1],
    labels: [],
    repoLabels: [],
  });
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run,
  });
  assert.deepEqual(result.add, ["area/docs", "risk/low"]);
  assert.equal(
    calls.filter((args) => args.some((a) => a.includes("/files"))).length,
    2,
  );
});

test("a count that differs after the list stops the run", async () => {
  const { run, calls } = fakeGh({
    files: ["docs/a.md"],
    changed: [1, 2, 1, 2, 1, 2],
    labels: ["risk/high"],
    repoLabels: [],
  });
  await assert.rejects(
    labelPullRequest({ repo: "o/r", number: "7", policy, run }),
    /did not agree/,
  );
  assert.deepEqual(writesOf(calls), []);
});

test("a file renamed out of a high path keeps the high tier", async () => {
  const { run } = fakeGh({
    files: [["docs/x.md", ".github/workflows/x.yml"]],
    labels: [],
    repoLabels: [],
  });
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run,
  });
  assert.deepEqual(result.add, ["area/ci", "area/docs", "risk/high"]);
});

test("a head change that keeps the count the same stops the run with no write", async () => {
  const { run, calls } = fakeGh({
    files: ["docs/a.md"],
    heads: ["h1", "h2", "h1", "h2", "h1", "h2"],
    labels: ["risk/high"],
    repoLabels: [],
  });
  await assert.rejects(
    labelPullRequest({ repo: "o/r", number: "7", policy, run }),
    /did not agree/,
  );
  assert.deepEqual(writesOf(calls), []);
});

// The head of the pull request changes when the script reads the labels.
function headMovesDuringLabelRead(fake) {
  let moved = false;
  return async (args) => {
    const route = args.find((arg) => arg.startsWith("repos/")) ?? "";
    if (route.endsWith("/pulls/7") && moved) {
      const [count] = (await fake.run(args)).split("\t");
      return `${count}\th2\tb1\n`;
    }
    const out = await fake.run(args);
    if (route.includes("/issues/7/labels") && !args.includes("-X"))
      moved = true;
    return out;
  };
}

test("a head change during the label read leaves the labels as they are", async () => {
  const fake = fakeGh({
    files: ["docs/a.md"],
    labels: ["risk/high"],
    repoLabels: [],
  });
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run: headMovesDuringLabelRead(fake),
    headSha: "h1",
  });
  assert.match(result.skipped, /h2/);
  assert.deepEqual(writesOf(fake.calls), []);
});

test("a head change during the label read makes the run read again when no head is given", async () => {
  const fake = fakeGh({
    files: ["docs/a.md"],
    labels: ["risk/high"],
    repoLabels: [],
  });
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run: headMovesDuringLabelRead(fake),
  });
  assert.deepEqual(result.add, ["area/docs", "risk/low"]);
  assert.equal(
    fake.calls.filter((a) => a.some((x) => x.includes("/files"))).length,
    2,
  );
});

test("a head change during the label read of a large pull request leaves the labels", async () => {
  const fake = fakeGh({
    files: ["docs/a.md"],
    labels: ["risk/low"],
    repoLabels: [],
    changed: 3001,
  });
  const moved = headMovesDuringLabelRead(fake);
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run: moved,
    headSha: "h1",
  });
  assert.match(result.skipped, /h2/);
  assert.deepEqual(writesOf(fake.calls), []);
  const fake2 = fakeGh({
    files: ["docs/a.md"],
    labels: ["risk/low"],
    repoLabels: [],
    changed: 3001,
  });
  await assert.rejects(
    labelPullRequest({
      repo: "o/r",
      number: "7",
      policy,
      run: headMovesDuringLabelRead(fake2),
    }),
    /changed during the read/,
  );
  assert.deepEqual(writesOf(fake2.calls), []);
});

test("a base change that keeps the head and the count stops the run with no write", async () => {
  const { run, calls } = fakeGh({
    files: ["docs/a.md"],
    bases: ["b1", "b2", "b1", "b2", "b1", "b2"],
    labels: ["risk/high"],
    repoLabels: [],
  });
  await assert.rejects(
    labelPullRequest({ repo: "o/r", number: "7", policy, run }),
    /did not agree/,
  );
  assert.deepEqual(writesOf(calls), []);
});

test("a run for an old head skips the pull request before it reads the files", async () => {
  const { run, calls } = fakeGh({
    files: ["docs/a.md"],
    heads: "h2",
    labels: ["risk/high"],
    repoLabels: [],
  });
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run,
    headSha: "h1",
  });
  assert.match(result.skipped, /h2.*h1/);
  assert.deepEqual(writesOf(calls), []);
  assert.equal(
    calls.some((args) => args.some((a) => a.includes("/files"))),
    false,
  );
});

test("a push during the file list skips the run and leaves the labels", async () => {
  const { run, calls } = fakeGh({
    files: ["docs/a.md"],
    heads: ["h1", "h2"],
    labels: ["risk/high"],
    repoLabels: [],
  });
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run,
    headSha: "h1",
  });
  assert.match(result.skipped, /h2/);
  assert.deepEqual(writesOf(calls), []);
});

test("a run for the current head labels the pull request", async () => {
  const { run } = fakeGh({ files: ["docs/a.md"], labels: [], repoLabels: [] });
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run,
    headSha: "h1",
  });
  assert.equal(result.skipped, undefined);
  assert.deepEqual(result.add, ["area/docs", "risk/low"]);
});

test("a file name with a line feed stays one file", async () => {
  const { run } = fakeGh({
    files: ["docs/a\n.github/workflows/x.yml"],
    labels: [],
    repoLabels: [],
  });
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run,
  });
  assert.deepEqual(result.add, ["area/docs", "risk/low"]);
  assert.deepEqual(result.unmatched, []);
});

test("a double star matches a line feed", () => {
  assert.equal(matches("docs/a\nb", "docs/**"), true);
  assert.equal(matches("a\nb/c", "**/c"), true);
  assert.equal(matches("a\nb", "a*b"), true);
});

test("labeling accepts exactly 3000 files, and renames do not count twice", async () => {
  const { run } = fakeGh({
    files: Array.from({ length: 3000 }, (_, i) => [
      `docs/${i}.md`,
      `docs/old${i}.md`,
    ]),
    labels: [],
    repoLabels: [],
  });
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run,
  });
  assert.deepEqual(result.add, ["area/docs", "risk/low"]);
});

test("labeling reports a file that no rule covers", async () => {
  const { run } = fakeGh({
    files: ["docs/a.md", "mystery.bin"],
    labels: [],
    repoLabels: ["area/docs", "risk/high"],
  });
  const result = await labelPullRequest({
    repo: "o/r",
    number: "7",
    policy,
    run,
  });
  assert.deepEqual(result.unmatched, ["mystery.bin"]);
  assert.deepEqual(result.add, ["area/docs", "risk/high"]);
});

const jqAvailable = (() => {
  try {
    execFileSync("jq", ["--version"]);
    return true;
  } catch {
    return false;
  }
})();

test(
  "the file query lists a renamed file and its old name, and skips a null old name",
  { skip: !jqAvailable && "jq is not installed" },
  () => {
    const page = JSON.stringify([
      { filename: "a" },
      { filename: "b", previous_filename: "c" },
      { filename: "d\ne" },
    ]);
    const out = execFileSync("jq", ["-r", FILES_JQ], {
      input: page,
      encoding: "utf8",
    });
    assert.deepEqual(
      out
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line)),
      [["a"], ["b", "c"], ["d\ne"]],
    );
  },
);

const policyText = readFileSync(
  new URL("../.github/policies/paths.json", import.meta.url),
  "utf8",
);

function cli(argv, options = {}) {
  const out = { log: [], error: [] };
  const done = main(argv, {
    policyText,
    log: (m) => out.log.push(m),
    error: (m) => out.error.push(m),
    ...options,
  });
  return done.then((code) => ({ code, ...out }));
}

test("the check command exits with 1 when a file has no rule and 0 when all have one", async () => {
  const bad = await cli(["check"], {
    listFiles: async () => ["docs/a.md", "mystery.bin"],
  });
  assert.equal(bad.code, 1);
  assert.match(bad.error.join("\n"), /mystery\.bin/);
  const real = await cli(["check"], {
    listFiles: async () =>
      execFileSync("git", ["ls-files", "-z"], {
        cwd: new URL("..", import.meta.url),
        encoding: "utf8",
      })
        .split("\0")
        .filter(Boolean),
  });
  assert.deepEqual([real.code, real.error], [0, []]);
});

test("the label command rejects a bad number, a missing repository, and an unknown command", async () => {
  assert.equal(
    (await cli(["label", "7x"], { env: { GH_REPO: "o/r" } })).code,
    2,
  );
  assert.equal((await cli(["label"], { env: { GH_REPO: "o/r" } })).code, 2);
  const noRepo = await cli(["label", "7"], { env: {} });
  assert.equal(noRepo.code, 2);
  assert.match(noRepo.error.join(), /GH_REPO/);
  assert.equal((await cli(["other"])).code, 2);
});

test("the label command warns with an escaped message about a file with no rule", async () => {
  const fake = fakeGh({
    files: ["docs/a.md", "x%0A::error::y"],
    labels: [],
    repoLabels: ["area/docs", "risk/high"],
  });
  const result = await cli(["label", "7"], {
    env: { GH_REPO: "o/r" },
    run: fake.run,
  });
  assert.equal(result.code, 0);
  const warning = result.log.find((line) => line.startsWith("::warning::"));
  assert.match(warning, /x%250A::error::y/);
  assert.equal(warning.includes("\n"), false);
});

test("the label command reads HEAD_SHA and exits with 0 when the run is for an old head", async () => {
  const fake = fakeGh({
    files: ["docs/a.md"],
    heads: "h2",
    labels: [],
    repoLabels: [],
  });
  const result = await cli(["label", "7"], {
    env: { GH_REPO: "o/r", HEAD_SHA: "h1" },
    run: fake.run,
  });
  assert.equal(result.code, 0);
  assert.match(result.log.join("\n"), /Skipped: .*h2.*h1/);
  assert.deepEqual(writesOf(fake.calls), []);
});

test("the repository policy covers every tracked file and has no dead glob", () => {
  const real = parsePolicy(policyText);
  const tracked = execFileSync("git", ["ls-files", "-z"], {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);
  assert.deepEqual(checkPolicy(real, tracked), []);
});

// The entry block runs only when Node starts the file, so a test that calls
// main() would still pass if the block stopped calling it. Start the script as
// a child process. An unknown command and a label command without GH_REPO must
// both print their message on standard error and exit 2. Neither command reads
// the network or the file list.
const scriptPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "path-policy.mjs",
);

test("the command line rejects an unknown command with the usage line and exit 2", () => {
  const result = spawnSync(process.execPath, [scriptPath, "bogus"], {
    encoding: "utf8",
  });
  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stdout, "");
  assert.match(
    result.stderr,
    /^Usage: node scripts\/path-policy\.mjs check \| label PULL_REQUEST_NUMBER$/m,
  );
});

test("the command line stops the label command without GH_REPO and exits 2", () => {
  const env = { ...process.env };
  delete env.GH_REPO;
  const result = spawnSync(process.execPath, [scriptPath, "label", "7"], {
    encoding: "utf8",
    env,
  });
  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /^Set GH_REPO to owner\/name\.$/m);
});

// The default runners, ghRun and gitListFiles, read the network and the file
// list. The tests above give main() a fake runner and a fake file list, so a
// broken default runner stays unseen. These tests start the script as a child
// process with fake gh and git commands on PATH. The fake commands record their
// arguments. The fake git runs the real git, so the check sees every tracked
// file and the exit code shows the result of the real policy.
const stubGh = `#!/usr/bin/env bash
# The real command starts with "api", which proves the request can run. Record
# the whole argument list before any routing, and write one tab-separated
# record for each argument, then an empty line. A filter split at its spaces
# adds records, so the test sees the split.
{
  printf '%s\t' "$@"
  printf '\\n'
} >>"$STUB_CALLS"
route=""
for arg in "$@"; do
  case "$arg" in
    repos/*) route="$arg" ;;
  esac
done
case "$route" in
  "repos/o/r/pulls/7") printf '1\\thead1\\tbase1\\n' ;;
  *"/files?per_page=100") printf '["docs/a.md"]\\n' ;;
  *"/labels?per_page=100") printf 'area/docs\\nrisk/low\\n' ;;
  *) exit 1 ;;
esac
`;

const stubGit = `#!/usr/bin/env bash
{
  printf '%s\t' "$@"
  printf '\\n'
} >>"$STUB_CALLS"
exec "$REAL_GIT" "$@"
`;

// Find the real git before the stub directory joins PATH.
function realGit() {
  for (const dir of (process.env.PATH ?? "").split(":")) {
    if (!dir) continue;
    const candidate = join(dir, "git");
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      // Not an executable file, so try the next directory.
    }
  }
  throw new Error("git is not on PATH");
}

function stubPath() {
  const dir = mkdtempSync(join(tmpdir(), "path-policy-test-"));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  for (const [name, text] of [
    ["gh", stubGh],
    ["git", stubGit],
  ]) {
    writeFileSync(join(bin, name), text);
    chmodSync(join(bin, name), 0o755);
  }
  return { dir, bin, calls: join(dir, "calls") };
}

function runScript(args, env) {
  const { dir, bin, calls } = stubPath();
  const result = spawnSync(process.execPath, [scriptPath, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      REAL_GIT: realGit(),
      STUB_CALLS: calls,
      ...env,
    },
  });
  const read = (name) => {
    try {
      return readFileSync(name, "utf8");
    } catch {
      return "";
    }
  };
  const called = read(calls);
  rmSync(dir, { recursive: true, force: true });
  return { result, calls: called };
}

// Each stub call writes one record for each argument, then an empty line. Read
// the records as arrays so a filter split at its spaces shows extra arguments.
const records = (text) => text.split("\n").filter((line) => line !== "");

function ghRecords(calls) {
  return records(calls).map((line) => line.split("\t").slice(0, -1));
}

function gitRecords(calls) {
  return records(calls)
    .map((line) => line.split("\t").slice(0, -1).filter(Boolean))
    .filter((args) => args.length > 0 && args[0] !== "api");
}

test("the check command reads the tracked files with git ls-files and exits 0", () => {
  const { result, calls } = runScript(["check"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(gitRecords(calls), [["ls-files", "-z"]]);
  assert.equal(result.stdout, "");
});

test("the label command gives gh the pull request, the file list, and the label list", () => {
  const { result, calls } = runScript(["label", "7"], {
    GH_REPO: "o/r",
    HEAD_SHA: "",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Added: none$/m);
  assert.match(result.stdout, /^Removed: none$/m);
  assert.deepEqual(ghRecords(calls), [
    ["api", "repos/o/r/pulls/7", "--jq", PULL_JQ],
    [
      "api",
      "--paginate",
      "repos/o/r/pulls/7/files?per_page=100",
      "--jq",
      FILES_JQ,
    ],
    [
      "api",
      "--paginate",
      "repos/o/r/issues/7/labels?per_page=100",
      "--jq",
      ".[].name",
    ],
    ["api", "repos/o/r/pulls/7", "--jq", PULL_JQ],
  ]);
});

test("a rule that owns only this script passes the ownership check", () => {
  // The pull request that changes the policy also changes this script, so a
  // rule may own this script and no other file. Git tracks the script, so the
  // literal glob matches without any exemption. The other rules stay.
  const script = "scripts/path-policy.mjs";
  const withScript = {
    ...policy,
    rules: [
      { tier: "high", area: "area/dev-tooling", paths: [script] },
      { tier: "high", area: "area/docs", paths: ["kustomization/**"] },
      { tier: "low", area: "area/docs", paths: ["docs/**"] },
    ],
  };
  const tracked = [script, "kustomization/a.yml", "docs/a.md"];
  assert.deepEqual(checkPolicy(withScript, tracked), []);
  // The same literal glob against a list without the script is a dead glob.
  const stale = checkPolicy(withScript, tracked.slice(1));
  assert.equal(
    stale.some(
      (e) => e.includes("matches no tracked file") && e.includes(`"${script}"`),
    ),
    true,
  );
});
