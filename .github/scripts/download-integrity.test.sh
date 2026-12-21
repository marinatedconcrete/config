#!/usr/bin/env bash
# Test that each build script checks the hash of a download before it uses the file.
# A fake curl serves the files. Fake install, mv, dnf and brew commands record the calls.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "${work}"' EXIT

total=0
failed=0

expect_equal() {
  total=$((total + 1))
  if [[ "$3" == "$2" ]]; then
    printf 'ok   %s\n' "$1"
  else
    failed=$((failed + 1))
    printf "FAIL %s\n     expected '%s', found '%s'\n" "$1" "$2" "$3"
  fi
}

# Read the value that follows a flag in a recorded call. The ssh-keygen and
# sshd stubs write "$*", so the words in the log are the arguments in order. A
# partial match is not enough: "-t ed25519-sk" holds "-t ed25519", and a path
# with a suffix holds the path.
call_value() {
  awk -v flag="$2" 'NR == 1 { for (i = 1; i < NF; i++) if ($i == flag) { print $(i + 1); exit } }' <<< "$1"
}

mkdir -p "${work}/bin" "${work}/fixtures" "${work}/prefix/bin"

cat > "${work}/bin/curl" <<'STUB'
#!/usr/bin/env bash
output=""
url=""
while (($# > 0)); do
  case "$1" in
    -o | --output) output="$2"; shift 2 ;;
    -*) shift ;;
    *) url="$1"; shift ;;
  esac
done
printf '%s\n' "${url}" >> "${FAKE_LOG}/urls"
file="${FAKE_FIXTURES}/$(basename "${url}")"
[[ -f "${file}" ]] || exit 22
# An interrupted transfer writes a partial file and exits non-zero.
if [[ "${FAKE_CURL_INTERRUPT:-}" == "1" ]]; then
  printf 'partial' > "${output}"
  exit 28
fi
if [[ -n "${output}" ]]; then cp "${file}" "${output}"; else cat "${file}"; fi
STUB
# Each stub writes one call on one line. It writes the name of the tool, then
# each argument on its own line with a "> " prefix. An empty argument keeps its
# line, so the test can read the argument boundaries back.
for name in install mv dnf; do
  cat > "${work}/bin/${name}" <<'STUB'
