import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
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
// use a fake curl that writes the page file and exits with a given status. The
// tests need no QEMU, no VM, and no network.
//
// The fake curl reads its own arguments and writes one log line for each
// request with the URL and each form field, so a wrong URL, a wrong output
// path, or a field on the wrong request fails a test. The harness takes the
// functions of e2e.sh and sets each setting to a temporary directory. It does
// not run main().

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
    // A fake that ends a request at once does not give the wait a deadline
    // loop with time in it. FAKE_SLEEP makes each sleep of a loop body count
    // five seconds of SECONDS, so a wait retries and then stops at its
    // deadline without a real wait.
    'if [[ -n "${FAKE_SLEEP:-}" ]]; then',
    "    sleep() { SECONDS=$((SECONDS + 5)); }",
    "fi",
    ...lines.slice(start, end - 1),
    `script_dir="${dir}"`,
    `repo_root="${dir}"`,
    `E2E_WORKDIR="${dir}/work"`,
    'logs_dir="${E2E_WORKDIR}/logs"',
    "E2E_WEBUI_PORT=18080",
    'E2E_BOOT_TIMEOUT="${E2E_BOOT_TIMEOUT:-5s}"',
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

// The fake curl writes one log line for each request. A line holds the URL of
// the request and each form field after a "|", so a test reads the request that
// the helper sent. A field belongs to the request of its own line, so the
// validate form and the install form cannot stand in for each other. The
// FAKE_CURL_MODE variable picks the index page: the wizard, another page, one
// failed request, or failed requests.
function fakeCurl(dir) {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    join(bin, "curl"),
    [
      "#!/usr/bin/env bash",
      "output=",
      "url=",
      "fields=()",
      "while (( $# )); do",
      '  case "$1" in',
      '    -o | --output) output="$2"; shift 2 ;;',
      '    -F | --form | --data-urlencode) fields+=("$2"); shift 2 ;;',
      "    --fail | --silent | --show-error | --location) shift ;;",
      '    http://* | https://*) url="$1"; shift ;;',
      "    *) shift ;;",
      "  esac",
      "done",
      'line="${url:-unknown}"',
      'for field in "${fields[@]}"; do line="${line} | ${field}"; done',
      'printf "%s\\n" "$line" >> "${FAKE_CURL_LOG}"',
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
      'if [[ "${FAKE_CURL_MODE:-wizard}" == "fail-once" && ! -f "${FAKE_CURL_LOG}.failed" ]]; then',
      '    : > "${FAKE_CURL_LOG}.failed"',
      "    exit 22",
      "fi",
      'if [[ -n "${output}" ]]; then printf "%s\\n" "$page" > "${output}"; else printf "%s\\n" "$page"; fi',
      'exit "${FAKE_CURL_PAGE_STATUS:-0}"',
      "",
    ].join("\n"),
  );
  chmodSync(join(bin, "curl"), 0o755);
}

function harnessScript(dir) {
  const script = join(dir, "harness.sh");
  if (!existsSync(script)) writeFileSync(script, harness(dir));
  return script;
}

function run(dir, body, env) {
  return spawnSync("bash", ["-c", `source "${harnessScript(dir)}"\n${body}`], {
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

// Each log line is one request: its URL, then each form field in order.
const requestsOf = (dir) => {
  const log = join(dir, "curl.log");
  if (!existsSync(log)) return [];
  return readFileSync(log, "utf8").trimEnd().split("\n");
};

const urlsOf = (dir) => requestsOf(dir).map((line) => line.split(" | ")[0]);

const fieldsOf = (dir, url) =>
  requestsOf(dir)
    .filter((line) => line.startsWith(`${url} | `))
    .flatMap((line) => line.split(" | ").slice(1));

test("a page with the wizard ends the wait at once", () => {
  const dir = prepare();
  try {
    fakeCurl(dir);
    const result = run(dir, "wait_for_webui");
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /Waiting for Kairos WebUI at/);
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
    const result = run(dir, "wait_for_webui", {
      FAKE_CURL_PAGE_STATUS: "22",
      FAKE_SLEEP: "1",
      E2E_BOOT_TIMEOUT: "10s",
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stderr);
    assert.match(
      result.stderr,
      /ERROR: WebUI did not become reachable before 10s/,
    );
    // The wait retried past the first failure: at least two requests were made
    // before the deadline passed, so the helper retries instead of stopping
    // on the first connection error.
    assert.ok(
      urlsOf(dir).length >= 2,
      `expected at least 2 requests, got ${urlsOf(dir).length}`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A request that fails once must not end the wait. The fake fails the first
// request and answers the next one with the wizard, so a wait that stops on a
// failure cannot reach the second request.
test("a page request that fails once does not end the wait", () => {
  const dir = prepare();
  try {
    fakeCurl(dir);
    const result = run(dir, "wait_for_webui", {
      FAKE_CURL_MODE: "fail-once",
      FAKE_SLEEP: "1",
      E2E_BOOT_TIMEOUT: "10s",
    });
    // A retry reaches the wizard. A loop that ends on the first failure ends
    // at its deadline, so the deadline message and the request count separate
    // the two, and the exit status stays 0 for both.
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(
      result.stderr,
      /did not become reachable/,
      "the wait must reach the wizard instead of its deadline",
    );
    assert.equal(
      urlsOf(dir).length,
      2,
      "the wait must send the request again after the failure",
    );
    assert.match(
      readFileSync(join(dir, "work", "logs", "webui-index.html"), "utf8"),
      /wizard\.js/,
    );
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
    assert.match(
      result.stderr,
      /Validating generated cloud-config through the WebUI/,
    );
    assert.match(result.stderr, /Submitting WebUI install to \/dev\/vda/);
    assert.deepEqual(urlsOf(dir), [
      "http://127.0.0.1:18080/validate",
      "http://127.0.0.1:18080/install",
    ]);
    // The install request must carry the cloud config, the target device, and
    // the power-off setting. A changed field name would reach the WebUI as the
    // wrong install. The validate request sends `cloud-config=<` and the
    // install request sends `cloud-config@`, so a test reads the install
    // request of its own line and not the log of both requests.
    const installFields = fieldsOf(dir, "http://127.0.0.1:18080/install");
    const validateFields = fieldsOf(dir, "http://127.0.0.1:18080/validate");
    assert.deepEqual(installFields, [
      `cloud-config@${join(dir, "work", "install-cloud-config.yaml")}`,
      "installation-device=/dev/vda",
      "power-off=on",
    ]);
    assert.deepEqual(validateFields, [
      `cloud-config=<${join(dir, "work", "install-cloud-config.yaml")};type=text/plain`,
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
