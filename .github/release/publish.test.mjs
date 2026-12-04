import test from "node:test";
import assert from "node:assert/strict";
import { digest, publishRelease, recoverPublishedRelease } from "./publish.mjs";

const candidate = {
  tag: "kustomize-example@v1.0.0",
  sha: "a".repeat(40),
  pr: 12,
  project: "kustomize-example",
  version: "1.0.0",
  kind: "component",
  notes: "Release notes.",
  prerelease: false,
};
const assets = [
  { name: "kustomize-example.yml", data: Buffer.from("kind: Namespace\n") },
];
function server() {
  const state = {
    tag: null,
    release: null,
    assets: [],
    operations: [],
    failAfter: null,
    labels: ["autorelease: pending"],
  };
  async function api(path, { method = "GET", body } = {}) {
    let result;
    const operation = `${method} ${path}`;
    state.operations.push(operation);
    if (path.startsWith("git/ref/tags/"))
      result = state.tag && { object: { type: "commit", sha: state.tag } };
    else if (path.startsWith("releases?"))
      result = state.release ? [structuredClone(state.release)] : [];
    else if (path === "git/refs") {
      state.tag = body.sha;
      result = {};
    } else if (path === "releases" && method === "POST") {
      state.release = {
        ...body,
        id: 1,
        upload_url: "https://uploads.github.com/test{?name}",
      };
      result = structuredClone(state.release);
    } else if (path === "releases/1" && method === "PATCH") {
      Object.assign(state.release, body);
      result = structuredClone(state.release);
    } else if (path.startsWith("releases/1/assets?"))
      result = state.assets.map(({ data, ...rest }) => rest);
    else if (path.startsWith("https://uploads.github.com/")) {
      const name = new URL(path).searchParams.get("name");
      const asset = {
        id: state.assets.length + 1,
        name,
        state: "uploaded",
        size: body.length,
        data: body,
      };
      state.assets.push(asset);
      result = asset;
    } else if (path.startsWith("releases/assets/")) {
      const id = Number(path.split("/").at(-1));
      if (method === "DELETE")
        state.assets = state.assets.filter((asset) => asset.id !== id);
      else result = state.assets.find((asset) => asset.id === id).data;
    } else if (path === "issues/12/labels") {
      state.labels.push(...body.labels);
      result = {};
    } else if (path.startsWith("issues/12/labels/")) {
      state.labels = state.labels.filter(
        (label) => label !== "autorelease: pending",
      );
      result = {};
    } else throw new Error(`Unexpected request: ${operation}`);
    if (state.failAfter === operation) {
      state.failAfter = null;
      throw new Error("Interrupted after server accepted the request");
    }
    return result;
  }
  return { state, api };
}

test("tag, draft, verified asset, publication, and labels occur in order", async () => {
  const { state, api } = server();
  await publishRelease({ api, candidate, assets });
  const operations = state.operations;
  assert(
    operations.indexOf("POST git/refs") < operations.indexOf("POST releases"),
  );
  assert(
    operations.indexOf("GET releases/assets/1") <
      operations.indexOf("PATCH releases/1"),
  );
  assert(
    operations.indexOf("PATCH releases/1") <
      operations.indexOf("POST issues/12/labels"),
  );
  assert.equal(state.release.draft, false);
  assert.deepEqual(state.labels, ["autorelease: tagged"]);
});

for (const operation of [
  "POST git/refs",
  "POST releases",
  "POST https://uploads.github.com/test?name=kustomize-example.yml",
  "PATCH releases/1",
  "POST issues/12/labels",
]) {
  test(`recovery after ${operation}`, async () => {
    const { state, api } = server();
    state.failAfter = operation;
    await assert.rejects(
      publishRelease({ api, candidate, assets }),
      /Interrupted/,
    );
    await publishRelease({ api, candidate, assets });
    assert.equal(state.release.draft, false);
    assert.equal(state.assets.length, 1);
    assert(!state.labels.includes("autorelease: pending"));
  });
}

