import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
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

// The github-runner-ci image runs this script as root, from packages.sh. The
// script starts itself again as the runner user, so the Homebrew files belong
// to that user and not to root. No test ran the root branch, and the image
// build needs the base image and a Docker daemon.
//
// The tests copy the script to a temporary directory, because the root branch
// starts "$0" again. The tests put fake id and runuser first on PATH. The test
// environment sets HOME and does not set RUNNER_USER, so the root branch uses
// its default user. A test with uid 0 reads the runuser call. A test with
// another uid reads the install calls. The image job, not this suite, shows
// that the installer succeeds.

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "homebrew.sh");

// Write a fake command. The command writes one line for each call: its name,
// then each argument, all separated by tabs. No argument of the script has a
// tab, so a test reads each argument as a whole value. The command exits with
// the status that the test gives it, so a test can show a failed call.
function fake(base, name, lines, status = 0) {
  const path = join(base, "bin", name);
  const log = [
    "#!/usr/bin/env bash",
    "{",
    `  printf '%s' ${name}`,
    '  for arg in "$@"; do printf "\\t%s" "${arg}"; done',
    '  printf "\\n"',
    '} >> "${CALL_LOG}"',
  ];
  writeFileSync(path, [...log, ...lines, `exit ${status}`, ""].join("\n"));
  chmodSync(path, 0o755);
}

// Make a directory with a bin directory, a home directory, a Homebrew prefix,
// and a copy of the script. The checksum fake passes by default. A test that
// gives it a nonzero status shows what the script does when the check fails.
function setup(t, uid, { checksumStatus = 0 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "homebrew-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const path of ["bin", "home", "brew/bin"]) {
    mkdirSync(join(dir, path), { recursive: true });
  }
  const script = join(dir, "homebrew.sh");
  copyFileSync(source, script);
  // The script reads the uid of id. The test does not record this call, so
  // the log holds only the calls that follow it.
  writeFileSync(
    join(dir, "bin", "id"),
    `#!/usr/bin/env bash\nprintf '%s\\n' ${uid}\n`,
  );
  chmodSync(join(dir, "bin", "id"), 0o755);
  fake(dir, "runuser", []);
  fake(dir, "mktemp", ['printf "%s\\n" "${FAKE_INSTALLER}"']);
  fake(dir, "curl", [
    'printf "%s  %s\\n" "${FAKE_HASH}" "${FAKE_INSTALLER}" >&2',
    'printf "#!/usr/bin/env bash\\nprintf \\"installer\\\\n\\" >> \\"${CALL_LOG}\\"\\n" > "${FAKE_INSTALLER}"',
  ]);
  // The fake check reads the line that the script gives it and records it with
  // the status that it returns. A test reads both, so it knows that the check
  // failed or passed and what file the check covered.
  fake(
    dir,
    "sha256sum",
    [
      "read -r line",
      `printf "sha256sum-check\\t%s\\t%s\\n" "\${line}" ${checksumStatus} >> "\${CALL_LOG}"`,
    ],
    checksumStatus,
  );
  fake(dir, "chmod", []);
  // The script calls brew by its full path, which comes from HOMEBREW_PREFIX.
  fake(join(dir, "brew"), "brew", []);
  return { dir, script };
}

// Run the script with a fixed environment. The test gives every variable, so a
// variable of the test shell, such as RUNNER_USER, cannot change the result.
function run({ dir, script }) {
  return spawnSync("bash", [script], {
    encoding: "utf8",
    env: {
      CALL_LOG: join(dir, "calls.log"),
      FAKE_HASH:
        "34090c61925f5d5c4caca7f1f7089efac33056b1603b4d62b4671d8d22f28fb3",
      FAKE_INSTALLER: join(dir, "install.sh"),
      HOME: join(dir, "home"),
      HOMEBREW_PREFIX: join(dir, "brew"),
      PATH: `${join(dir, "bin")}:/usr/bin:/bin`,
    },
  });
}

// Read the call log. Each call is one object: its name and its arguments. The
// check record has the status that the check returned as its last field.
function calls({ dir }) {
  let text;
  try {
    text = readFileSync(join(dir, "calls.log"), "utf8");
  } catch {
    return [];
  }
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [name, ...args] = line.split("\t");
      return name === "installer" ? { name, args: [] } : { name, args };
    });
}

// Find the index of the first call with a name. The test fails when the
// script made no such call.
function indexOf(log, name) {
  const index = log.findIndex((call) => call.name === name);
  assert.notEqual(index, -1, `the script made no ${name} call`);
  return index;
}

