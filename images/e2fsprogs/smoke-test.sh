#!/bin/sh
# Usage: smoke-test.sh <image>
set -eu

docker run --rm --entrypoint /bin/sh "$1" -ec '
  command -v mkfs.ext4
  truncate -s 1G /tmp/disk.img
  mkfs.ext4 -q -F -O ^has_journal /tmp/disk.img
  features=$(dumpe2fs -h /tmp/disk.img 2>/dev/null | grep "^Filesystem features:")
  echo "$features"
  echo "$features" | grep -q extent
  ! echo "$features" | grep -q has_journal || exit 1
'