test("duplicate publication does not upload or publish again", async () => {
  const { state, api } = server();
  await publishRelease({ api, candidate, assets });
  state.operations = [];
  await publishRelease({ api, candidate, assets });
  assert(
    !state.operations.some(
      (operation) =>
        operation.startsWith("POST https:") || operation === "PATCH releases/1",
    ),
  );
});

test("a different existing tag stops all writes", async () => {
  const { state, api } = server();
  state.tag = "b".repeat(40);
  await assert.rejects(
    publishRelease({ api, candidate, assets }),
    /different commit/,
  );
  assert(state.operations.every((operation) => operation.startsWith("GET ")));
});

test("changed asset content stops recovery without replacing the asset", async () => {
  const { state, api } = server();
  await publishRelease({ api, candidate, assets });
  await assert.rejects(
    publishRelease({
      api,
      candidate,
      assets: [{ ...assets[0], data: Buffer.from("different") }],
    }),
    /Rebuilt assets differ/,
  );
  assert.deepEqual(state.assets[0].data, assets[0].data);
});

test("patch-only component can publish with no assets", async () => {
  const { state, api } = server();
  await publishRelease({ api, candidate });
  assert.equal(state.release.draft, false);
  assert.deepEqual(state.assets, []);
});

test("an incomplete starter asset is replaced while the release is a draft", async () => {
  const { state, api } = server();
  state.failAfter = "POST releases";
  await assert.rejects(publishRelease({ api, candidate, assets }));
  state.assets.push({ id: 1, name: assets[0].name, state: "starter", size: 0 });
  await publishRelease({ api, candidate, assets });
  assert.equal(state.assets.length, 1);
  assert.equal(state.assets[0].state, "uploaded");
});

test("image recovery uses the first validated digest even after a different rebuild", async () => {
  const { state, api } = server();
  const image = { ...candidate, kind: "image", project: "kairos-fedora" };
  const first = `sha256:${"1".repeat(64)}`;
  const second = `sha256:${"2".repeat(64)}`;
  state.failAfter = "POST releases";
  await assert.rejects(
    publishRelease({
      api,
      candidate: image,
      imageDigest: first,
      promote: async () => {},
    }),
    /Interrupted/,
  );
  let promoted;
  await publishRelease({
    api,
    candidate: image,
    imageDigest: second,
    promote: async (_, value) => {
      promoted = value;
    },
  });
  assert.equal(promoted, first);
  assert.equal(state.release.draft, false);
});

test("failed image promotion leaves a draft and pending PR", async () => {
  const { state, api } = server();
  await assert.rejects(
    publishRelease({
      api,
      candidate: { ...candidate, kind: "image" },
      imageDigest: `sha256:${"1".repeat(64)}`,
      promote: async () => {
        throw new Error("Registry unavailable");
      },
    }),
    /Registry unavailable/,
  );
  assert.equal(state.release.draft, true);
  assert.deepEqual(state.labels, ["autorelease: pending"]);
});

for (const promote of [undefined, null, true]) {
  test(`invalid promotion callback ${promote} stops all writes`, async () => {
    const { state, api } = server();
    await assert.rejects(
      publishRelease({
        api,
        candidate: { ...candidate, kind: "image" },
        imageDigest: `sha256:${"1".repeat(64)}`,
        promote,
      }),
      /Missing image promotion function/,
    );
    assert.equal(state.tag, null);
    assert.equal(state.release, null);
    assert(state.operations.every((operation) => operation.startsWith("GET ")));
  });
}