#!/usr/bin/env bash
{
  printf '%s\n' "$(basename "$0")"
  for arg in "$@"; do printf '> %s\n' "${arg}"; done
} >> "${FAKE_LOG}/$(basename "$0")"
STUB
done
cat > "${work}/prefix/bin/brew" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "${FAKE_LOG}/brew"
STUB
chmod +x "${work}"/bin/* "${work}/prefix/bin/brew"

version_of() {
  sed -n "s/^$2=//p" "$1"
}

# Run a script with the fake commands. The first argument is the script path.
run_script() {
  rm -rf "${work}/log"
  mkdir -p "${work}/log"
  local status=0
  FAKE_LOG="${work}/log" FAKE_FIXTURES="${work}/fixtures" HOMEBREW_PREFIX="${work}/prefix" \
    PATH="${work}/bin:${PATH}" bash "$1" > "${work}/log/output" 2>&1 || status=$?
  printf '%s' "${status}"
}

installed() {
  if [[ -s "${work}/log/$1" ]]; then printf yes; else printf no; fi
}

# Make a tarball that holds one executable file in the directory $3.
make_tarball() {
  local dir="${work}/tar-src"
  rm -rf "${dir}"
  mkdir -p "${dir}/$3"
  printf '#!/bin/sh\n' > "${dir}/$3/$2"
  if [[ "$3" == . ]]; then
    tar -czf "$1" -C "${dir}" "$2"
  else
    tar -czf "$1" -C "${dir}" "$3/$2"
  fi
}

tamper() {
  printf 'tampered' >> "$1"
}

check_tool() {
  local name="$1" script="$2" status

  rm -f "${work}"/fixtures/*
  "setup_${name}" good
  status="$(run_script "${script}")"
  expect_equal "${name}: a download with a matching hash is installed" "0 yes" "${status} $(installed "${INSTALL_LOG}")"

  rm -f "${work}"/fixtures/*
  "setup_${name}" bad
  status="$(run_script "${script}")"
  if [[ "${status}" != 0 ]]; then status=nonzero; fi
  expect_equal "${name}: a download with a wrong hash is rejected" "nonzero no" "${status} $(installed "${INSTALL_LOG}")"

  rm -f "${work}"/fixtures/*
  "setup_${name}" none
  status="$(run_script "${script}")"
  if [[ "${status}" != 0 ]]; then status=nonzero; fi
  expect_equal "${name}: a missing hash file is rejected" "nonzero no" "${status} $(installed "${INSTALL_LOG}")"
}

# Each setup function writes the fixtures. The argument is good, bad, or none.
# The bad mode changes the artifact after the hash file is written.
# The none mode writes no hash file.

setup_helm() {
  local script="${ROOT}/.devcontainer/build_files/packages/helm.sh" v archive
  v="$(version_of "${script}" HELM_VERSION)"
  archive="${work}/fixtures/helm-${v}-linux-amd64.tar.gz"
  make_tarball "${archive}" helm linux-amd64
  if [[ "$1" != none ]]; then
    (cd "${work}/fixtures" && sha256sum "$(basename "${archive}")" > "$(basename "${archive}").sha256sum")
  fi
  if [[ "$1" == bad ]]; then tamper "${archive}"; fi
}

setup_actionlint() {
  local script="${ROOT}/.devcontainer/build_files/packages/actionlint.sh" v archive
  v="$(version_of "${script}" ACTIONLINT_VERSION)"
  archive="${work}/fixtures/actionlint_${v}_linux_amd64.tar.gz"
  make_tarball "${archive}" actionlint .
  if [[ "$1" != none ]]; then
    (cd "${work}/fixtures" && sha256sum "$(basename "${archive}")" > "actionlint_${v}_checksums.txt")
  fi
  if [[ "$1" == bad ]]; then tamper "${archive}"; fi
}

setup_just() {
  local script="${ROOT}/images/devcontainer-base/build_files/packages/just.sh" v archive
  v="$(version_of "${script}" JUST_VERSION)"
  archive="${work}/fixtures/just-${v}-x86_64-unknown-linux-musl.tar.gz"
  make_tarball "${archive}" just .
  if [[ "$1" != none ]]; then
    (cd "${work}/fixtures" && sha256sum "$(basename "${archive}")" > SHA256SUMS)
  fi
  if [[ "$1" == bad ]]; then tamper "${archive}"; fi
}

setup_kubectl() {
  local script="${ROOT}/.devcontainer/build_files/packages/kubectl.sh"
  printf 'kubectl binary' > "${work}/fixtures/kubectl"
  if [[ "$1" != none ]]; then
    sha256sum "${work}/fixtures/kubectl" | cut -d ' ' -f 1 > "${work}/fixtures/kubectl.sha256"
  fi
  if [[ "$1" == bad ]]; then tamper "${work}/fixtures/kubectl"; fi
  : "${script}"
}

setup_minikube() {
  printf 'minikube binary' > "${work}/fixtures/minikube-linux-amd64"
  if [[ "$1" != none ]]; then
    sha256sum "${work}/fixtures/minikube-linux-amd64" | cut -d ' ' -f 1 > "${work}/fixtures/minikube-linux-amd64.sha256"
  fi
  if [[ "$1" == bad ]]; then tamper "${work}/fixtures/minikube-linux-amd64"; fi
}

setup_github_cli() {
  local script="${ROOT}/.devcontainer/build_files/packages/github-cli.sh" v rpm
  v="$(version_of "${script}" GH_VERSION)"
  rpm="${work}/fixtures/gh_${v}_linux_amd64.rpm"
  printf 'rpm package' > "${rpm}"
  if [[ "$1" != none ]]; then
    (cd "${work}/fixtures" && sha256sum "$(basename "${rpm}")" > "gh_${v}_checksums.txt")
  fi
  if [[ "$1" == bad ]]; then tamper "${rpm}"; fi
}

INSTALL_LOG=install
check_tool helm "${ROOT}/.devcontainer/build_files/packages/helm.sh"
check_tool actionlint "${ROOT}/.devcontainer/build_files/packages/actionlint.sh"
check_tool kubectl "${ROOT}/.devcontainer/build_files/packages/kubectl.sh"
check_tool minikube "${ROOT}/.devcontainer/build_files/packages/minikube.sh"
INSTALL_LOG="mv"
check_tool just "${ROOT}/images/devcontainer-base/build_files/packages/just.sh"
INSTALL_LOG=dnf
check_tool github_cli "${ROOT}/.devcontainer/build_files/packages/github-cli.sh"

# Homebrew: a copy of the script has the hash of the test installer.
brew_script="${ROOT}/images/github-runner-ci/build_files/packages/homebrew.sh"
rm -f "${work}"/fixtures/*
printf 'echo installer ran\n' > "${work}/fixtures/install.sh"
good_hash="$(sha256sum "${work}/fixtures/install.sh" | cut -d ' ' -f 1)"
sed "s/^HOMEBREW_INSTALL_SHA256=.*/HOMEBREW_INSTALL_SHA256=\"${good_hash}\"/" "${brew_script}" > "${work}/homebrew-good.sh"
INSTALL_LOG=brew
status="$(run_script "${work}/homebrew-good.sh")"
expect_equal 'homebrew: an installer with a matching hash runs' "0 yes" "${status} $(installed brew)"
printf 'echo changed installer\n' > "${work}/fixtures/install.sh"
status="$(run_script "${work}/homebrew-good.sh")"
if [[ "${status}" != 0 ]]; then status=nonzero; fi
expect_equal 'homebrew: an installer with a wrong hash is rejected' "nonzero no" "${status} $(installed brew)"
expect_equal 'homebrew: the installer URL is pinned to a commit' 0 "$(grep -c '/Homebrew/install/HEAD/' "${brew_script}" || true)"