test("root starts the script again with the runner user environment", (t) => {
  const files = setup(t, 0);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const log = calls(files);
  assert.equal(log.length, 1, "the root branch runs no other command");
  const [call] = log;
  assert.equal(call.name, "runuser");
  // The script passes the required options before the command.
  const split = call.args.indexOf("--");
  assert.deepEqual(call.args.slice(0, split), ["-u", "runner"]);
  assert.equal(call.args[split + 1], "env");
  // The script file comes last, so no assignment follows it.
  assert.equal(call.args.at(-1), files.script);
  // Read each ASSIGNMENT=VALUE argument into a map. The command name is last.
  const env = new Map();
  for (const arg of call.args.slice(split + 2, -1)) {
    const index = arg.indexOf("=");
    env.set(arg.slice(0, index), arg.slice(index + 1));
  }
  const prefix = join(files.dir, "brew");
  const path = env.get("PATH") ?? "";
  env.delete("PATH");
  // The prefix bin and sbin directories lead PATH, and the PATH that the
  // script started with follows them.
  assert.deepEqual(path.split(":"), [
    `${prefix}/bin`,
    `${prefix}/sbin`,
    join(files.dir, "bin"),
    "/usr/bin",
    "/bin",
  ]);
  assert.deepEqual([...env].sort(), [
    ["HOME", "/home/runner"],
    ["HOMEBREW_CELLAR", join(prefix, "Cellar")],
    ["HOMEBREW_NO_ANALYTICS", "1"],
    ["HOMEBREW_NO_AUTO_UPDATE", "1"],
    ["HOMEBREW_NO_ENV_HINTS", "1"],
    ["HOMEBREW_PREFIX", prefix],
    ["HOMEBREW_REPOSITORY", join(prefix, "Homebrew")],
    ["LOGNAME", "runner"],
    ["USER", "runner"],
  ]);
});

test("the root branch writes no installer file", (t) => {
  const files = setup(t, 0);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(existsSync(join(files.dir, "install.sh")), false);
});

// The image job shows that the installer succeeds and that brew runs. This
// suite shows the failure path, which the image job cannot show.
test("a failed checksum stops the script before the installer", (t) => {
  const files = setup(t, 1001, { checksumStatus: 1 });
  const result = run(files);
  assert.notEqual(result.status, 0, "the script must fail with the check");
  const log = calls(files);
  // The script checks the downloaded file, and it stops there. No chmod, no
  // installer, and no brew follows a failed check. The record of the check
  // carries the status that the fake returned, so this test shows that the
  // script fails after a check that failed.
  assert.deepEqual(
    log.map((call) => call.name),
    ["mktemp", "curl", "sha256sum", "sha256sum-check"],
  );
  assert.equal(log.at(-1).args.at(-1), "1", "the check returned a failure");
});

// The curl arguments are a list that a test reads by option name, so a new
// installer pin needs no test edit. The checksum fake writes sha256sum-check
// with the line that it read, so a test sees the file name that the check
// covered, and the order of the two calls in the one log.
test("the checksum covers the file that curl wrote", (t) => {
  const files = setup(t, 1001);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const log = calls(files);
  const curl = log[indexOf(log, "curl")];
  // Read the value after an option of the curl call.
  const option = (name) => {
    const index = curl.args.indexOf(name);
    assert.notEqual(index, -1, `curl has no ${name} option`);
    return curl.args[index + 1];
  };
  const output = option("--output");
  assert.equal(output, join(files.dir, "install.sh"));
  const check = log[indexOf(log, "sha256sum-check")];
  // The curl options stay a list, so this test reads them and does not depend
  // on the pinned URL.
  for (const name of ["--fail", "--location", "--show-error", "--silent"]) {
    assert.notEqual(curl.args.indexOf(name), -1, `curl has no ${name} option`);
  }
  // The one URL argument of curl names a full 40-digit commit, so a URL with
  // HEAD, a short pin, or no pin fails here. The test reads the URL itself and
  // not the script value, so a new pin needs no test edit.
  const url = curl.args.find((arg) => arg.startsWith("https://"));
  assert.match(
    url ?? "",
    /^https:\/\/raw\.githubusercontent\.com\/Homebrew\/install\/[0-9a-f]{40}\/install\.sh$/,
    "the URL names a full commit",
  );
  // The check reads the download on standard input, so one of its options
  // tells it to verify. A plain sha256sum hashes the line and exits 0, so
  // this assertion must fail when --check is gone.
  const checkOptions = log[indexOf(log, "sha256sum")].args;
  assert.equal(
    checkOptions.includes("--check") || checkOptions.includes("-c"),
    true,
    "the check asks sha256sum to verify",
  );
  // The record of the check holds "<hash>  <file>" and the status that the
  // check returned. The file must be the output of curl, or the check covers
  // nothing, and a pass means that a mismatch would have stopped the script.
  assert.equal(check.args.length, 2);
  assert.equal(check.args[0].endsWith(`  ${output}`), true);
  assert.equal(check.args[1], "0", "the check returned a pass");
  // The checksum runs first, then the installer, then brew.
  assert.equal(indexOf(log, "sha256sum") < indexOf(log, "installer"), true);
  assert.equal(indexOf(log, "installer") < indexOf(log, "brew"), true);
  // chmod makes the downloaded file executable, and it must run before the
  // installer call, which is that file. brew runs after the installer, the
  // off call then the version.
  const chmodCall = log[indexOf(log, "chmod")];
  assert.deepEqual(chmodCall.args, ["0755", output]);
  assert.equal(indexOf(log, "chmod") < indexOf(log, "installer"), true);
  const brews = log
    .filter((call) => call.name === "brew")
    .map((call) => call.args.join(" "));
  assert.deepEqual(brews, ["analytics off", "--version"]);
});
