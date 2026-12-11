# Verify Image Action

This composite action verifies the keyless [Sigstore](https://www.sigstore.dev/) signature of a container image that this repository publishes.
The action fails if the image has no valid signature from the release workflow on the `main` branch.

The action holds a table of the signed images and the workflow that signs each one.
The table is in `signed-images.txt`.
The action selects the workflow from the image name.
Then it runs `cosign verify` with the identity of that workflow and the GitHub Actions OIDC issuer.

## Inputs

| Name    | Required | Default | Description                                                                                                                                   |
| ------- | -------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `image` | yes      |         | The image reference in the form `ghcr.io/marinatedconcrete/{name}[:{tag}]@sha256:{digest}`. The digest must be the digest of the image index. |

The action fails before it downloads anything if the digest is missing, if the registry or the owner is not `ghcr.io/marinatedconcrete`, or if the image name is not in the table.

## Pin the Index Digest

The signature applies to the digest that the release workflow pushed.
This digest is the digest of an image index, not the digest of the manifest for one architecture.
Use the index digest in `image`.
A digest of a manifest for one architecture has no signature, and the action fails.
The tag in the reference is only a label for the reader.
The action ignores it and checks the digest.

## Use on GitHub Actions

Pin the action to a full commit SHA.

```yaml
- uses: marinatedconcrete/config/actions/verify-image@{sha} # verify-image-{version}
  with:
    image: ghcr.io/marinatedconcrete/kairos-fedora:1.3.0@sha256:2781ec914e82f8f43668e7153caaea224a243a867d0fd3ca7074ca986e35472d
```

Replace `{sha}` with the commit of a [release](https://github.com/marinatedconcrete/config/releases?q=%22verify-image%22).

## Use on Forgejo Actions

A short `uses` name on Forgejo refers to the default actions instance of that Forgejo server, not to GitHub.
Use the full URL.

```yaml
- uses: https://github.com/marinatedconcrete/config/actions/verify-image@{sha}
  with:
    image: ghcr.io/marinatedconcrete/kairos-fedora:1.3.0@sha256:2781ec914e82f8f43668e7153caaea224a243a867d0fd3ca7074ca986e35472d
```

GitHub Actions does not accept this URL form.

## Requirements

- The runner has Linux on amd64 or arm64, `bash`, `curl`, and `sha256sum`.
- The action does not use a nested `uses` step.
  It downloads a pinned cosign 3 binary from GitHub and checks the `sha256` digest of the download before it runs the binary.
  Renovate updates the version and the digests in `verify.sh` together.
- The runner needs network access to `github.com` for the cosign download.
  The signature check needs access to `ghcr.io`, and to the Sigstore TUF and Rekor endpoints.
- The action needs no token and no permission.

## Verify by Hand

The action runs this command:

```sh
cosign verify ghcr.io/marinatedconcrete/{name}@sha256:{digest} \
  --certificate-identity https://github.com/marinatedconcrete/config/.github/workflows/{workflow}@refs/heads/main \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

The README of each image gives the `{workflow}` value for that image.

## Tests

```sh
npm ci --prefix actions/verify-image --ignore-scripts
npm test --prefix actions/verify-image
```

The tests run `verify.sh` with stub commands.
They compare `signed-images.txt` with the workflows that sign images.
The workflow `.github/workflows/verify-image.yml` runs the action on real images.