for (const operation of [
  "PATCH releases/1",
  "POST issues/12/labels",
  "DELETE issues/12/labels/autorelease%3A%20pending",
]) {
  test(`published recovery after ${operation} verifies stored bytes without a rebuild`, async () => {
    const { state, api } = server();
    state.failAfter = operation;
    await assert.rejects(
      publishRelease({ api, candidate, assets }),
      /Interrupted/,
    );
    state.operations = [];
    assert.equal(await recoverPublishedRelease({ api, candidate }), true);
    assert.deepEqual(state.assets[0].data, assets[0].data);
    assert(!state.labels.includes("autorelease: pending"));
    assert(
      state.operations
        .filter((operation) => !operation.startsWith("GET "))
        .every((operation) => operation.includes("issues/12/labels")),
    );
  });
}

test("new releases and drafts still require validation", async () => {
  const { state, api } = server();
  assert.equal(await recoverPublishedRelease({ api, candidate }), false);
  state.failAfter = "POST releases";
  await assert.rejects(
    publishRelease({ api, candidate, assets }),
    /Interrupted/,
  );
  state.operations = [];
  assert.equal(await recoverPublishedRelease({ api, candidate }), false);
  assert(state.operations.every((operation) => operation.startsWith("GET ")));
});

for (const defect of ["bytes", "missing", "open", "tag", "receipt"]) {
  test(`published recovery rejects ${defect} without writes`, async () => {
    const { state, api } = server();
    await publishRelease({ api, candidate, assets });
    if (defect === "bytes")
      state.assets[0].data = Buffer.from("different bytes");
    if (defect === "missing") state.assets = [];
    if (defect === "open") state.assets[0].state = "open";
    if (defect === "tag") state.tag = "b".repeat(40);
    if (defect === "receipt") state.release.body = "No receipt";
    state.operations = [];
    await assert.rejects(recoverPublishedRelease({ api, candidate }));
    assert(state.operations.every((operation) => operation.startsWith("GET ")));
  });
}

// Each recovery guard after the receipt check stops before the tag write and the
// label writes. The test publishes a release, replaces one stored value, and
// looks at the operations of the recovery run only.
const receiptBody = (overrides) =>
  `Notes\n\n<!-- config-release: ${Buffer.from(
    JSON.stringify({
      tag: candidate.tag,
      sha: candidate.sha,
      project: candidate.project,
      version: candidate.version,
      pr: candidate.pr,
      imageDigest: "",
      assets: [
        {
          name: assets[0].name,
          size: assets[0].data.length,
          digest: digest(assets[0].data),
        },
      ],
      ...overrides,
    }),
  ).toString("base64")} -->`;

for (const { name, body, message } of [
  {
    name: "a stored asset size of zero",
    body: receiptBody({
      assets: [
        {
          name: assets[0].name,
          size: 0,
          digest: digest(assets[0].data),
        },
      ],
    }),
    message: /Invalid validation asset/,
  },
  {
    name: "a stored asset digest that is not sha256",
    body: receiptBody({
      assets: [
        {
          name: assets[0].name,
          size: assets[0].data.length,
          digest: "md5:0",
        },
      ],
    }),
    message: /Invalid validation asset/,
  },
  {
    name: "an assets value that is not a list",
    body: receiptBody({ assets: {} }),
    message: /Invalid validation assets/,
  },
]) {
  test(`recovery rejects ${name} before any write`, async () => {
    const { state, api } = server();
    await publishRelease({ api, candidate, assets });
    state.release.body = body;
    state.operations = [];
    await assert.rejects(recoverPublishedRelease({ api, candidate }), message);
    assert(
      state.operations.every((operation) => operation.startsWith("GET ")),
      state.operations.join(", "),
    );
  });
}

// The asset copy guard runs after the receipt checks and before the tag check,
// the image check, and the label writes. A stored size that differs from the
// remote size is the shortest way to reach it.
test("recovery rejects a remote asset with another size before any write", async () => {
  const { state, api } = server();
  await publishRelease({ api, candidate, assets });
  state.release.body = receiptBody({
    assets: [
      {
        name: assets[0].name,
        size: assets[0].data.length + 1,
        digest: digest(assets[0].data),
      },
    ],
  });
  state.operations = [];
  await assert.rejects(
    recoverPublishedRelease({ api, candidate }),
    /missing a complete asset/,
  );
  assert(
    state.operations.every((operation) => operation.startsWith("GET ")),
    state.operations.join(", "),
  );
});

