#!/bin/bash

set -eoux pipefail

install -d /etc/pki/rpm-gpg /etc/yum.repos.d
# Check the hash of the signing key before dnf trusts it.
# To update, read the new key from the URL, then change the value.
DOCKER_GPG_SHA256="e6c650e0700b1bf4868b693b30761b926844befc8a0acb7ac0dd9b1faf1b7423"

key="$(mktemp --tmpdir docker-ce.XXXXXX.gpg)"
trap 'rm -f "${key}"' EXIT

curl -fsSL -o "${key}" https://download.docker.com/linux/centos/gpg
echo "${DOCKER_GPG_SHA256}  ${key}" | sha256sum --check
install -m 0644 "${key}" /etc/pki/rpm-gpg/docker-ce.gpg

cat > /etc/yum.repos.d/docker-ce.repo <<'EOF'
[docker-ce-stable]
name=Docker CE Stable
baseurl=https://download.docker.com/linux/centos/9/$basearch/stable
enabled=1
gpgcheck=1
gpgkey=file:///etc/pki/rpm-gpg/docker-ce.gpg
skip_if_unavailable=1
module_hotfixes=1
EOF

# Install the nftables backend of iptables. The legacy backend needs the
# iptable_nat module in the host kernel, and a container cannot load it.
dnf install \
    --setopt=install_weak_deps=False \
    -y \
    containerd.io \
    docker-ce \
    docker-ce-cli \
    iptables-nft
