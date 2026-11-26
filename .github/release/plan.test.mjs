import test from "node:test";
import assert from "node:assert/strict";
import { Manifest } from "release-please";
import { classifyReleasePath, planReleases, collectPlan } from "./plan.mjs";

test("Justfile modules release as a source package", () => {
  assert.deepEqual(classifyReleasePath("justfile-modules"), {
    project: "justfile-modules",
    kind: "source",
  });
});

const sha = "a".repeat(40);
const path = "kustomization/components/pod-security-enforce-privileged";
function fixture({
  version = "1.0.0",
  merged = true,
  tagged = false,
  labels = [tagged ? "autorelease: tagged" : "autorelease: pending"],
} = {}) {
  const pr = {
    number: 894,
    sha,
    headBranchName:
      "release-please--branches--main--components--kustomize-pod-security-enforce-privileged",
    baseBranchName: "main",
    title:
      "chore(main): release kustomize-pod-security-enforce-privileged 1.0.0",
    body: ":robot: I have created a release *beep* *boop*\n---\n\n## 1.0.0 (2026-09-19)\n\n### Features\n\n* Add Namespace labels.\n\n---\nThis PR was generated with [Release Please](https://github.com/googleapis/release-please).",
    labels,
    files: [],
  };
  const github = {
    repository: { owner: "example", repo: "config" },
    async getPullRequest() {
      const { sha: unused, ...rest } = pr;
      return rest;
    },
    async *pullRequestIterator() {
      yield pr;
    },
  };
  const manifest = new Manifest(
    github,
    "main",
    {
      [path]: {
        releaseType: "simple",
        packageName: "kustomize-pod-security-enforce-privileged",
        includeComponentInTag: true,
        includeVInTag: true,
        tagSeparator: "@",
      },
    },
    {},
  );
  const api = async (endpoint) => {
    if (endpoint === "pulls/894")
      return {
        number: 894,
        merged,
        base: { ref: "main" },
        merge_commit_sha: sha,
      };
    assert.equal(endpoint, `contents/.release-please-manifest.json?ref=${sha}`);
    return {
      content: Buffer.from(JSON.stringify({ [path]: version })).toString(
        "base64",
      ),
    };
  };
  return { github, manifest, api };
}

test("Release Please selects the version and merge SHA without creating a tag", async () => {
  const [release] = await planReleases(fixture());
  assert.equal(release.version, "1.0.0");
  assert.equal(release.tag, "kustomize-pod-security-enforce-privileged@v1.0.0");
  assert.equal(release.sha, sha);
  assert.equal(release.kind, "component");
});

// The default callback is the one that a caller gets when it leaves the option
// out. A rejected release must stop the whole plan through it, and no later
// release may be planned after it.
test("a rejected release stops the plan through the default onError", async () => {
  const paths = ["images/kairos-fedora", "ansible"];
  const manifest = {
    buildReleases: async () =>
      paths.map((path, index) => ({
        path,
        sha,
        pullRequest: { number: index + 1 },
        tag: {
          version: { toString: () => "1.0.0" },
          toString: () => `package-${index}@v1.0.0`,
        },
        notes: "Release notes.",
      })),
  };
  const reads = [];
  const api = async (endpoint) => {
    reads.push(endpoint);
    if (endpoint.startsWith("pulls/"))
      return {
        number: Number(endpoint.split("/")[1]),
        merged: true,
        base: { ref: "main" },
        merge_commit_sha: sha,
      };
    if (endpoint.includes("release-package.yml")) return null;
    return {
      content: Buffer.from(
        JSON.stringify(
          Object.fromEntries(paths.map((path) => [path, "1.0.0"])),
        ),
      ).toString("base64"),
    };
  };
  await assert.rejects(planReleases({ manifest, api }), {
    message:
      "images/kairos-fedora (PR #1): Image commit predates validated publication; use a new release PR",
  });
  assert.equal(
    reads.some((endpoint) => endpoint.startsWith("pulls/2")),
    false,
  );
});

