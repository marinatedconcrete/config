#!/usr/bin/env bash

set -eoux pipefail

# Configure the dev user.
useradd -ms /bin/bash -u 1000 dev
mkdir -p /home/dev/.ssh
chown -R dev:dev /home/dev/.ssh
