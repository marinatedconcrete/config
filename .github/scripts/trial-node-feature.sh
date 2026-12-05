#!/usr/bin/env bash
set -euo pipefail
cd .devcontainer
ref=$(jq -er '.features["ghcr.io/devcontainers/features/node:2"].resolved' devcontainer-lock.json)
dir=$(mktemp -d)
skopeo copy --preserve-digests "docker://${ref}" "dir:${dir}"
blob=$(jq -er '.layers | select(length == 1) | .[0].digest | sub("^sha256:"; "")' "${dir}/manifest.json")
mkdir firewall-node
tar -xf "${dir}/${blob}" -C firewall-node
mv firewall-node/install.sh firewall-node/install-upstream.sh
cp /etc/ssl/certs/ca-certificates.crt firewall-node/runner-ca.pem
cat > firewall-node/install.sh <<'WRAPPER'
#!/bin/bash
set -eu
trust=/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem
cp -p "$trust" original.pem
trap 'cp -p original.pem "$trust"; rm -f original.pem' EXIT
cat runner-ca.pem > "$trust"
export NODE_EXTRA_CA_CERTS="$PWD/runner-ca.pem"
bash ./install-upstream.sh
WRAPPER
chmod +x firewall-node/install.sh
sed -i 's|"ghcr.io/devcontainers/features/node:2":|"./firewall-node":|' devcontainer.json
