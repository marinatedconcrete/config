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
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// wait_for_webui and submit_install talk to the Kairos installer web UI. No
// test called the two helpers. `wait_for_webui` fails when the installer VM
// exits, when the page is not the installer, and when the deadline passes.
// `submit_install` stops the script when the cloud config validation returns
// text, and it continues when the install connection ends early. These tests
// use a fake curl that writes files and exits with a given status. The tests
// need no QEMU, no VM, and no network.
//
// The fake curl reads its own arguments, so a wrong URL or a wrong output path
// fails a test. The harness takes the functions of e2e.sh and sets each
// setting to a temporary directory. It does not run main().

const here = dirname(fileURLToPath(import.meta.url));
const start_line = "log() {";
const end_line = "main() {";

function harness(dir) {
  const lines = readFileSync(join(here, "e2e.sh"), "utf8").split("\n");
  const start = lines.indexOf(start_line);
  const end = lines.indexOf(end_line);
  if (start === -1 || end === -1) {
    throw new Error(
      `e2e.sh has no "${start_line}" line or no "${end_line}" line.`,
    );
  }
  return [
    "set -euo pipefail",
    ...lines.slice(start, end - 1),
    `script_dir="${dir}"`,
    `repo_root="${dir}"`,
    `E2E_WORKDIR="${dir}/work"`,
    'logs_dir="${E2E_WORKDIR}/logs"',
    "E2E_WEBUI_PORT=18080",
    'E2E_BOOT_TIMEOUT="5s"',
    `cloud_config="${dir}/work/install-cloud-config.yaml"`,
    'qemu_pid=""',
    "",
  ].join("\n");
}

function prepare() {
  const dir = mkdtempSync(join(tmpdir(), "webui-install-"));
  mkdirSync(join(dir, "work", "logs"), { recursive: true });
  writeFileSync(
    join(dir, "work", "install-cloud-config.yaml"),
    "hostname: kairos-fedora-e2e\n",
  );
  return dir;
}

// The fake curl writes the plan for each URL. The FAKE_CURL_MODE variable picks
// the response for the index page: a page with the wizard, another page, or a
// failed request. The install request exits with a given status.
function fakeCurl(dir) {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    join(bin, "curl"),
    [
      "#!/usr/bin/env bash",
      "output=",
      "url=",
      "post=0",
      "prev=",
      'for arg in "$@"; do',
      '  case "$arg" in',
      '    -o | --output) output="$2"; prev="-o"; shift 2; continue ;;',
      "    -X) post=1 ;;",
      '    http://* | https://*) url="$arg" ;;',
      "  esac",
      '  prev="$arg"',
      "  shift",
      "done",
      'printf "%s\\n" "${url}" >> "${FAKE_CURL_LOG}"',
      'case "$url" in',
      "  */validate)",
      '    if [[ "${FAKE_CURL_REJECT:-}" == "1" ]]; then printf "bad cloud config\\n"; fi',
      "    exit 0",
      "    ;;",
      "  */install)",
      '    printf "<html>install</html>\\n"',
      '    exit "${FAKE_CURL_INSTALL_STATUS:-0}"',
      "    ;;",
      "esac",
      'page="<html><script src=\\"/wizard.js\\"></script></html>"',
      'if [[ "${FAKE_CURL_MODE:-wizard}" == "other" ]]; then page="<html>other</html>"; fi',
      'if [[ -n "${output}" ]]; then printf "%s\\n" "$page" > "${output}"; else printf "%s\\n" "$page"; fi',
      'exit "${FAKE_CURL_PAGE_STATUS:-0}"',
      "",
    ].join("\n"),
  );
  chmodSync(join(bin, "curl"), 0o755);
}

function run(dir, body, env) {
  const script = join(dir, "harness.sh");
  writeFileSync(script, harness(dir));
  return spawnSync("bash", ["-c", `source "${script}"\n${body}`], {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${join(dir, "bin")}:${process.env.PATH}`,
      FAKE_CURL_LOG: join(dir, "curl.log"),
      ...env,
    },
  });
}

const urlsOf = (dir) =>
  readFileSync(join(dir, "curl.log"), "utf8").trim().split("\n");

test("a page with the wizard ends the wait at once", () => {
  const dir = prepare();
  try {
    fakeCurl(dir);
    const result = run(dir, "wait_for_webui");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      result.stderr,
      "==> Waiting for Kairos WebUI at http://127.0.0.1:18080/\n",
    );
    assert.deepEqual(urlsOf(dir), ["http://127.0.0.1:18080/"]);
    assert.match(
      readFileSync(join(dir, "work", "logs", "webui-index.html"), "utf8"),
      /wizard\.js/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The page must be the installer. A web server that answers with another page
// must not pass the wait.
test("a page without the wizard stops the script", () => {
  const dir = prepare();
  try {
    fakeCurl(dir);
    const result = run(dir, "wait_for_webui", { FAKE_CURL_MODE: "other" });
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.match(
      result.stderr,
      /ERROR: WebUI responded but the installer wizard was not found/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a page request that fails keeps the wait and the deadline stops it", () => {
  const dir = prepare();
  try {
    fakeCurl(dir);
    const result = run(dir, "wait_for_webui", { FAKE_CURL_PAGE_STATUS: "22" });
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.match(
      result.stderr,
      /ERROR: WebUI did not become reachable before 5s/,
    );
    assert.deepEqual(urlsOf(dir), ["http://127.0.0.1:18080/"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A QEMU process that has ended cannot serve the web UI. The helper reads the
// exit status and stops, so a broken VM does not wait for the full deadline.
test("an installer VM that has ended stops the wait", () => {
  const dir = prepare();
  try {
    fakeCurl(dir);
    const result = run(
      dir,
      'sleep 0.01 &\nqemu_pid=$!\nwait "$qemu_pid" || true\nwait_for_webui',
      { FAKE_CURL_PAGE_STATUS: "22" },
    );
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.match(
      result.stderr,
      /ERROR: QEMU installer VM exited before WebUI became reachable/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a validation that returns no text submits the install", () => {
  const dir = prepare();
  try {
    fakeCurl(dir);
    const result = run(dir, "submit_install");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      result.stderr,
      [
        "==> Validating generated cloud-config through the WebUI",
        "==> Submitting WebUI install to /dev/vda",
        "",
      ].join("\n"),
    );
    assert.deepEqual(urlsOf(dir), [
      "http://127.0.0.1:18080/validate",
      "http://127.0.0.1:18080/install",
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a validation that returns text stops the script", () => {
  const dir = prepare();
  try {
    fakeCurl(dir);
    const result = run(dir, "submit_install", { FAKE_CURL_REJECT: "1" });
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.match(
      result.stderr,
      /ERROR: Kairos rejected generated cloud-config: bad cloud config/,
    );
    assert.deepEqual(urlsOf(dir), ["http://127.0.0.1:18080/validate"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The installer VM powers off during the install request, so the connection can
// end early. That is the expected end, and the script continues to the wait.
test("an install connection that ends early does not stop the script", () => {
  const dir = prepare();
  try {
    fakeCurl(dir);
    const result = run(dir, "submit_install", {
      FAKE_CURL_INSTALL_STATUS: "52",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.match(
      result.stderr,
      /==> Install submission connection ended early; continuing to wait for VM poweroff/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
