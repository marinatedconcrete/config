# Marinated Concrete GitHub Runner CI Image

Use this image for GitHub Actions job containers on ARC `kubernetes-novolume` runners.

The image uses `ghcr.io/marinatedconcrete/devcontainer-base` as its base.
It includes standard shell tools, system tools, and Homebrew.
The container runs as `runner` with UID/GID `1001:1001`.
These IDs match the ownership of the ARC runner workspace.
The `runner` user can write to its home directory, `/home/runner`.

Select language runtimes and tools for each CI image or workflow that uses this base image.
Examples include Node.js, Python, the GitHub CLI, Kubernetes tools, and container linters.
Workflows can use `brew` to install more packages when a job runs.

## Releases

Each release has image release notes and a CycloneDX SBOM.
The notes list the components, the requested packages, and the package changes since the previous release.

## Signature Verification

The release workflow signs each release image with a [Sigstore](https://www.sigstore.dev/) keyless signature.
The signature applies to the image digest, so each tag of that digest has the signature.
Releases from before the workflow signed images do not have a signature.

Use cosign 3 to verify the digest that you use:

```sh
cosign verify ghcr.io/marinatedconcrete/github-runner-ci@sha256:... \
  --certificate-identity https://github.com/marinatedconcrete/config/.github/workflows/release-package.yml@refs/heads/main \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

The command fails if the digest has no signature from this workflow on the `main` branch.

A workflow can run the same check with the [`verify-image` action](../../actions/verify-image/README.md).
Pass the digest of the image index to the action.
