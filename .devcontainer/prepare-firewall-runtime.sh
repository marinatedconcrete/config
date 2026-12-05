#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
ln -sf devcontainer-lock.json .devcontainer-lock.json
# The source configuration uses full-line JSON comments.
sed '/^[[:space:]]*\/\//d' devcontainer.json | jq --arg job "${1:-}" '
    .mounts += [
        "type=bind,source=/etc/ssl/certs/ca-certificates.crt,target=/run/runner-ca.pem,readonly"
    ] |
    if $job == "minikube" then
        .mounts += ["type=bind,source=/usr/local/share/ca-certificates,target=/home/vscode/.minikube/certs,readonly"]
    else . end |
    .containerEnv += {
        NODE_EXTRA_CA_CERTS: "/run/runner-ca.pem",
        SSL_CERT_FILE: "/run/runner-ca.pem",
        REQUESTS_CA_BUNDLE: "/run/runner-ca.pem"
    }
' > .devcontainer.json