// The matrix limit keeps the plan from producing more jobs than the workflow
// can accept. 257 valid releases is the first count that fails.
test("257 planned releases stop the plan at the matrix limit", async () => {
  const count = 257;
  const manifest = {
    buildReleases: async () =>
      Array.from({ length: count }, (_, index) => ({
        path: "ansible",
        sha,
        pullRequest: { number: index + 1 },
        tag: {
          version: { toString: () => "1.0.0" },
          toString: () => `package-${index}@v1.0.0`,
        },
        notes: "Release notes.",
      })),
  };
  const api = async (endpoint) => {
    if (endpoint.startsWith("pulls/"))
      return {
        number: Number(endpoint.split("/")[1]),
        merged: true,
        base: { ref: "main" },
        merge_commit_sha: sha,
      };
    return {
      content: Buffer.from(JSON.stringify({ ansible: "1.0.0" })).toString(
        "base64",
      ),
    };
  };
  await assert.rejects(planReleases({ manifest, api }), {
    message: "Too many releases for one matrix",
  });
});

test("manual recovery obtains the merge SHA omitted by getPullRequest", async () => {
  const [release] = await planReleases({
    ...fixture({ tagged: true }),
    requested: "894",
  });
  assert.equal(release.sha, sha);
});

test("version mismatch stops planning", async () => {
  await assert.rejects(
    planReleases(fixture({ version: "2.0.0" })),
    /version does not match/,
  );
});

test("unmerged PR cannot be recovered", async () => {
  await assert.rejects(
    planReleases({ ...fixture({ merged: false }), requested: "894" }),
    /must be merged/,
  );
});

test("a merged PR that does not base on main cannot be recovered", async () => {
  const context = fixture();
  const api = async (endpoint) => {
    if (endpoint.startsWith("pulls/"))
      return {
        number: Number(endpoint.split("/")[1]),
        merged: true,
        base: { ref: "next" },
        merge_commit_sha: sha,
      };
    return context.api(endpoint);
  };
  await assert.rejects(planReleases({ ...context, api, requested: "894" }), {
    message: "The release PR must be merged into main",
  });
});

test("a merged PR without a release label cannot be recovered", async () => {
  const context = fixture({ labels: ["bug"] });
  await assert.rejects(
    planReleases({ ...context, requested: "894" }),
    /does not have a release label/,
  );
});

test("invalid recovery input is rejected before API calls", async () => {
  await assert.rejects(
    planReleases({ requested: "main; echo bad" }),
    /Invalid/,
  );
});

test("an older PR keeps its version when newer releases exist", async () => {
  const context = fixture({ tagged: true });
  context.github.releaseIterator = async function* () {
    yield {
      tagName: "kustomize-pod-security-enforce-privileged@v2.0.0",
      sha: "b".repeat(40),
    };
  };
  const [release] = await planReleases({ ...context, requested: "894" });
  assert.equal(release.version, "1.0.0");
  assert.equal(release.sha, sha);
});

for (const [project, version, prerelease] of [
  ["e2fsprogs", "0.1.0", false],
  ["kairos-fedora", "0.10.0", false],
  ["vscode-ssh-server", "0.1.6", true],
]) {
  test(`Release Please preserves ${project} image version and prerelease setting`, async () => {
    const imagePath = `images/${project}`;
    const pr = {
      number: 894,
      sha,
      headBranchName: `release-please--branches--main--components--${project}`,
      baseBranchName: "main",
      title: `chore(main): release ${project} ${version}`,
      body: `:robot: I have created a release *beep* *boop*\n---\n\n## ${version} (2026-09-19)\n\n### Features\n\n* Update the image.\n\n---\nThis PR was generated with [Release Please](https://github.com/googleapis/release-please).`,
      labels: ["autorelease: pending"],
      files: [],
    };
    const github = {
      repository: { owner: "example", repo: "config" },
      async *pullRequestIterator() {
        yield pr;
      },
    };
    const manifest = new Manifest(
      github,
      "main",
      {
        [imagePath]: {
          releaseType: "simple",
          packageName: project,
          includeComponentInTag: true,
          includeVInTag: false,
          tagSeparator: "-",
          prerelease,
        },
      },
      {},
    );
    const api = async (endpoint) =>
      endpoint.startsWith("pulls/")
        ? {
            number: 894,
            merged: true,
            base: { ref: "main" },
            merge_commit_sha: sha,
          }
        : {
            content: Buffer.from(
              JSON.stringify({ [imagePath]: version }),
            ).toString("base64"),
          };
    const [release] = await planReleases({ github, api, manifest });
    assert.equal(release.tag, `${project}-${version}`);
    assert.equal(release.version, version);
    assert.equal(release.prerelease, prerelease);
    assert.equal(release.kind, "image");
    await assert.rejects(
      planReleases({
        github,
        manifest,
        api: (endpoint, options) =>
          endpoint.includes("release-package.yml")
            ? null
            : api(endpoint, options),
      }),
      /predates validated publication/,
    );
  });
}