# Docker: a copy of the script has the hash of the test key.
docker_script="${ROOT}/.devcontainer/build_files/packages/docker.sh"
rm -f "${work}"/fixtures/*
printf 'test key\n' > "${work}/fixtures/gpg"
good_hash="$(sha256sum "${work}/fixtures/gpg" | cut -d ' ' -f 1)"
mkdir -p "${work}/etc/yum.repos.d" "${work}/etc/pki/rpm-gpg"
sed -e "s/^DOCKER_GPG_SHA256=.*/DOCKER_GPG_SHA256=\"${good_hash}\"/" -e "s#/etc/#${work}/etc/#g" "${docker_script}" > "${work}/docker-good.sh"
INSTALL_LOG=dnf
status="$(run_script "${work}/docker-good.sh")"
expect_equal 'docker: a key with a matching hash is installed' "0 yes" "${status} $(installed dnf)"
printf 'changed key\n' > "${work}/fixtures/gpg"
status="$(run_script "${work}/docker-good.sh")"
if [[ "${status}" != 0 ]]; then status=nonzero; fi
expect_equal 'docker: a key with a wrong hash is rejected' "nonzero no" "${status} $(installed dnf)"

# init.sh: a copy of the script uses the test key and keys paths.
init_script="${ROOT}/images/vscode-ssh-server/root/init.sh"
printf 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITest fixture key\n' > "${work}/fixtures/keys.txt"
good_hash="$(sha256sum "${work}/fixtures/keys.txt" | cut -d ' ' -f 1)"
mkdir -p "${work}/ssh" "${work}/usr/sbin"
cat > "${work}/bin/ssh-keygen" <<'STUB'
#!/bin/bash
printf '%s\n' "$*" >> "${FAKE_LOG}/ssh-keygen"
STUB
cat > "${work}/usr/sbin/sshd" <<'STUB'
#!/bin/bash
printf '%s\n' "$*" >> "${FAKE_LOG}/sshd"
STUB
chmod +x "${work}/bin/ssh-keygen" "${work}/usr/sbin/sshd"
# init.sh moves the temp file into place, so the fake mv (used to record calls
# for the build-package checks above) must be removed for this case.
rm -f "${work}/bin/mv"
sed -e "s#/config/ssh_host_ed25519_key#${work}/ssh/ssh_host_ed25519_key#" \
       -e "s#/home/dev/.ssh/authorized_keys#${work}/ssh/authorized_keys#" \
       -e "s#^/usr/sbin/sshd#${work}/usr/sbin/sshd#" \
       "${init_script}" > "${work}/init-stub.sh"

