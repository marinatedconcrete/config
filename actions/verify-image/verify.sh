#!/usr/bin/env bash
set -euo pipefail

# Verify the keyless Sigstore signature of an image that this repository
# publishes. The script reads the image reference from the IMAGE environment
# variable. It checks the reference before it downloads cosign, so a wrong
# reference fails with no network access.
#
# COSIGN_BIN is the path of a cosign binary. Set it to skip the download.

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# The digests are the sha256 of the release assets, with no prefix. Renovate
# needs this form for the github-release-attachments datasource.
# renovate: datasource=github-release-attachments depName=sigstore/cosign
COSIGN_AMD64_VERSION=v3.1.6
COSIGN_AMD64_DIGEST=318a99ade4156a0c4113aa983b46c0a0830fa7896a096c63121ee47b610a94c6
# renovate: datasource=github-release-attachments depName=sigstore/cosign
COSIGN_ARM64_VERSION=v3.1.6
COSIGN_ARM64_DIGEST=bbb2ebc765f483cf9fac42da8763dddc2b55b350ee12ea0c44a520a6d6d52334

OWNER_PREFIX="ghcr.io/marinatedconcrete/"
# The identity is the GitHub workflow path, also when a Forgejo runner calls the
# action.
IDENTITY_PREFIX="https://github.com/marinatedconcrete/config/.github/workflows/"
OIDC_ISSUER="https://token.actions.githubusercontent.com"

log() {
    printf '==> %s\n' "$*" >&2
}

die() {
    printf 'ERROR: %s\n' "$*" >&2
    exit 1
}

# Print the workflow file that signs the image. Fail if the reference is wrong.
workflow_for() {
    local image="$1" ref name file
    [[ "$image" =~ @sha256:[a-f0-9]{64}$ ]] ||
        die "The image reference must end with @sha256:<64 hex characters>. A tag alone does not name the signed content. Reference: ${image}"
    ref="${image%@*}"
    [[ "$ref" == "${OWNER_PREFIX}"* ]] ||
        die "The image must be in ${OWNER_PREFIX}. Reference: ${image}"
    name="${ref#"${OWNER_PREFIX}"}"
    name="${name%%:*}"
    while read -r listed file; do
        [[ -z "$listed" || "$listed" == "#"* ]] && continue
        if [[ "$listed" == "$name" ]]; then
            printf '%s\n' "$file"
            return 0
        fi
    done <"${here}/signed-images.txt"
    die "This repository does not sign an image named \"${name}\". See signed-images.txt in the action."
}

# Download the pinned cosign binary and check its digest. Print the path.
install_cosign() {
    local os arch version digest dir actual
    os="$(uname -s)"
    [[ "$os" == Linux ]] || die "This action runs only on Linux. Found: ${os}"
    case "$(uname -m)" in
    x86_64 | amd64)
        arch=amd64
        version="$COSIGN_AMD64_VERSION"
        digest="$COSIGN_AMD64_DIGEST"
        ;;
    aarch64 | arm64)
        arch=arm64
        version="$COSIGN_ARM64_VERSION"
        digest="$COSIGN_ARM64_DIGEST"
        ;;
    *) die "Unsupported architecture: $(uname -m)" ;;
    esac
    dir="$(mktemp -d)"
    log "Download cosign ${version} for ${arch}"
    curl --fail --location --silent --show-error \
        --output "${dir}/cosign" \
        "https://github.com/sigstore/cosign/releases/download/${version}/cosign-linux-${arch}" ||
        die "Could not download cosign ${version}."
    actual="$(sha256sum "${dir}/cosign" | cut -d ' ' -f 1)"
    [[ "$actual" == "$digest" ]] ||
        die "The cosign download has sha256 ${actual}. Expected ${digest}."
    chmod +x "${dir}/cosign"
    printf '%s\n' "${dir}/cosign"
}

main() {
    local image="${IMAGE:-}" workflow cosign
    [[ -n "$image" ]] || die "The IMAGE environment variable is empty."
    workflow="$(workflow_for "$image")"
    cosign="${COSIGN_BIN:-$(install_cosign)}"
    log "Verify ${image} against ${workflow}"
    "$cosign" verify "$image" \
        --certificate-identity "${IDENTITY_PREFIX}${workflow}@refs/heads/main" \
        --certificate-oidc-issuer "$OIDC_ISSUER" >/dev/null ||
        die "No valid signature from ${workflow} on the main branch for ${image}."
    log "The signature is valid."
}

main
