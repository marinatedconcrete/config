#!/usr/bin/env bash
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "${HERE}/check.sh"

total=0
failed=0
measured=''
details=''

report() {
  total=$((total + 1))
  if [[ "$2" == ok ]]; then
    printf 'ok   %s\n' "$1"
  else
    failed=$((failed + 1))
    printf 'FAIL %s\n     %s\n' "$1" "$2"
  fi
}

expect_equal() {
  if [[ "$3" == "$2" ]]; then report "$1" ok; else report "$1" "expected '$2', found '$3'"; fi
}

expect_contains() {
  if [[ "$3" == *"$2"* ]]; then report "$1" ok; else report "$1" "expected the text '$2' in '$3'"; fi
}

run_case() {
  local index="$1" rule level token edit
  rule="$(yq ".[${index}].rule" "${HERE}/fixtures/cases.yml")"
  level="$(yq ".[${index}].expected_level" "${HERE}/fixtures/cases.yml")"
  token="$(yq ".[${index}].expected_text // \"\"" "${HERE}/fixtures/cases.yml")"
  edit="$(yq ".[${index}].edit" "${HERE}/fixtures/cases.yml")"
  measure "${context}" <<< "$(yq "${edit}" "${HERE}/fixtures/base.yml")"
  if [[ "${measured}" != "${level}" ]]; then
    report "${rule}" "expected level ${level}, found ${measured}: ${details}"
  elif [[ -n "${token}" && "${details}" != *"${token}"* ]]; then
    report "${rule}" "expected the text '${token}' in: ${details}"
  else
    report "${rule}" ok
  fi
}

test_verdict() {
  expect_equal 'verdict: equal levels pass' '' "$(verdict a restricted restricted)"
  expect_equal 'verdict: equal none levels pass' '' "$(verdict a none none)"
  expect_contains 'verdict: a level for no workload is stale' 'no workload' "$(verdict a baseline none)"
  expect_contains 'verdict: a restricted level for no workload is stale' 'Set its level to none' "$(verdict a restricted none)"
  expect_contains 'verdict: a none level for a workload is stale' 'Set its level to baseline in metadata.yml.' "$(verdict a none baseline)"
  expect_contains 'verdict: stricter than declared is stale' stale "$(verdict a baseline restricted)"
  expect_equal 'verdict: restricted measured says remove the reason' 'The level of a in metadata.yml is stale. Set it to restricted and remove its reason.' "$(verdict a baseline restricted)"
  expect_equal 'verdict: baseline measured says set the level' 'The level of a in metadata.yml is stale. Set it to baseline.' "$(verdict a privileged baseline)"
  expect_contains 'verdict: weaker than declared fails' 'Fix the manifest' "$(verdict a restricted baseline)"
  expect_contains 'verdict: privileged above baseline fails' 'Fix the manifest of a, or set its level and reason in metadata.yml.' "$(verdict a baseline privileged)"
}

scratch_repo() {
  local dir
  dir="$(mktemp -d)"
  mkdir -p "${dir}/kustomization/components/a" "${dir}/kustomization/tests/a"
  printf '%s' "${dir}"
}

in_scratch() {
  local dir="$1"
  shift
  ROOT="${dir}" COMPONENTS="${dir}/kustomization/components" "$@"
}