// An image release must keep the tested digest in the receipt and must verify
// the stored digest with a function before the recovery writes a label.
for (const { name, imageDigest, verifyImage, message } of [
  {
    name: "an image receipt with a digest that is not sha256",
    imageDigest: "latest",
    verifyImage: async () => {},
    message: /Missing published image verification/,
  },
  {
    name: "an image recovery without a verify function",
    imageDigest: `sha256:${"1".repeat(64)}`,
    verifyImage: undefined,
    message: /Missing published image verification/,
  },
]) {
  test(`recovery rejects ${name} before any write`, async () => {
    const image = { ...candidate, kind: "image", project: "kairos-fedora" };
    const { state, api } = server();
    await publishRelease({
      api,
      candidate: image,
      assets,
      imageDigest: `sha256:${"1".repeat(64)}`,
      promote: async () => {},
    });
    state.release.body = receiptBody({
      tag: image.tag,
      project: image.project,
      imageDigest,
    });
    state.operations = [];
    await assert.rejects(
      recoverPublishedRelease({ api, candidate: image, verifyImage }),
      message,
    );
    assert(
      state.operations.every((operation) => operation.startsWith("GET ")),
      state.operations.join(", "),
    );
  });
}

test("recovery rejects a tag that changed after the verification before the label writes", async () => {
  const { state, api } = server();
  await publishRelease({ api, candidate, assets });
  state.operations = [];
  let reads = 0;
  const racing = async (path, options) => {
    const result = await api(path, options);
    // The tag reads are the first and the last request of a published
    // recovery. Report another commit on the second read only.
    if (path.startsWith("git/ref/tags/") && ++reads === 2)
      return { object: { type: "commit", sha: "b".repeat(40) } };
    return result;
  };
  // The receipt read comes before the second tag read, so the wrapper reads
  // through the server and replaces that one answer.
  await assert.rejects(
    recoverPublishedRelease({ api: racing, candidate }),
    /tag changed during recovery/,
  );
  assert(
    state.operations.every((operation) => operation.startsWith("GET ")),
    state.operations.join(", "),
  );
});

// A commit that is not a full SHA cannot be tagged or verified, so the guard
// runs before the first request. A full SHA makes the same call proceed, so the
// assertion depends on the value and not only on the error.
test("a candidate commit that is not a full SHA stops all writes", async () => {
  const { state, api } = server();
  for (const sha of ["abc", "a".repeat(39), `${"a".repeat(40)}0`])
    await assert.rejects(
      publishRelease({ api, candidate: { ...candidate, sha }, assets }),
      { message: "Invalid release commit" },
    );
  assert.deepEqual(state.operations, []);
  await publishRelease({ api, candidate, assets });
  assert.equal(state.release.draft, false);
});

// The guard runs after the receipt check and before the draft is published and
// the labels move, so a release with a removed asset must keep both.
test("a published release without a stored asset stops before the draft is published", async () => {
  const { state, api } = server();
  await publishRelease({ api, candidate, assets });
  state.assets = [];
  state.operations = [];
  await assert.rejects(
    publishRelease({ api, candidate, assets }),
    /Published release is missing an asset/,
  );
  assert(
    state.operations.every((operation) => operation.startsWith("GET ")),
    state.operations.join(", "),
  );
  assert.equal(state.release.draft, false);
  assert.deepEqual(state.labels, ["autorelease: tagged"]);
});

