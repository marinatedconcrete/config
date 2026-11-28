#!/usr/bin/env bash
# Check that each rendered component meets its declared Pod Security level.
# Exit 0 when all components pass, 1 when a component fails, and 2 when a metadata.yml file is not valid
# or a component cannot be built or measured. When a kubectl command in prepare fails, exit with its status.
# Exit 1 also when the kube context argument is missing.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPONENTS="${ROOT}/kustomization/components"
POD_TEMPLATE_KINDS='^(Pod|PodTemplate|ReplicationController|ReplicaSet|Deployment|StatefulSet|DaemonSet|Job|CronJob)$'

rank() {
  case "$1" in
    restricted) echo 0 ;;
    baseline) echo 1 ;;
    privileged) echo 2 ;;
  esac
}

# A controller gets warnings only, never an enforce result, so each namespace uses the warn label.
prepare() {
  local level
  for level in restricted baseline; do
    kubectl --context "$1" apply -f - > /dev/null << EOF
apiVersion: v1
kind: Namespace
metadata:
  name: ps-${level}
  labels:
    pod-security.kubernetes.io/warn: ${level}
    pod-security.kubernetes.io/warn-version: latest
EOF
  done
}

metadata_file() {
  echo "${ROOT}/kustomization/tests/${1//\//-}/metadata.yml"
}

test_block_problems() {
  local name="$1" file="$2" key
  [[ "$(yq '[select(has("test")) | .test | select(tag != "!!map")] | length' "${file}")" == 0 ]] || {
    echo "The test key in the metadata.yml of ${name} must be a map."
    return 0
  }
  if [[ "$(yq '[.test // {} | keys | .[] | select(. != "localPathStorage" and . != "nodes" and . != "serverSideApply" and . != "userNamespaces")] | length' "${file}")" != 0 ]]; then
    echo "The test map in the metadata.yml of ${name} has an unknown key. Use only localPathStorage, nodes, serverSideApply, and userNamespaces."
  fi
  for key in localPathStorage serverSideApply userNamespaces; do
    if [[ "$(KEY="${key}" yq '[.test // {} | select(has(strenv(KEY))) | .[strenv(KEY)] | select(tag != "!!bool")] | length' "${file}")" != 0 ]]; then
      echo "The ${key} value in the metadata.yml of ${name} must be true or false."
    fi
  done
  if [[ "$(yq '[.test // {} | select(has("nodes")) | .nodes | (select(tag != "!!int"), select(tag == "!!int") | select(. < 1))] | length' "${file}")" != 0 ]]; then
    echo "The nodes value in the metadata.yml of ${name} must be a whole number of 1 or more."
  fi
}

metadata_problems() {
  local file level reason
  file="$(metadata_file "$1")"
  if [[ ! -f "${file}" ]]; then
    echo "$1 has no ${file#"${ROOT}/"}. Add it with the podSecurity level."
    return 0
  fi
  if [[ "$(yq 'tag' "${file}" 2> /dev/null)" != '!!map' || "$(yq '.podSecurity | tag' "${file}")" != '!!map' ]]; then
    echo "The metadata.yml of $1 must be a map with a podSecurity map."
    return 0
  fi
  if [[ "$(yq '[keys | .[] | select(. != "podSecurity" and . != "requires" and . != "test")] | length' "${file}")" != 0 ]]; then
    echo "The metadata.yml of $1 has an unknown key. Use only podSecurity, requires, and test."
  fi
  test_block_problems "$1" "${file}"
  if [[ "$(yq '[.podSecurity | keys | .[] | select(. != "level" and . != "reason")] | length' "${file}")" != 0 ]]; then
    echo "The podSecurity map in the metadata.yml of $1 has an unknown key. Use only level and reason."
  fi
  level="$(yq '.podSecurity.level // ""' "${file}")"
  reason="$(yq '.podSecurity.reason // ""' "${file}")"
  case "${level}" in
    baseline | privileged)
      if [[ -z "${reason}" ]]; then echo "The metadata.yml of $1 has no reason. A ${level} level needs a reason."; fi
      ;;
    restricted | none)
      if [[ -n "${reason}" ]]; then echo "The metadata.yml of $1 has a reason. Remove it, because the level is ${level}."; fi
      ;;
    *) echo "The metadata.yml of $1 has the level '${level}'. Use restricted, baseline, privileged, or none." ;;
  esac
}