test_metadata_problems() {
  local dir file
  dir="$(scratch_repo)"
  file="${dir}/kustomization/tests/a/metadata.yml"
  expect_contains 'metadata.yml: a missing file fails' 'a has no kustomization/tests/a/metadata.yml' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: none\n' > "${dir}/kustomization/components/a/metadata.yml"
  expect_contains 'metadata.yml: a file in the component directory does not count' 'a has no kustomization/tests/a/metadata.yml' "$(in_scratch "${dir}" metadata_problems a)"
  mkdir -p "${dir}/kustomization/tests/a-b"
  printf 'podSecurity:\n  level: none\n' > "${dir}/kustomization/tests/a-b/metadata.yml"
  expect_equal 'metadata.yml: a nested component uses the test directory with a dash' '' "$(in_scratch "${dir}" metadata_problems a/b)"
  printf 'podSecurity:\n  level: privileged\n  reason: A reason.\n' > "${file}"
  expect_equal 'metadata.yml: a privileged level with a reason passes' '' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: baseline\n  reason: A reason.\n' > "${file}"
  expect_equal 'metadata.yml: a baseline level with a reason passes' '' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\n' > "${file}"
  expect_equal 'metadata.yml: a restricted level with no reason passes' '' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: none\nrequires:\n  - b\n' > "${file}"
  expect_equal 'metadata.yml: a none level with no reason passes' '' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: baseline\n' > "${file}"
  expect_contains 'metadata.yml: a baseline level with no reason fails' 'A baseline level needs a reason' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: privileged\n  reason: ""\n' > "${file}"
  expect_contains 'metadata.yml: a privileged level with an empty reason fails' 'A privileged level needs a reason' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\n  reason: A reason.\n' > "${file}"
  expect_contains 'metadata.yml: a restricted level with a reason fails' 'Remove it' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: strict\n' > "${file}"
  expect_contains 'metadata.yml: an unknown level fails' "the level 'strict'" "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity: {}\n' > "${file}"
  expect_contains 'metadata.yml: a missing level fails' "the level ''" "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity: baseline\n' > "${file}"
  expect_contains 'metadata.yml: a podSecurity scalar fails' 'with a podSecurity map' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'baseline\n' > "${file}"
  expect_contains 'metadata.yml: a scalar file fails' 'must be a map' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\nextra: 1\n' > "${file}"
  expect_contains 'metadata.yml: an unknown key fails' 'unknown key. Use only podSecurity, requires, and test' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\n  extra: 1\n' > "${file}"
  expect_contains 'metadata.yml: an unknown podSecurity key fails' 'Use only level and reason' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\ntest:\n  localPathStorage: true\n  nodes: 2\n  serverSideApply: false\n  userNamespaces: true\n' > "${file}"
  expect_equal 'metadata.yml: a test block with every key passes' '' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\ntest: {}\n' > "${file}"
  expect_equal 'metadata.yml: an empty test block passes' '' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\ntest:\n  extra: true\n' > "${file}"
  expect_contains 'metadata.yml: an unknown test key fails' 'test map in the metadata.yml of a has an unknown key' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\ntest:\n  enable_user_namespaces: true\n' > "${file}"
  expect_contains 'metadata.yml: a snake case test key fails' 'Use only localPathStorage, nodes, serverSideApply, and userNamespaces' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\ntest: yes\n' > "${file}"
  expect_contains 'metadata.yml: a test scalar fails' 'test key in the metadata.yml of a must be a map' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\ntest:\n' > "${file}"
  expect_contains 'metadata.yml: an empty test key fails' 'test key in the metadata.yml of a must be a map' "$(in_scratch "${dir}" metadata_problems a)"
  local key
  for key in localPathStorage serverSideApply userNamespaces; do
    printf 'podSecurity:\n  level: restricted\ntest:\n  %s: "true"\n' "${key}" > "${file}"
    expect_contains "metadata.yml: a string for ${key} fails" "The ${key} value in the metadata.yml of a must be true or false" "$(in_scratch "${dir}" metadata_problems a)"
    printf 'podSecurity:\n  level: restricted\ntest:\n  %s: 1\n' "${key}" > "${file}"
    expect_contains "metadata.yml: a number for ${key} fails" "The ${key} value" "$(in_scratch "${dir}" metadata_problems a)"
  done
  printf 'podSecurity:\n  level: restricted\ntest:\n  nodes: 0\n' > "${file}"
  expect_contains 'metadata.yml: zero nodes fails' 'nodes value in the metadata.yml of a must be a whole number of 1 or more' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\ntest:\n  nodes: two\n' > "${file}"
  expect_contains 'metadata.yml: a string for nodes fails' 'nodes value' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\ntest:\n  nodes: true\n' > "${file}"
  expect_contains 'metadata.yml: a boolean for nodes fails' 'nodes value' "$(in_scratch "${dir}" metadata_problems a)"
  printf 'podSecurity:\n  level: restricted\ntest:\n  nodes: 1.5\n' > "${file}"
  expect_contains 'metadata.yml: a fraction for nodes fails' 'nodes value' "$(in_scratch "${dir}" metadata_problems a)"
  rm -rf "${dir}"
}

