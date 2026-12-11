# Marinated Concrete's Buildah Action Runner Image

This image extends the upstream `quay.io/containers/buildah` image with the tools needed
for a minimal buildah environment in CI: `jq`, `curl`, and Node.js, for jobs that build
containers with `buildah` and also need common scripting tools.

The base is pinned to a full version tag with the `-immutable` suffix and a digest.
According to the [upstream retention policy](https://github.com/podman-container-tools/image_build#overview),
these tags use the same source as the stable images, are never overwritten, and
are only removed for an extreme security problem. This avoids relying on digests
of the daily rebuilt stable tags, which can disappear.

Renovate's Docker versioning preserves the `-immutable` suffix when updating the
base version. The pinned base does not receive daily security rebuilds; those
updates require moving to a newer base. We install the additional tools without
running `dnf upgrade`.

We publish semantically-versioned releases via release-please.

## Signature Verification

The release workflow signs each release image with a [Sigstore](https://www.sigstore.dev/) keyless signature.
The signature applies to the image digest, so each tag of that digest has the signature.
Releases from before the workflow signed images do not have a signature.

Use cosign 3 to verify the digest that you use:

```sh
cosign verify ghcr.io/marinatedconcrete/buildah-action-runner@sha256:... \
  --certificate-identity https://github.com/marinatedconcrete/config/.github/workflows/release-package.yml@refs/heads/main \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

The command fails if the digest has no signature from this workflow on the `main` branch.

A workflow can run the same check with the [`verify-image` action](../../actions/verify-image/README.md).
Pass the digest of the image index to the action.
