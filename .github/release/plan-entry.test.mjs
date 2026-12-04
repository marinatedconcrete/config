import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "./plan.mjs";

const sha = "b".repeat(40);
const planPath = join(dirname(fileURLToPath(import.meta.url)), "plan.mjs");

function context() {
  return async () => ({
    manifest: {
      async buildReleases() {
        return [
          {
            pullRequest: { number: 894 },
            tag: {
              version: { toString: () => "1.0.0" },
              toString: () => "v1.0.0",
            },
            sha,
            path: "kustomization/components/pod-security-enforce-privileged",
            notes: "notes",
            name: "kustomize-pod-security-enforce-privileged",
            prerelease: false,
          },
        ];
      },
    },
    api: async (endpoint) => {
      if (endpoint.startsWith("pulls/")) {
        return {
          number: 894,
          merged: true,
          base: { ref: "main" },
          merge_commit_sha: sha,
        };
      }
      return {
        content: Buffer.from(
          JSON.stringify({
            "kustomization/components/pod-security-enforce-privileged": "1.0.0",
          }),
        ).toString("base64"),
      };
    },
    github: {},
    requested: "",
  });
}

test("the entry point writes a single candidate to the output file", async () => {
  const written = [];
  const logged = [];
  const result = await run({
    createContext: context(),
    appendSync: (file, text) => written.push([file, text]),
    output: "github_output",
    log: (value) => logged.push(value),
  });
  assert.equal(result.candidates.length, 1);
  assert.deepEqual(result.errors, []);
  assert.equal(written.length, 1);
  assert.equal(written[0][0], "github_output");
  assert.match(written[0][1], /^candidates=\[.*\]$/m);
  assert.match(written[0][1], /^errors=\[\]$/m);
  const candidates = JSON.parse(
    written[0][1]
      .split("\n")
      .find((line) => line.startsWith("candidates="))
      .slice("candidates=".length),
  );
  assert.equal(candidates[0].tag, "v1.0.0");
  assert.equal(candidates[0].sha, sha);
  assert.equal(candidates[0].pr, 894);
  assert.equal(logged.length, 1);
  assert.deepEqual(logged[0], [{ tag: "v1.0.0", sha, pr: 894 }]);
});

test("the entry point writes an empty plan when no release is pending", async () => {
  const written = [];
  const result = await run({
    createContext: async () => ({
      manifest: {
        async buildReleases() {
          return [];
        },
      },
    }),
    appendSync: (file, text) => written.push([file, text]),
    output: "github_output",
    log: () => {},
  });
  assert.deepEqual(result, { candidates: [], errors: [] });
  assert.match(written[0][1], /^candidates=\[\]$/m);
  assert.match(written[0][1], /^errors=\[\]$/m);
});

test("the entry point writes a planning error to the output file", async () => {
  const written = [];
  const result = await run({
    createContext: async () => {
      throw new Error("API unavailable");
    },
    appendSync: (file, text) => written.push([file, text]),
    output: "github_output",
    log: () => {},
  });
  assert.deepEqual(result.candidates, []);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /Release planning:/);
  assert.match(written[0][1], /^candidates=\[\]$/m);
  assert.match(written[0][1], /errors=\[.*Release planning:/m);
});