requires_problems() {
  local name="$1" file required section
  file="$(metadata_file "${name}")"
  [[ -f "${file}" ]] || return 0
  if [[ "$(yq 'has("requires")' "${file}")" == true && "$(yq '.requires | tag' "${file}")" != '!!seq' ]]; then
    echo "The requires value in the metadata.yml of ${name} must be a list."
    return 0
  fi
  if [[ "$(yq '[.requires // [] | .[] | select(tag != "!!str" or . == "")] | length' "${file}")" != 0 ]]; then
    echo "Each requires entry in the metadata.yml of ${name} must be a component name."
    return 0
  fi
  section="$(awk '/^# /{keep = ($0 == "# Requirements")} keep' "${COMPONENTS}/${name}/README.md" 2> /dev/null || true)"
  while read -r required; do
    [[ -n "${required}" ]] || continue
    if [[ ! -f "${COMPONENTS}/${required}/kustomization.yml" ]]; then
      echo "The metadata.yml of ${name} requires ${required}, which is not a component."
    elif ! grep -qF "\`${required}\`" <<< "${section}"; then
      echo "The README of ${name} does not name \`${required}\` under the heading Requirements."
    fi
  done < <(yq '.requires // [] | .[]' "${file}")
}

violations() {
  local output
  output="$(kubectl --context "$1" apply --dry-run=server -n "ps-$2" -f - <<< "$3" 2>&1)" || {
    printf '%s\n' "${output}"
    return 2
  }
  grep 'would violate PodSecurity' <<< "${output}" || true
}

