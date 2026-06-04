#!/bin/bash
set -euo pipefail

# renovate: datasource=github-releases depName=kubernetes-sigs/kind
KIND_VERSION=v0.32.0
case "$(uname -m)" in
    x86_64) arch=amd64 ;;
    aarch64) arch=arm64 ;;
    *) echo "Unsupported architecture" >&2; exit 1 ;;
esac
url="https://kind.sigs.k8s.io/dl/${KIND_VERSION}/kind-linux-${arch}"
binary="$(mktemp)"
trap 'rm -f "$binary"' EXIT
curl -fsSL -o "$binary" "$url"
checksum="$(curl -fsSL "$url.sha256sum" | awk '{print $1}')"
echo "$checksum  $binary" | sha256sum --check
install -m 0755 "$binary" /usr/local/bin/kind