// The entry block runs only when Node starts the file, so a test that imports
// run() would still pass if that block stopped calling it. Start the script as
// a child process, as the release workflow does. The process has no repository,
// so the plan stops before it makes a GitHub request. The empty plan and the
// error must both reach the output file.
test("the command line writes an empty plan and the error with no repository", () => {
  const directory = mkdtempSync(join(tmpdir(), "plan-entry-"));
  try {
    const output = join(directory, "github_output");
    const env = { ...process.env, GITHUB_OUTPUT: output, GH_TOKEN: "" };
    delete env.GITHUB_REPOSITORY;
    delete env.RELEASE_PR;
    const result = spawnSync(process.execPath, [planPath], {
      encoding: "utf8",
      env,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), "[]");
    const written = readFileSync(output, "utf8");
    assert.match(written, /^candidates=\[\]$/m);
    assert.match(written, /^errors=\["Release planning: .+"\]$/m);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

// The entry block reads GITHUB_REPOSITORY, GH_TOKEN, and RELEASE_PR. It then
// makes the GitHub client and the API client from their values. The tests
// above reach that block only with malformed input, so a wrong read of a
// variable stays unseen. A resolver makes "release-please" a stub. The preload
// also replaces fetch, so the API client records each request, with its
// authorization header, and returns a fixed response. The test suite makes no network request.
const hooks = `export async function resolve(specifier, context, next) {
  if (specifier === "release-please")
    return next(new URL("./release-please-stub.mjs", import.meta.url).href, {
      ...context,
      importAttributes: { type: "module" },
    });
  return next(specifier, context);
}
`;
const stub = `import { appendFileSync } from "node:fs";
export class GitHub {
  static async create(options) {
    appendFileSync(
      process.env.STUB_LOG,
      JSON.stringify({ create: options }) + "\\n",
    );
    return {
      pullRequestIterator: async function* () {},
      getPullRequest: async (number) => ({
        number,
        labels: ["autorelease: pending"],
        sha: "b".repeat(40),
      }),
    };
  }
}
export class Manifest {
  static async fromManifest() {
    return { buildReleases: async () => [] };
  }
}
`;
const preload = `import { appendFileSync } from "node:fs";
import { register } from "node:module";
register(new URL("./hooks.mjs", import.meta.url));
globalThis.fetch = async (url, { method = "GET", headers = {} } = {}) => {
  appendFileSync(
    process.env.STUB_LOG,
    JSON.stringify({ fetch: url, method, authorization: headers.Authorization }) +
      "\\n",
  );
  return {
    ok: true,
    status: 200,
    json: async () => ({
      merged: true,
      base: { ref: "main" },
      merge_commit_sha: "b".repeat(40),
    }),
    text: async () => "",
  };
};
`;

function runEntry(env) {
  const dir = mkdtempSync(join(tmpdir(), "plan-entry-test-"));
  for (const [name, text] of [
    ["hooks.mjs", hooks],
    ["release-please-stub.mjs", stub],
    ["preload.mjs", preload],
  ])
    writeFileSync(join(dir, name), text);
  const output = join(dir, "output.md");
  const log = join(dir, "log.txt");
  const result = spawnSync(
    process.execPath,
    ["--import", join(dir, "preload.mjs"), planPath],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        GITHUB_OUTPUT: output,
        STUB_LOG: log,
        ...env,
      },
    },
  );
  const written = readFileSync(output, "utf8");
  const records = readFileSync(log, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line));
  rmSync(dir, { recursive: true, force: true });
  return { result, written, records };
}

test("the entry point reads the repository and makes the release client", () => {
  const { result, written, records } = runEntry({
    GITHUB_REPOSITORY: "owner/repo",
    GH_TOKEN: "test-token",
    RELEASE_PR: "",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(written, /^candidates=\[\]$/m);
  assert.match(written, /^errors=\[\]$/m);
  assert.deepEqual(records, [
    { create: { owner: "owner", repo: "repo", token: "test-token" } },
  ]);
});

test("the entry point reads RELEASE_PR and asks for that pull request", () => {
  const { written, records } = runEntry({
    GITHUB_REPOSITORY: "owner/repo",
    GH_TOKEN: "test-token",
    RELEASE_PR: "41",
  });
  assert.deepEqual(records.at(-1), {
    fetch: "https://api.github.com/repos/owner/repo/pulls/41",
    method: "GET",
    authorization: "Bearer test-token",
  });
  assert.match(
    written,
    /^errors=\["Release planning: Expected one release for the specified PR"\]$/m,
  );
  assert.doesNotMatch(written, /^candidates=\[[^\]]+\]$/m);
});