// The remote bytes must match the receipt even when the size matches. The
// release stays a draft so a later run can replace the asset.
test("asset bytes that differ from the receipt stop before the draft is published", async () => {
  const { state, api } = server();
  state.failAfter = "POST releases";
  await assert.rejects(
    publishRelease({ api, candidate, assets }),
    /Interrupted/,
  );
  state.assets.push({
    id: 1,
    name: assets[0].name,
    state: "uploaded",
    size: assets[0].data.length,
    data: Buffer.from("kind: ConfigMap\n"),
  });
  state.operations = [];
  await assert.rejects(
    publishRelease({ api, candidate, assets }),
    /Release asset content differs/,
  );
  assert(
    state.operations.every((operation) => operation.startsWith("GET ")),
    state.operations.join(", "),
  );
  assert.equal(state.release.draft, true);
  assert.deepEqual(state.labels, ["autorelease: pending"]);
});

// The tag can move while the assets upload. The last check reads it again and
// stops before the draft is published and the labels move.
test("a tag that moved during publication stops before the draft is published", async () => {
  const { state, api } = server();
  let reads = 0;
  const racing = async (path, options) => {
    const result = await api(path, options);
    // The first read runs before the tag write and the last read runs after the
    // uploads. Report another commit on the last read only.
    if (path.startsWith("git/ref/tags/") && ++reads === 2)
      return { object: { type: "commit", sha: "b".repeat(40) } };
    return result;
  };
  await assert.rejects(
    publishRelease({ api: racing, candidate, assets }),
    /Release tag changed during publication/,
  );
  assert.equal(state.release.draft, true);
  assert.deepEqual(state.labels, ["autorelease: pending"]);
});

// An image rebuild may return other bytes and still reuse the first receipt, so
// a draft can name an asset that the caller did not rebuild. The guard asks for
// a restore instead of publishing an incomplete release and writes nothing.
test("a draft asset with no local copy stops before any write", async () => {
  const image = { ...candidate, kind: "image", project: "kairos-fedora" };
  const { state, api } = server();
  const imageDigest = `sha256:${"1".repeat(64)}`;
  const promote = () => assert.fail("unexpected image promotion");
  state.failAfter = "POST releases";
  await assert.rejects(
    publishRelease({ api, candidate: image, assets, imageDigest, promote }),
    /Interrupted/,
  );
  state.operations = [];
  await assert.rejects(
    publishRelease({ api, candidate: image, assets: [], imageDigest, promote }),
    /Validated asset is unavailable/,
  );
  assert(
    state.operations.every((operation) => operation.startsWith("GET ")),
    state.operations.join(", "),
  );
  assert.equal(state.release.draft, true);
  assert.deepEqual(state.assets, []);
});

test("published image recovery checks the saved digest before completing labels", async () => {
  const { state, api } = server();
  const image = { ...candidate, kind: "image", project: "kairos-fedora" };
  const imageDigest = `sha256:${"1".repeat(64)}`;
  state.failAfter = "PATCH releases/1";
  await assert.rejects(
    publishRelease({
      api,
      candidate: image,
      imageDigest,
      promote: async () => {},
    }),
    /Interrupted/,
  );
  state.operations = [];
  await assert.rejects(
    recoverPublishedRelease({
      api,
      candidate: image,
      verifyImage: async () => {
        throw new Error("Registry unavailable");
      },
    }),
    /Registry unavailable/,
  );
  assert(state.operations.every((operation) => operation.startsWith("GET ")));
  let verified;
  assert.equal(
    await recoverPublishedRelease({
      api,
      candidate: image,
      verifyImage: async (_, digest) => {
        verified = digest;
      },
    }),
    true,
  );
  assert.equal(verified, imageDigest);
  assert(!state.labels.includes("autorelease: pending"));
});

test("an open draft asset is deleted and uploaded again", async () => {
  const { state, api } = server();
  state.failAfter = "POST releases";
  await assert.rejects(
    publishRelease({ api, candidate, assets }),
    /Interrupted/,
  );
  state.assets.push({ id: 1, name: assets[0].name, state: "open", size: 0 });
  await publishRelease({ api, candidate, assets });
  assert.equal(state.assets.length, 1);
  assert.equal(state.assets[0].state, "uploaded");
  assert(state.operations.includes("DELETE releases/assets/1"));
});

