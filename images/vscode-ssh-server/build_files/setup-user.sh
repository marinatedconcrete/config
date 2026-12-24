#!/usr/bin/env bash

set -eux

# Configure the dev user.
useradd -ms /bin/bash -u 1000 dev
mkdir -p /home/dev/.ssh
chown -R dev:dev /home/dev/.ssh