test("rejected candidates do not prevent a valid package from being planned", async () => {
  const paths = ["images/kairos-fedora", "ansible", "renovate", path];
  const errors = [];
  const manifest = {
    buildReleases: async () =>
      paths.map((path, index) => ({
        path,
        sha,
        pullRequest: { number: index + 1 },
        tag: {
          version: { toString: () => "1.0.0" },
          toString: () => `package-${index}@v1.0.0`,
        },
        notes: "Release notes.",
      })),
  };
  const api = async (endpoint) => {
    if (endpoint.startsWith("pulls/")) {
      const number = Number(endpoint.split("/")[1]);
      return {
        number,
        merged: true,
        base: { ref: "main" },
        merge_commit_sha: number === 2 ? "b".repeat(40) : sha,
      };
    }
    if (endpoint.includes("release-package.yml")) return null;
    return {
      content: Buffer.from(
        JSON.stringify(
          Object.fromEntries(
            paths.map((path) => [
              path,
              path === "renovate" ? "2.0.0" : "1.0.0",
            ]),
          ),
        ),
      ).toString("base64"),
    };
  };
  const candidates = await planReleases({
    manifest,
    api,
    onError: (error) => errors.push(error.message),
  });
  assert.deepEqual(
    candidates.map((candidate) => candidate.path),
    [path],
  );
  assert.equal(errors.length, 3);
  assert.match(
    errors[0],
    /images\/kairos-fedora \(PR #1\): Image commit predates/,
  );
  assert.match(errors[1], /ansible \(PR #2\): Release source/);
  assert.match(errors[2], /renovate \(PR #3\): Release version/);
});

test("manual recovery reports a rejected candidate without a second count error", async () => {
  const errors = [];
  const candidates = await planReleases({
    ...fixture({ version: "2.0.0" }),
    requested: "894",
    onError: (error) => errors.push(error.message),
  });
  assert.deepEqual(candidates, []);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /PR #894.*version does not match/);
});

for (const failure of ["setup", "discovery", "unparsed PR"]) {
  test(`${failure} produces structured errors and no candidates`, async () => {
    const result = await collectPlan(async () => {
      if (failure === "setup") throw new Error("API unavailable");
      const context = fixture();
      context.manifest.buildReleases = async () => {
        if (failure === "discovery") throw new Error("Discovery failed");
        return [];
      };
      return { ...context, requested: "894" };
    });
    assert.deepEqual(result.candidates, []);
    assert.equal(result.errors.length, 1);
    assert.match(result.errors[0], /Release planning:/);
  });
}

test("no pending releases produces an empty successful plan", async () => {
  assert.deepEqual(
    await collectPlan(async () => ({
      manifest: { buildReleases: async () => [] },
    })),
    { candidates: [], errors: [] },
  );
});

test("an action releases as a source package with its package name", async () => {
  const actionPath = "actions/image-release-notes";
  const pr = {
    number: 894,
    sha,
    headBranchName:
      "release-please--branches--main--components--image-release-notes",
    baseBranchName: "main",
    title: "chore(main): release image-release-notes 0.1.0",
    body: ":robot: I have created a release *beep* *boop*\n---\n\n## 0.1.0 (2026-11-02)\n\n### Features\n\n* Add the action.\n\n---\nThis PR was generated with [Release Please](https://github.com/googleapis/release-please).",
    labels: ["autorelease: pending"],
    files: [],
  };
  const github = {
    repository: { owner: "example", repo: "config" },
    async *pullRequestIterator() {
      yield pr;
    },
  };
  const manifest = new Manifest(
    github,
    "main",
    {
      [actionPath]: {
        releaseType: "simple",
        packageName: "image-release-notes",
        includeComponentInTag: true,
        includeVInTag: false,
        tagSeparator: "-",
      },
    },
    {},
  );
  const api = async (endpoint) =>
    endpoint.startsWith("pulls/")
      ? {
          number: 894,
          merged: true,
          base: { ref: "main" },
          merge_commit_sha: sha,
        }
      : {
          content: Buffer.from(
            JSON.stringify({ [actionPath]: "0.1.0" }),
          ).toString("base64"),
        };
  const [release] = await planReleases({ github, api, manifest });
  assert.equal(release.project, "image-release-notes");
  assert.equal(release.kind, "source");
  assert.equal(release.tag, "image-release-notes-0.1.0");
});