test("unknown draft asset states are preserved for inspection", async () => {
  const { state, api } = server();
  state.failAfter = "POST releases";
  await assert.rejects(
    publishRelease({ api, candidate, assets }),
    /Interrupted/,
  );
  state.assets.push({ id: 1, name: assets[0].name, state: "unknown", size: 0 });
  state.operations = [];
  await assert.rejects(
    publishRelease({ api, candidate, assets }),
    /Incomplete/,
  );
  assert(
    !state.operations.some((operation) => operation.startsWith("DELETE ")),
  );
});

test("image notes and SBOM are in the draft before publication", async () => {
  const { state, api } = server();
  const image = { ...candidate, kind: "image", project: "kairos-fedora" };
  const sbom = [
    { name: "kairos-fedora-sbom.cdx.json", data: Buffer.from("1") },
  ];
  await publishRelease({
    api,
    candidate: image,
    assets: sbom,
    imageNotes: "### Image Components",
    imageDigest: `sha256:${"1".repeat(64)}`,
    promote: async () => {},
  });
  assert.match(
    state.release.body,
    /^Release notes\.\n\n### Image Components\n\n<!-- config-release: [A-Za-z0-9+/=]+ -->$/,
  );
  assert.equal(state.assets.length, 1);
  assert(
    state.operations.indexOf(
      "POST https://uploads.github.com/test?name=kairos-fedora-sbom.cdx.json",
    ) < state.operations.indexOf("PATCH releases/1"),
  );
});

const image = { ...candidate, kind: "image", project: "kairos-fedora" };
const sbom = (data) => [
  { name: "kairos-fedora-sbom.cdx.json", data: Buffer.from(data) },
];
const publishImage = (api, assets, promote = async () => {}) =>
  publishRelease({
    api,
    candidate: image,
    assets,
    imageDigest: `sha256:${"1".repeat(64)}`,
    promote,
  });

test("a new image release without a tested digest stops all writes", async (t) => {
  const { state, api } = server();
  const promote = t.mock.fn();
  await assert.rejects(publishRelease({ api, candidate: image, promote }), {
    message: "Missing tested image digest",
  });
  assert(state.operations.every((operation) => operation.startsWith("GET ")));
  assert.equal(promote.mock.callCount(), 0);
});

for (const { name, receipt, message } of [
  {
    name: "a receipt for a different candidate",
    receipt: {
      ...image,
      sha: "b".repeat(40),
      imageDigest: `sha256:${"1".repeat(64)}`,
    },
    message: "Existing release identifies a different candidate",
  },
  {
    name: "an image receipt without a tested digest",
    receipt: image,
    message: "Existing receipt has no tested image digest",
  },
]) {
  test(`${name} stops all writes`, async (t) => {
    const { state, api } = server();
    const record = Buffer.from(
      JSON.stringify({ ...receipt, assets: [] }),
    ).toString("base64");
    state.tag = image.sha;
    state.release = {
      id: 1,
      tag_name: image.tag,
      draft: true,
      body: `<!-- config-release: ${record} -->`,
    };
    const promote = t.mock.fn();
    await assert.rejects(publishImage(api, [], promote), { message });
    assert(state.operations.every((operation) => operation.startsWith("GET ")));
    assert.equal(promote.mock.callCount(), 0);
  });
}

test("image recovery after a failed promotion keeps the validated SBOM", async () => {
  const { state, api } = server();
  await assert.rejects(
    publishImage(api, sbom("1"), async () => {
      throw new Error("Registry unavailable");
    }),
    /Registry unavailable/,
  );
  await publishImage(api, sbom("2"));
  assert.equal(state.release.draft, false);
  assert.equal(state.assets[0].data.toString(), "1");
});

test("image recovery does not upload a rebuilt SBOM", async () => {
  const { state, api } = server();
  state.failAfter = "POST releases";
  await assert.rejects(publishImage(api, sbom("1")), /Interrupted/);
  await assert.rejects(
    publishImage(api, sbom("2")),
    /Validated asset is unavailable/,
  );
  assert.equal(state.assets.length, 0);
  await publishImage(api, sbom("1"));
  assert.equal(state.release.draft, false);
});

