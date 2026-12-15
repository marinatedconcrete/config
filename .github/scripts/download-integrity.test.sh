#!/usr/bin/env bash
# Test that each build script checks the hash of a download before it uses the file.
# A fake curl serves the files. Fake install, mv, dnf, brew, id and runuser
# commands record the calls.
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

# home-runner is the HOME of the fake runner user. Some scripts move to HOME,
# and HOME points outside the work directory in a CI job.
mkdir -p "${work}/bin" "${work}/fixtures" "${work}/prefix/bin" "${work}/home-runner"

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
for name in install mv dnf; do
  cat > "${work}/bin/${name}" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "${FAKE_LOG}/$(basename "$0")"
STUB
done
cat > "${work}/prefix/bin/brew" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "${FAKE_LOG}/brew"
STUB
# The identity stubs default to the caller, so the hash checks run the install
# branch. FAKE_UID changes the uid that id reports. FAKE_RUNUSER makes the
# runuser stub exit 1, which a real runuser does when the command fails. The
# id stub calls the real id by its full path, because bin comes first on the
# PATH and the stub would otherwise call itself.
real_id="$(command -v id)"
cat > "${work}/bin/id" <<STUB
#!/usr/bin/env bash
if [[ "\$1" == -u ]]; then printf '%s\n' "\${FAKE_UID:-\$(${real_id} -u)}"; fi
STUB
cat > "${work}/bin/runuser" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "${FAKE_LOG}/runuser"
[[ "${FAKE_RUNUSER:-}" == stop ]] && exit 1
exit 0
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
    HOME="${work}/home-runner" FAKE_UID="" FAKE_RUNUSER="" \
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

# The image builds run the install as root, so the root branch hands the work
# to the runner user. The first argument is stop or continue, and the runuser
# stub exits 1 or 0. A stub that exits 0 acts like a real runuser and like the
# exec: the root process stops at the call, so curl and brew never run as root.
# A future edit that replaces the exec with a plain call runs them, and the
# logs show it.
printf 'echo installer ran\n' > "${work}/fixtures/install.sh"
handoff() {
  rm -rf "${work}/log"
  mkdir -p "${work}/log"
  local status=0
  FAKE_LOG="${work}/log" FAKE_FIXTURES="${work}/fixtures" \
    HOME="${work}/home-runner" FAKE_UID=0 FAKE_RUNUSER="$1" \
    PATH="${work}/bin:${PATH}" RUNNER_USER=runner bash "${work}/homebrew-good.sh" \
    > "${work}/log/output" 2>&1 || status=$?
  if [[ "${status}" != 0 ]]; then status=nonzero; fi
  printf '%s' "${status}"
}
handed_off() {
  local line says=no
  line="$(grep -F -- "-u runner -- env" "${work}/log/runuser" || true)"
  if [[ -n "${line}" ]]; then
    says=yes
    for setting in \
      'HOME=/home/runner' \
      'HOMEBREW_CELLAR=/home/linuxbrew/.linuxbrew/Cellar' \
      'HOMEBREW_NO_ANALYTICS=1' \
      'HOMEBREW_NO_AUTO_UPDATE=1' \
      'HOMEBREW_NO_ENV_HINTS=1' \
      'HOMEBREW_PREFIX=/home/linuxbrew/.linuxbrew' \
      'HOMEBREW_REPOSITORY=/home/linuxbrew/.linuxbrew/Homebrew' \
      'LOGNAME=runner' \
      'PATH=/home/linuxbrew/.linuxbrew/bin:/home/linuxbrew/.linuxbrew/sbin:' \
      'USER=runner' \
      '/homebrew-good.sh'; do
      [[ "${line}" == *"${setting}"* ]] || says=no
    done
  fi
  printf '%s' "${says}"
}
recorded() {
  if [[ -s "${work}/log/$1" ]]; then printf yes; else printf no; fi
}
status="$(handoff stop)"
expect_equal 'homebrew: the root branch hands the work to the runner user' "nonzero yes" \
  "${status} $(handed_off)"
expect_equal 'homebrew: the root branch runs no download as root' "no" "$(recorded urls)"
expect_equal 'homebrew: the root branch runs no installer as root' "no" "$(recorded brew)"
status="$(handoff continue)"
expect_equal 'homebrew: a successful hand-off ends the root process' "0 yes" "${status} $(handed_off)"
expect_equal 'homebrew: a successful hand-off runs no download as root' "no" "$(recorded urls)"
expect_equal 'homebrew: a successful hand-off runs no installer as root' "no" "$(recorded brew)"
rm -f "${work}"/fixtures/*
printf 'echo installer ran\n' > "${work}/fixtures/install.sh"
status="$(run_script "${work}/homebrew-good.sh")"
expect_equal 'homebrew: a matching hash installs it as the runner user' "0 yes" "${status} $(installed brew)"
expect_equal 'homebrew: a non-root run does not hand off' "no" "$(recorded runuser)"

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

printf '%d of %d checks failed\n' "${failed}" "${total}"
((failed == 0))
