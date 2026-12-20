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
// tab, so a test reads each argument as a whole value.
function fake(base, name, lines) {
  const path = join(base, "bin", name);
  const log = [
    "#!/usr/bin/env bash",
    "{",
    `  printf '%s' ${name}`,
    '  for arg in "$@"; do printf "\\t%s" "${arg}"; done',
    '  printf "\\n"',
    '} >> "${CALL_LOG}"',
  ];
  writeFileSync(path, [...log, ...lines, ""].join("\n"));
  chmodSync(path, 0o755);
}

// Make a directory with a bin directory, a home directory, a Homebrew prefix,
// and a copy of the script.
function setup(t, uid) {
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
  fake(dir, "sha256sum", []);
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

// Read the call log. Each call is one object: its name and its arguments.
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

test("the runner user runs the install steps", (t) => {
  const files = setup(t, 1001);
  const result = run(files);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const log = calls(files);
  const installer = join(files.dir, "install.sh");
  assert.deepEqual(log, [
    { name: "mktemp", args: ["--tmpdir", "homebrew-install.XXXXXX.sh"] },
    {
      name: "curl",
      args: [
        "--fail",
        "--location",
        "--show-error",
        "--silent",
        "https://raw.githubusercontent.com/Homebrew/install/e09ddecb4d4f4a3e776c00c62e010276133d1eed/install.sh",
        "--output",
        installer,
      ],
    },
    { name: "sha256sum", args: ["--check"] },
    { name: "chmod", args: ["0755", installer] },
    { name: "installer", args: [] },
    { name: "brew", args: ["analytics", "off"] },
    { name: "brew", args: ["--version"] },
  ]);
});
