#!/usr/bin/env bash

set -eoux pipefail

# Install sshd and curl. ca-certificates verifies the authorized keys download.
apt-get update
apt-get install -y --no-install-recommends ca-certificates openssh-server curl
apt-get clean
rm -rf /var/lib/apt/lists/*