test("a failed SBOM upload does not promote the image", async () => {
  const { state, api } = server();
  state.failAfter =
    "POST https://uploads.github.com/test?name=kairos-fedora-sbom.cdx.json";
  let promoted = false;
  await assert.rejects(
    publishImage(api, sbom("1"), async () => {
      promoted = true;
    }),
    /Interrupted/,
  );
  assert.equal(promoted, false);
  assert.equal(state.release.draft, true);
});

test("an image candidate without a tested digest stops before any write", async () => {
  const { state, api } = server();
  await assert.rejects(
    publishRelease({
      api,
      candidate: image,
      assets: sbom("1"),
      imageDigest: "",
      promote: () => assert.fail("unexpected image promotion"),
    }),
    /Missing tested image digest/,
  );
  assert.equal(state.tag, null);
  assert.equal(state.release, null);
  assert(state.operations.every((operation) => operation.startsWith("GET ")));
});

// A release that exists without a body cannot carry a receipt, so the guard
// asks for one instead of reading a missing value.
test("an existing release without a body stops before any write", async () => {
  const { state, api } = server();
  await publishRelease({ api, candidate, assets });
  state.release.body = undefined;
  state.operations = [];
  await assert.rejects(publishRelease({ api, candidate, assets }), {
    message: "Existing release has no validation receipt",
  });
  assert(
    state.operations.every((operation) => operation.startsWith("GET ")),
    state.operations.join(", "),
  );
  assert.equal(state.release.draft, false);
});

test("a receipt that names another candidate stops recovery before any write", async () => {
  const { state, api } = server();
  await publishRelease({ api, candidate, assets });
  state.release.body = receiptBody({ sha: "b".repeat(40) });
  state.operations = [];
  await assert.rejects(recoverPublishedRelease({ api, candidate }), {
    message: "Existing release identifies a different candidate",
  });
  assert(
    state.operations.every((operation) => operation.startsWith("GET ")),
    state.operations.join(", "),
  );
  assert.deepEqual(state.labels, ["autorelease: tagged"]);
});

test("a receipt that names a different candidate stops recovery before any write", async () => {
  const { state, api } = server();
  await publishRelease({ api, candidate, assets });
  state.operations = [];
  const record = Buffer.from(
    JSON.stringify({
      tag: candidate.tag,
      sha: "b".repeat(40),
      project: candidate.project,
      version: candidate.version,
      pr: 99,
      imageDigest: "",
      assets: [],
    }),
  ).toString("base64");
  state.release.body = `Notes\n\n<!-- config-release: ${record} -->`;
  await assert.rejects(
    publishRelease({ api, candidate, assets }),
    /identifies a different candidate/,
  );
  assert(state.operations.every((operation) => operation.startsWith("GET ")));
});

test("an image receipt without a digest stops recovery before any write", async () => {
  const { state, api } = server();
  await publishRelease({
    api,
    candidate: image,
    assets: sbom("1"),
    imageDigest: `sha256:${"1".repeat(64)}`,
    promote: async () => {},
  });
  state.operations = [];
  const record = Buffer.from(
    JSON.stringify({
      tag: image.tag,
      sha: image.sha,
      project: image.project,
      version: image.version,
      pr: image.pr,
      imageDigest: "",
      assets: [],
    }),
  ).toString("base64");
  state.release.body = `Notes\n\n<!-- config-release: ${record} -->`;
  await assert.rejects(
    publishRelease({
      api,
      candidate: image,
      assets: sbom("1"),
      imageDigest: `sha256:${"1".repeat(64)}`,
      promote: () => assert.fail("unexpected image promotion"),
    }),
    /no tested image digest/,
  );
  assert(state.operations.every((operation) => operation.startsWith("GET ")));
});
