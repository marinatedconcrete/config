# Marinated Concrete e2fsprogs Image

This image contains the `e2fsprogs` tools, such as `mkfs.ext4`.
It also has `e2fsprogs-extra`, which provides `tune2fs` and `dumpe2fs`.
It uses Alpine Linux as its base.
Use it where another image has no `e2fsprogs`.
For example, `docker:29.10` and later have no `mkfs.ext4`.

The image runs as `root`, so it can write to a volume that `root` owns.

## Usage

The Docker worker of the `forgejo-runner` component runs `dockerd` in a Kata virtual machine.
An init container uses this image to format a sparse loop file on the scratch volume.

```sh
truncate -s 1G /scratch/disk.img
mkfs.ext4 -F -O ^has_journal /scratch/disk.img
```

## Releases

We publish semantically-versioned releases via release-please.