run_init() {
  rm -rf "${work}/log"
  mkdir -p "${work}/log"
  rm -f "${work}/ssh/authorized_keys" "${work}/ssh/authorized_keys.tmp.*"
  local status=0
  FAKE_LOG="${work}/log" FAKE_FIXTURES="${work}/fixtures" \
    FAKE_CURL_INTERRUPT="${FAKE_CURL_INTERRUPT:-}" \
    PATH="${work}/bin:${PATH}" \
    AUTHORIZED_KEYS_URL="http://auth.test/keys.txt" \
    AUTHORIZED_KEYS_SHA256="$1" \
    bash "${work}/init-stub.sh" > "${work}/log/output" 2>&1 || status=$?
  printf '%s' "${status}"
}

leftover_tmp() {
  if ls "${work}/ssh/authorized_keys.tmp."* > /dev/null 2>&1; then printf yes; else printf no; fi
}

keys_kept() {
  if [[ -s "${work}/ssh/authorized_keys" ]]; then printf yes; else printf no; fi
}

# The host key branch has no other test. The stub ssh-keygen records its
# arguments, so the test can show that a missing key is generated with the
# arguments that the container needs, and that an existing key is not replaced.
host_key_path="${work}/ssh/ssh_host_ed25519_key"
keygen_calls() {
  if [[ -s "${work}/log/ssh-keygen" ]]; then cat "${work}/log/ssh-keygen"; fi
}
sshd_calls() {
  if [[ -s "${work}/log/sshd" ]]; then cat "${work}/log/sshd"; fi
}

rm -f "${host_key_path}"
status="$(run_init "${good_hash}")"
expect_equal 'init.sh: a run with no host key exits cleanly' "0 yes" "${status} $(keys_kept)"
expect_equal 'init.sh: a missing host key is generated with ed25519' \
  ed25519 "$(call_value "$(keygen_calls)" -t)"
expect_equal 'init.sh: a missing host key is written to the configuration path' \
  "${host_key_path}" "$(call_value "$(keygen_calls)" -f)"
expect_equal 'init.sh: sshd uses the host key in the configuration directory' \
  "${host_key_path}" "$(call_value "$(sshd_calls)" -h)"
printf 'existing host key\n' > "${host_key_path}"
status="$(run_init "${good_hash}")"
expect_equal 'init.sh: an existing host key exits cleanly' "0 yes" "${status} $(keys_kept)"
expect_equal 'init.sh: an existing host key is not generated again' '' "$(keygen_calls)"

status="$(run_init "${good_hash}")"
expect_equal 'init.sh: a download with a matching hash is kept' "0 yes" "${status} $(keys_kept)"
printf 'tampered key\n' > "${work}/fixtures/keys.txt"
status="$(run_init "${good_hash}")"
if [[ "${status}" != 0 ]]; then status=nonzero; fi
expect_equal 'init.sh: a download with a wrong hash is rejected' "nonzero no" "${status} $(keys_kept)"
printf 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITest fixture key\n' > "${work}/fixtures/keys.txt"
status="$(run_init "")"
expect_equal 'init.sh: no hash set keeps the current behavior' "0 yes" "${status} $(keys_kept)"

# An interrupted transfer must not leave the destination or a temp file
# behind, and a later retry must be able to install the keys.
printf 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITest fixture key\n' > "${work}/fixtures/keys.txt"
FAKE_CURL_INTERRUPT=1
status="$(run_init "${good_hash}")"
if [[ "${status}" != 0 ]]; then status=nonzero; fi
expect_equal 'init.sh: an interrupted transfer leaves the destination absent' "nonzero no no" "${status} $(keys_kept) $(leftover_tmp)"
FAKE_CURL_INTERRUPT=
status="$(run_init "${good_hash}")"
expect_equal 'init.sh: a restart after an interrupted transfer installs the keys' "0 yes" "${status} $(keys_kept)"