test_requires_problems() {
  local dir components
  dir="$(scratch_repo)"
  components="${dir}/kustomization/components"
  mkdir -p "${components}/b"
  printf 'kind: Component\n' > "${components}/b/kustomization.yml"
  printf 'podSecurity:\n  level: none\nrequires:\n  - b\n' > "${dir}/kustomization/tests/a/metadata.yml"
  printf '%s\n' '# A' '' '# Requirements' '' "- The \`b\` component." '' '# Examples' > "${components}/a/README.md"
  expect_equal 'requires: a component that the README names passes' '' "$(in_scratch "${dir}" requires_problems a)"
  printf '%s\n' '# A' '' '# Requirements' '' '- A component.' '' '# Examples' '' "\`b\`" > "${components}/a/README.md"
  expect_contains 'requires: a name outside the Requirements section fails' "does not name \`b\`" "$(in_scratch "${dir}" requires_problems a)"
  printf '# A\n' > "${components}/a/README.md"
  expect_contains 'requires: a README with no Requirements section fails' "does not name \`b\`" "$(in_scratch "${dir}" requires_problems a)"
  rm "${components}/a/README.md"
  expect_contains 'requires: a missing README fails' "does not name \`b\`" "$(in_scratch "${dir}" requires_problems a)"
  printf 'podSecurity:\n  level: none\nrequires:\n  - c\n' > "${dir}/kustomization/tests/a/metadata.yml"
  expect_contains 'requires: an entry that is not a component fails' 'requires c, which is not a component' "$(in_scratch "${dir}" requires_problems a)"
  printf '%s\n' '# A' '' '# Requirements' '' "- The \`b\` component." '' '# Examples' > "${components}/a/README.md"
  printf 'podSecurity:\n  level: none\nrequires:\n  typo: b\n' > "${dir}/kustomization/tests/a/metadata.yml"
  expect_contains 'requires: a map that names a valid component fails' 'must be a list' "$(in_scratch "${dir}" requires_problems a)"
  printf 'podSecurity:\n  level: none\nrequires:\n  - b\n  - ""\n' > "${dir}/kustomization/tests/a/metadata.yml"
  expect_contains 'requires: an empty entry fails' 'must be a component name' "$(in_scratch "${dir}" requires_problems a)"
  printf 'podSecurity:\n  level: none\nrequires:\n  - b\n  - 3\n' > "${dir}/kustomization/tests/a/metadata.yml"
  expect_contains 'requires: an entry that is not a string fails' 'must be a component name' "$(in_scratch "${dir}" requires_problems a)"
  printf 'podSecurity:\n  level: none\nrequires: false\n' > "${dir}/kustomization/tests/a/metadata.yml"
  expect_contains 'requires: false fails' 'must be a list' "$(in_scratch "${dir}" requires_problems a)"
  printf 'podSecurity:\n  level: none\nrequires: null\n' > "${dir}/kustomization/tests/a/metadata.yml"
  expect_contains 'requires: null fails' 'must be a list' "$(in_scratch "${dir}" requires_problems a)"
  printf 'podSecurity:\n  level: none\nrequires: []\n' > "${dir}/kustomization/tests/a/metadata.yml"
  expect_equal 'requires: an empty list passes' '' "$(in_scratch "${dir}" requires_problems a)"
  printf 'podSecurity:\n  level: none\n' > "${dir}/kustomization/tests/a/metadata.yml"
  expect_equal 'requires: no list passes' '' "$(in_scratch "${dir}" requires_problems a)"
  rm -rf "${dir}"
}

