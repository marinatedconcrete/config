#!/bin/sh

set -e

# A nested kubelet needs `/dev/kmsg` to start.  A Kata guest can have no
# `/dev/kmsg`, so create it when it is missing.
if [ ! -e /dev/kmsg ]; then
  mknod /dev/kmsg c 1 11 || true
fi

# OverlayFS cannot use virtiofs as its upper layer.  In a Kata guest,
# `/var/lib/docker` is on virtiofs, so mount a loop file there.
# See https://github.com/kata-containers/kata-containers/blob/main/docs/how-to/how-to-run-docker-with-kata.md
if [ "$(df -PT /var/lib/docker | awk 'NR==2 {print $2}')" = virtiofs ];
then
  truncate -s 40G /mnt/scratch/dind-disk.img
  mkfs.ext4 -F /mnt/scratch/dind-disk.img
  mkdir -p /var/lib/docker
  mount -o loop /mnt/scratch/dind-disk.img /var/lib/docker
fi

exec /usr/local/bin/dockerd-entrypoint.sh
