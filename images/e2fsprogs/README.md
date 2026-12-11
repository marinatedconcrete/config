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

## Signature Verification

The release workflow signs each release image with a [Sigstore](https://www.sigstore.dev/) keyless signature.
The signature applies to the image digest, so each tag of that digest has the signature.
Releases from before the workflow signed images do not have a signature.

Use cosign 3 to verify the digest that you use:

```sh
cosign verify ghcr.io/marinatedconcrete/e2fsprogs@sha256:... \
  --certificate-identity https://github.com/marinatedconcrete/config/.github/workflows/release-package.yml@refs/heads/main \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

The command fails if the digest has no signature from this workflow on the `main` branch.

A workflow can run the same check with the [`verify-image` action](../../actions/verify-image/README.md).
Pass the digest of the image index to the action.
