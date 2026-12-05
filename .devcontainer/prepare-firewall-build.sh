#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
# Use the same feature payload and options as a local build.
feature_ref=$(jq -er '.features["ghcr.io/devcontainers/features/node:2"].resolved' devcontainer-lock.json)
archive=$(mktemp -d)
trap 'rm -rf "$archive"' EXIT
skopeo copy --preserve-digests "docker://${feature_ref}" "dir:${archive}"
layer=$(jq -er '.layers | select(length == 1) | .[0].digest | sub("^sha256:"; "")' "${archive}/manifest.json")
mkdir firewall-node
tar -xf "${archive}/${layer}" -C firewall-node

# The CLI mounts the feature files for the installation step.
mv firewall-node/install.sh firewall-node/install-upstream.sh
cp /etc/ssl/certs/ca-certificates.crt firewall-node/runner-ca.pem
cat > firewall-node/install.sh <<'INSTALL'
#!/usr/bin/env bash
set -euo pipefail
trust=/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem
cp -p "$trust" original.pem
trap 'cp -p original.pem "$trust"; rm -f original.pem' EXIT
cat runner-ca.pem > "$trust"
export NODE_EXTRA_CA_CERTS="$PWD/runner-ca.pem"
bash ./install-upstream.sh
INSTALL
chmod +x firewall-node/install.sh

# The configuration uses full-line comments. Keep relative build paths in the same directory.
sed '/^[[:space:]]*\/\//d' devcontainer.json |
    jq -e '
        .features["ghcr.io/devcontainers/features/node:2"] as $options |
        if $options == null then error("The Node feature is missing.") else
            del(.features["ghcr.io/devcontainers/features/node:2"]) |
            .features["./firewall-node"] = $options |
            .build.options += ["--secret", "id=runner-ca,src=/etc/ssl/certs/ca-certificates.crt"]
        end
    ' > .devcontainer.json