# Set measured to the weakest level of the rendered YAML on stdin: none, restricted, baseline,
# privileged, or error. Set details to the violations of the next stricter level, or to the error text.
# A Forgejo runner operator Worker holds a pod template in a custom resource, which admission does
# not measure.  Rewrite each such Worker as a Deployment with the same pod template.  Match the API
# group and version too: another API can use the kind Worker with a different schema.  Add an image
# where the template has none, because the operator sets it.  A CRD only describes a schema, so drop it.
WORKER_AS_DEPLOYMENT='
  select(.kind != "CustomResourceDefinition")
  | (select(.apiVersion == "forgejo.tswn.us/v1alpha1" and .kind == "Worker") |= (
      .apiVersion = "apps/v1"
      | .kind = "Deployment"
      | .spec = {
          "selector": {"matchLabels": {"worker": .metadata.name}},
          "template": {"metadata": {"labels": {"worker": .metadata.name}}, "spec": .spec.podTemplate.spec}
        }
      | .spec.template.spec.containers[] |= (.image = (.image // "worker-image"))
    ))'

measure() {
  local rendered unknown docs level lines previous=''
  measured=''
  details=''
  rendered="$(yq "${WORKER_AS_DEPLOYMENT}" 2> /dev/null)" || {
    measured=error
    details='yq cannot read the rendered YAML.'
    return 0
  }
  unknown="$(POD_TEMPLATE_KINDS="${POD_TEMPLATE_KINDS}" yq '
    select((.kind // "") | test(strenv(POD_TEMPLATE_KINDS)) | not)
    | select([.. | select(tag == "!!map" and has("containers"))] | length > 0)
    | .kind' <<< "${rendered}")" || {
    measured=error
    details='yq cannot read the rendered YAML.'
    return 0
  }
  if [[ -n "${unknown}" ]]; then
    measured=error
    details="${unknown} holds containers. Pod Security admission does not measure this kind, so check.sh cannot check it."
    return 0
  fi
  docs="$(POD_TEMPLATE_KINDS="${POD_TEMPLATE_KINDS}" yq 'select((.kind // "") | test(strenv(POD_TEMPLATE_KINDS))) | del(.metadata.namespace)' <<< "${rendered}")" || {
    measured=error
    details='yq cannot read the rendered YAML.'
    return 0
  }
  if [[ -z "${docs}" ]]; then
    measured=none
    return 0
  fi
  for level in restricted baseline; do
    lines="$(violations "$1" "${level}" "${docs}")" || {
      measured=error
      details="${lines}"
      return 0
    }
    if [[ -z "${lines}" ]]; then
      measured="${level}"
      details="${previous}"
      return 0
    fi
    previous="${lines}"
  done
  measured=privileged
  details="${previous}"
}

verdict() {
  local name="$1" declared="$2" measured="$3"
  if [[ "${measured}" == "${declared}" ]]; then
    return 0
  elif [[ "${measured}" == none ]]; then
    echo "${name} has no workload. Set its level to none in metadata.yml."
  elif [[ "${declared}" == none ]]; then
    echo "${name} has a workload. Set its level to ${measured} in metadata.yml."
  elif [[ "${measured}" == restricted ]]; then
    echo "The level of ${name} in metadata.yml is stale. Set it to restricted and remove its reason."
  elif (($(rank "${measured}") < $(rank "${declared}"))); then
    echo "The level of ${name} in metadata.yml is stale. Set it to ${measured}."
  else
    echo "Fix the manifest of ${name}, or set its level and reason in metadata.yml."
  fi
}

badge_for_level() {
  case "$1" in
    none) echo restricted ;;
    *) echo "$1" ;;
  esac
}

documented_level_problems() {
  local name="$1" declared="$2" measured="${3:-}" badge='' expected
  expected="$(badge_for_level "${declared}")"
  badge="$(grep -o 'pod_security_standard-[a-z]*' "${COMPONENTS}/${name}/README.md" 2> /dev/null | head -n 1 | cut -d- -f2 || true)"
  if [[ -z "${badge}" && "${declared}" != none && "${measured}" != none ]]; then
    echo "The README of ${name} has no Pod Security badge. Add the badge for ${declared}."
  elif [[ -n "${badge}" && "${badge}" != "${expected}" ]]; then
    echo "The README badge of ${name} shows ${badge}. Change it to ${expected}."
  fi
}

test_problems() {
  local dir="${ROOT}/kustomization/tests/${1//\//-}"
  if [[ -f "${dir}/namespace.yml" && "$(yq '[.metadata.labels // {} | keys | .[] | select(test("^pod-security\\.kubernetes\\.io/"))] | length' "${dir}/namespace.yml")" != 0 ]]; then
    echo "${dir#"${ROOT}/"}/namespace.yml has a Pod Security label. Remove it. The runner sets it from metadata.yml."
  fi
}

# A component that reads the site ConfigMap cannot build alone.  Build its test kustomization.
build_dir() {
  if yq -e '[.replacements[]?.source.name] | any_c(. == "forgejo-runner-site")' "${COMPONENTS}/$1/kustomization.yml" > /dev/null 2>&1; then
    echo "${ROOT}/kustomization/tests/${1//\//-}"
  else
    echo "${COMPONENTS}/$1"
  fi
}

check_component() {
  local context="$1" name="$2" declared rendered measured details problems
  problems="$(metadata_problems "${name}")"
  if [[ -n "${problems}" ]]; then
    printf 'ERROR %s: metadata.yml is not valid.\n%s\n' "${name}" "${problems}"
    return 2
  fi
  declared="$(yq '.podSecurity.level' "$(metadata_file "${name}")")"
  rendered="$(kustomize build "$(build_dir "${name}")")" || {
    printf 'ERROR %s: kustomize build failed.\n' "${name}"
    return 2
  }
  measure "${context}" <<< "${rendered}"
  if [[ "${measured}" == error ]]; then
    printf 'ERROR %s: the check cannot run.\n%s\n' "${name}" "${details}"
    return 2
  fi
  problems="$(
    verdict "${name}" "${declared}" "${measured}"
    documented_level_problems "${name}" "${declared}" "${measured}"
    test_problems "${name}"
    requires_problems "${name}"
  )"
  if [[ -z "${problems}" ]]; then
    printf 'OK   %s: %s\n' "${name}" "${measured}"
    return 0
  fi
  printf 'FAIL %s: declared %s, measured %s.\n%s%s\n' "${name}" "${declared}" "${measured}" "${details:+${details}$'\n'}" "${problems}"
  return 1
}

main() {
  local context="${1:?usage: check.sh <kube-context>}" manifest name status failed=0 errored=0
  prepare "${context}"
  while read -r manifest; do
    name="${manifest#"${COMPONENTS}/"}"
    name="${name%/kustomization.yml}"
    status=0
    check_component "${context}" "${name}" || status=$?
    if ((status == 1)); then failed=1; fi
    if ((status == 2)); then errored=1; fi
  done < <(find "${COMPONENTS}" -name kustomization.yml | sort)
  if ((errored)); then return 2; fi
  return "${failed}"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then main "$@"; fi
