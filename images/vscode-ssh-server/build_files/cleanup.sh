#!/usr/bin/env bash

set -eux

# Remove the generated host keys. Each container generates its own key at
# startup and stores it in the /config volume.
rm -f /etc/ssh/ssh_host_*