# Pre-provisioned keys: an existing destination is kept and no download runs.
rm -rf "${work}/log"
mkdir -p "${work}/log"
rm -f "${work}/ssh/authorized_keys" "${work}/ssh/authorized_keys.tmp.*"
printf 'ssh-ed25519 pre-provisioned key\n' > "${work}/ssh/authorized_keys"
FAKE_LOG="${work}/log" FAKE_FIXTURES="${work}/fixtures" FAKE_CURL_INTERRUPT="" \
  PATH="${work}/bin:${PATH}" \
  AUTHORIZED_KEYS_URL="http://auth.test/keys.txt" \
  AUTHORIZED_KEYS_SHA256="${good_hash}" \
  bash "${work}/init-stub.sh" > "${work}/log/output" 2>&1
status=$?
expect_equal 'init.sh: a pre-provisioned keys file is kept' "0" "${status}"
keys_pre="$(cat "${work}/ssh/authorized_keys")"
expect_equal 'init.sh: the pre-provisioned keys file is unchanged' "$(printf 'ssh-ed25519 pre-provisioned key\n')" "${keys_pre}"
if [[ -s "${work}/log/urls" ]]; then downloaded=yes; else downloaded=no; fi
expect_equal 'init.sh: no download runs when keys are pre-provisioned' "no" "${downloaded}"

# The package scripts run during an image build. The fake dnf shows the calls,
# and the test reads them. A step that runs a script under /ctx/packages prints
# a step line to the same log, so the test can check that the step ran. Each
# package list is written again below: a package that leaves a script must also
# leave this test, so a lost package fails a check.
run_packages() {
  rm -rf "${work}/log"
  mkdir -p "${work}/log"
  local status=0
  FAKE_LOG="${work}/log" PATH="${work}/bin:${PATH}" \
    bash "$1" > "${work}/log/output" 2>&1 || status=$?
  printf '%s' "${status}"
}

# Print a copy of the package script at $1. Each line that runs a script under
# /ctx/packages writes a step line to the dnf log, and the test reads that line
# as the call. A line that no longer runs a step prints no step line, so the
# test fails.
replace_steps() {
  # The ${FAKE_LOG} below must stay literal in the generated script.
  # shellcheck disable=SC2016
  sed -e 's#^/ctx/packages/\(.*\)$#printf "step:/ctx/packages/\1\\n" >> "${FAKE_LOG}/dnf"#' "$1"
}

# Print the arguments of the dnf call with operation $1. $2 is the call number
# among the calls of that operation. Each argument goes on its own line.
dnf_call_args() {
  awk -v operation="$1" -v wanted="${2:-1}" '
    $0 == "dnf" { in_call = 1; op = ""; next }
    in_call && /^> / {
      arg = substr($0, 3)
      if (op == "") {
        op = arg
        if (op == operation) calls = calls + 1
        next
      }
      if (op == operation && calls == wanted) print arg
      next
    }
    { in_call = 0 }
  ' "${work}/log/dnf"
}

# Print the number of dnf calls with operation $1.
dnf_call_count() {
  awk -v operation="$1" '
    $0 == "dnf" { in_call = 1; op = ""; next }
    in_call && /^> / {
      if (op == "" && substr($0, 3) == operation) count = count + 1
      op = substr($0, 3)
      next
    }
    { in_call = 0 }
    END { print count + 0 }
  ' "${work}/log/dnf"
}

# Print yes when the step at $1 ran after an install call, and no if the step
# did not run or ran before a later install call.
step_after_install() {
  awk -v marker="step:$1" '
    $0 == "dnf" { in_call = 1; first = 1; next }
    in_call && /^> / {
      if (first && substr($0, 3) == "install") { installed = 1; ok = 0 }
      first = 0
      next
    }
    $0 == marker { ok = installed }
    { in_call = 0 }
    END { printf "%s\n", ok ? "yes" : "no" }
  ' "${work}/log/dnf"
}

# Print yes when the log holds a dnf call of $1 with the whole argument $2.
dnf_has_arg() {
  awk -v operation="$1" -v wanted="$2" '
    $0 == "dnf" { in_call = 1; op = ""; next }
    in_call && /^> / {
      arg = substr($0, 3)
      if (op == "") { op = arg; next }
      if (op == operation && arg == wanted) found = 1
      next
    }
    { in_call = 0 }
    END { printf "%s\n", found ? "yes" : "no" }
  ' "${work}/log/dnf"
}