test_documented_levels() {
  local dir readme
  dir="$(scratch_repo)"
  readme="${dir}/kustomization/components/a/README.md"
  printf '![Pod Security](https://img.shields.io/badge/pod_security_standard-baseline-blue)\n' > "${readme}"
  expect_equal 'badge: equal levels pass' '' "$(in_scratch "${dir}" documented_level_problems a baseline)"
  expect_contains 'badge: a different level fails' 'README badge of a shows baseline' "$(in_scratch "${dir}" documented_level_problems a restricted)"
  expect_contains 'badge: a baseline badge fails for a none level' 'README badge of a shows baseline. Change it to restricted.' "$(in_scratch "${dir}" documented_level_problems a none none)"
  printf '![Pod Security](https://img.shields.io/badge/pod_security_standard-restricted-green)\n' > "${readme}"
  expect_equal 'badge: a restricted badge passes for a none level' '' "$(in_scratch "${dir}" documented_level_problems a none none)"
  printf '# A\n' > "${readme}"
  expect_equal 'badge: a missing badge fails for a workload' 'The README of a has no Pod Security badge. Add the badge for baseline.' "$(in_scratch "${dir}" documented_level_problems a baseline baseline | head -n 1)"
  expect_equal 'badge: a missing badge passes for a component with no workload' '' "$(in_scratch "${dir}" documented_level_problems a none none)"
  rm -rf "${dir}"
}

test_test_problems() {
  local dir tests
  dir="$(scratch_repo)"
  tests="${dir}/kustomization/tests/a"
  printf 'metadata:\n  name: x\n' > "${tests}/namespace.yml"
  expect_equal 'test: no label passes' '' "$(in_scratch "${dir}" test_problems a)"
  printf 'metadata:\n  labels:\n    pod-security.kubernetes.io/enforce: baseline\n  name: x\n' > "${tests}/namespace.yml"
  expect_contains 'test: a Pod Security label in the namespace fails' 'kustomization/tests/a/namespace.yml has a Pod Security label' "$(in_scratch "${dir}" test_problems a)"
  printf 'metadata:\n  labels:\n    example.com/owner: test\n  name: x\n' > "${tests}/namespace.yml"
  expect_equal 'test: another label passes' '' "$(in_scratch "${dir}" test_problems a)"
  rm -rf "${dir}"
}

test_custom_resources() {
  local worker="${HERE}/fixtures/worker.yml"
  measure "${context}" <<< "$(yq 'select(.kind == "CustomResourceDefinition")' "${worker}")"
  expect_equal 'measure: a CRD that names containers is not a workload' none "${measured}"
  measure "${context}" < "${worker}"
  expect_equal 'measure: a Worker with a restricted pod template is restricted' restricted "${measured}"
  measure "${context}" <<< "$(yq '(select(.kind == "Worker") | .spec.podTemplate.spec.containers[0].securityContext) |= (.privileged = true | .allowPrivilegeEscalation = true)' "${worker}")"
  expect_equal 'measure: a Worker with a privileged container is privileged' privileged "${measured}"
  measure "${context}" <<< "$(yq 'select(.kind == "Worker") | .apiVersion = "example.com/v1"' "${worker}")"
  expect_equal 'measure: a Worker of another API that has containers is a check error' error "${measured}"
  expect_contains 'measure: the error names the unknown kind' 'Worker holds containers.' "${details}"
}

main_test() {
  context="${1:?usage: test.sh <kube-context>}"
  prepare "${context}"
  test_verdict
  test_metadata_problems
  test_requires_problems
  test_documented_levels
  test_test_problems
  test_custom_resources
  measure "${context}" <<< 'kind: [unclosed' 2> /dev/null
  expect_equal 'measure: YAML that yq cannot read is a check error' error "${measured}"
  local count index
  count="$(yq 'length' "${HERE}/fixtures/cases.yml")"
  for ((index = 0; index < count; index++)); do
    run_case "${index}"
  done
  printf '%d cases, %d failed\n' "${total}" "${failed}"
  ((failed == 0))
}

main_test "$@"