# Print the sorted arguments of an install call with the packages in "$@".
expected_install_args() {
  printf '%s\n' -y --setopt=install_weak_deps=False "$@" | sort
}

devcontainer_script="${ROOT}/images/devcontainer-base/build_files/packages.sh"
devcontainer_packages=(
  curl gzip tar
  libatomic bind-utils iproute iputils coreutils jq ripgrep sudo watch
  diffutils git kcov vim
)
replace_steps "${devcontainer_script}" > "${work}/devcontainer-packages.sh"
status="$(run_packages "${work}/devcontainer-packages.sh")"
expect_equal 'devcontainer packages: a run exits cleanly' 0 "${status}"
expect_equal 'devcontainer packages: the script makes one install call' 1 \
  "$(dnf_call_count install)"
devcontainer_install="$(dnf_call_args install 1)"
expect_equal 'devcontainer packages: the install call keeps weak deps off' yes \
  "$(dnf_has_arg install --setopt=install_weak_deps=False)"
expect_equal 'devcontainer packages: the install call has -y' yes \
  "$(dnf_has_arg install -y)"
expect_equal 'devcontainer packages: the install arguments are exact' \
  "$(expected_install_args "${devcontainer_packages[@]}")" \
  "$(printf '%s\n' "${devcontainer_install}" | sort)"
expect_equal 'devcontainer packages: the step after install runs' yes \
  "$(step_after_install /ctx/packages/just.sh)"

buildah_script="${ROOT}/images/buildah-action-runner/build_files/packages.sh"
buildah_packages=(curl jq nodejs)
replace_steps "${buildah_script}" > "${work}/buildah-packages.sh"
status="$(run_packages "${work}/buildah-packages.sh")"
expect_equal 'buildah runner packages: a run exits cleanly' 0 "${status}"
expect_equal 'buildah runner packages: the script makes one install call' 1 \
  "$(dnf_call_count install)"
buildah_install="$(dnf_call_args install 1)"
expect_equal 'buildah runner packages: the install call keeps weak deps off' yes \
  "$(dnf_has_arg install --setopt=install_weak_deps=False)"
expect_equal 'buildah runner packages: the install call has -y' yes \
  "$(dnf_has_arg install -y)"
expect_equal 'buildah runner packages: the install arguments are exact' \
  "$(expected_install_args "${buildah_packages[@]}")" \
  "$(printf '%s\n' "${buildah_install}" | sort)"
expect_equal 'buildah runner packages: no dnf upgrade runs' 0 \
  "$(dnf_call_count upgrade)"
expect_equal 'buildah runner packages: no dnf group install runs' 0 \
  "$(dnf_call_count group)"

runner_script="${ROOT}/images/github-runner-ci/build_files/packages.sh"
runner_packages=(
  bash bubblewrap ca-certificates file findutils jq procps-ng ripgrep
  shadow-utils ShellCheck unzip which xz yq
)
# The last line of the script runs /ctx/packages/homebrew.sh.
replace_steps "${runner_script}" > "${work}/runner-packages.sh"
status="$(run_packages "${work}/runner-packages.sh")"
expect_equal 'runner packages: a run exits cleanly' 0 "${status}"
expect_equal 'runner packages: a run makes one install call' 1 \
  "$(dnf_call_count install)"
runner_install="$(dnf_call_args install 1)"
expect_equal 'runner packages: the install call keeps weak deps off' yes \
  "$(dnf_has_arg install --setopt=install_weak_deps=False)"
expect_equal 'runner packages: the install call has -y' yes \
  "$(dnf_has_arg install -y)"
expect_equal 'runner packages: the install arguments are exact' \
  "$(expected_install_args "${runner_packages[@]}")" \
  "$(printf '%s\n' "${runner_install}" | sort)"
expect_equal 'runner packages: a run upgrades the base image' '-y' \
  "$(dnf_call_args upgrade 1)"
expect_equal 'runner packages: a run installs the development-tools group' \
  "$(printf '%s\n' install -y development-tools)" \
  "$(dnf_call_args group 1)"
expect_equal 'runner packages: the homebrew step runs after install' yes \
  "$(step_after_install /ctx/packages/homebrew.sh)"

printf '%d of %d checks failed\n' "${failed}" "${total}"
((failed == 0))
