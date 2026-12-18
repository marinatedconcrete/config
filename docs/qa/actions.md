# QA for GitHub Actions

This page tells a reviewer what a good change to `actions/` looks like.
It also lists the checks that run automatically and the checks that do not.
A reviewer can be a person or an agent.

## Scope

The `actions/` directory holds the composite GitHub Actions that this repository publishes.
The directory has two actions: `actions/image-release-notes` and `actions/verify-image`.

- `actions/image-release-notes/action.yml` generates the release notes and the SBOM for a container image.
- `actions/image-release-notes/publish/action.yml` adds the notes to a release and attaches the SBOM.
- `actions/image-release-notes/release-notes.sh`, `actions/image-release-notes/previous-sbom.sh`, and `actions/image-release-notes/publish/publish.sh` do the work.
- `actions/image-release-notes/image-references.mjs` reads a Containerfile.
  `actions/image-release-notes/image-references.test.mjs` tests it.
- `actions/image-release-notes/release-notes.test.mjs` and `publish.test.mjs` run `release-notes.sh` and `publish/publish.sh` with stub commands and fixed files.
- `actions/image-release-notes/previous-sbom.test.mjs` runs `previous-sbom.sh` with a stub `gh` command.
  The test selects the previous release, skips drafts and other tags, and downloads the SBOM.
- `actions/image-release-notes/components-scripts.test.mjs` runs each `images/*/release-notes-components.sh` script with fake tool commands.
  The test shows the rows that each script prints.
- `actions/image-release-notes/readme-tables.test.mjs` compares the README tables with `action.yml` and `publish/action.yml`.
- `actions/image-release-notes/action-wiring.test.mjs` reads `action.yml` and `publish/action.yml`.
  The test checks how the scripts receive the action inputs and the tag from the previous release step.
  It does not run a step.
- `actions/image-release-notes/renovate-manager.test.mjs` applies the regex manager in `renovate.json` to `release-notes.sh`.
- `actions/image-release-notes/README.md` documents the inputs, the outputs, and the behavior.

Other repositories can use the action by tag.
This repository uses it as `./actions/image-release-notes` in the image workflows.
Only one image workflow uses the `publish` action.
Release Please releases the action as the package `image-release-notes`.
See [Release tooling](release-tooling.md).

The `actions/verify-image` action verifies the Sigstore signature of an image that this repository publishes.

- `actions/verify-image/action.yml` runs `verify.sh`.
- `actions/verify-image/verify.sh` checks the image reference, downloads a pinned cosign binary, checks its digest, and runs `cosign verify`.
- `actions/verify-image/signed-images.txt` lists each signed image and the workflow that signs it.
- `actions/verify-image/verify.test.mjs` runs `verify.sh` with stub commands and compares the table with the workflows.
- `actions/verify-image/action-yaml.test.mjs` checks the input contract and the pinned image digests.
  It reads `action.yml` and `.github/workflows/verify-image.yml` and does not run the action.
- `actions/verify-image/renovate-manager.test.mjs` applies the regex manager in `renovate.json` to `verify.sh`.
- `.github/workflows/verify-image.yml` runs the action on real images in a pull request.
- `actions/verify-image/README.md` documents the input and shows the use on GitHub and on Forgejo.

Release Please releases this action as the package `verify-image`.

The images that call the action and the Kustomize components are out of scope for this page.

## Review checklist

Apply each item to the diff.

### Language and format

- Prose follows [AGENTS.md](../../AGENTS.md).
  This applies to `README.md`, to comments in scripts and in `action.yml`, and to input descriptions.
- A change to an input or an output updates `action.yml` and the `Inputs` or `Outputs` table in `README.md` in the same commit.
  The description text must be the same in both files.
- The `just format` command changes nothing.
- Past entries in `CHANGELOG.md` stay unchanged.
  Release Please writes this file.

### Security posture

- The `Image Release Notes` action in `actions/image-release-notes/action.yml` needs only `contents: read`.
  Three image workflows call it from jobs that also have `packages: write`.
  Treat a change to the action as a change that runs with that write access.
  A change must not add a permission requirement for this action.
- The `publish` action must run no code from the image.
  The comment in `publish/action.yml` states this rule.
  `publish.sh` must only read the two output files and call the GitHub API.
- Do not add a step that runs the image, or a script from the image, in a job that has write access.
- A workflow expression, such as `${{ inputs.component }}`, must not appear inside a `run:` script.
  Pass the value through `env:`, as the current steps do.
- Each external action in `action.yml` uses a full commit SHA with a version comment.
  The `actions/upload-artifact` step is an example. GitHub publishes this action.
- Tool images in `release-notes.sh` use a tag and a `sha256` digest.
  The `SYFT_IMAGE` and `CYCLONEDX_IMAGE` variables are examples.
  Each variable has a `# renovate: datasource=docker depName=...` comment on the line above it.

### Behavior

- The scripts keep `set -euo pipefail`.
  They report an error with a message and a nonzero exit.
- A failed run must not leave a stale file that a later step reads as new.
  Pull request #893 found this defect in `previous-sbom.sh`.
- The selection of the previous release compares versions as numbers.
  It must not compare dates or strings.
  It skips drafts and tags that are not `X.Y.Z`.
  It selects the highest version below `current-tag` when the caller supplies a tag.
- Name parsing in `release-notes.sh` must handle a registry with a port and a reference with a digest.
- A new Containerfile rule has a test in `image-references.test.mjs`.
  Existing tests show the style: one `test(...)` for each rule, with a name that states the behavior.
- A new behavior of the scripts is in `README.md`.
  Section `Notes Contents` lists each section of the notes.

### Versioning and commit type

- Follow [AGENTS.md](../../AGENTS.md) for the commit message and the PR title.
  Use the scope `image-release-notes`.
- A `feat` or `fix` commit in `actions/image-release-notes/` makes a release for the package.
  A change that affects only tests uses the `test` type, so that no release happens.
  Do not edit `.release-please-manifest.json` or `CHANGELOG.md` by hand.
  See [Release tooling](release-tooling.md).
- Mark a breaking change as the [pull request template](../../.github/pull_request_template.md) describes.
- A change is breaking when it does one of these things:
  - It removes or renames an input or an output.
  - It changes the default of an input.
  - It changes the contents of an output, the notes, or the SBOM artifact in a way that breaks a caller that reads them.
- Check that the commit type matches the effect on callers, also for a tool image update.

### Renovate behavior

- A change to the script paths or to the `# renovate:` comment format must still match the regex manager for `^actions/.*\.sh$` in `renovate.json`.
  Otherwise Renovate stops sending updates for the tool images.
- Read a minor update of a tool image before you merge it, because it can change the SBOM.
  See [Renovate presets](renovate-presets.md) for the auto-merge rules.
- The `package.json` file keeps `dockerfile-ast` at an exact version.
  The `release-please-validate` recipe installs it with `npm ci --ignore-scripts`.

## Automated validation coverage

| What is validated                         | How to run                                                       | What it proves                                                                                                                                                                                                                                                                                                                                           | What it does not prove                                                                       |
| ----------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Coverage gate for the action tests        | `just coverage-gate`                                             | All tests in `actions/image-release-notes` run in CI on each push. The line, branch, and function coverage of `image-references.mjs` must meet the minimums in `.coverage-thresholds.json`. The gate also measures the line coverage of the shell scripts of the action. See [release tooling](release-tooling.md#automated-validation-coverage).        | That the tests are correct. A threshold is a floor, not a goal.                              |
| Image reference parsing                   | `npm test --prefix actions/image-release-notes`                  | The action reads a Containerfile correctly: stages, `ARG` values, `--from`, and `target`.                                                                                                                                                                                                                                                                | The image reference tests do not test the shell scripts. The next two rows give those tests. |
| `release-notes.test.mjs` with stubs       | `npm test --prefix actions/image-release-notes`                  | With a stub `docker` command and fixed SBOM files, the script writes the component table, the change table, and the notes of an image with no `dnf`.                                                                                                                                                                                                     | That Syft, `dnf`, or the CycloneDX CLI write the output that the stubs print.                |
| `publish.test.mjs` with a stub `gh`       | `npm test --prefix actions/image-release-notes`                  | A second run with the same tag gives the same release body and one SBOM asset. On a published immutable release with the same SBOM, the script keeps the SBOM and writes the notes. If the SBOM is not there, is different, or has no digest, the script stops and does not change the release.                                                          | That the real GitHub CLI and API accept the same calls.                                      |
| `previous-sbom.test.mjs` with a stub `gh` | `npm test --prefix actions/image-release-notes`                  | The script selects the highest release below the current tag, skips drafts, ignores tags of other components or a non-semver form, and downloads the SBOM of that release. The first release gives an empty tag and downloads nothing. A previous release with no SBOM asset leaves no file. A failed download or a broken asset query stops the script. | That the real GitHub CLI and API accept the same calls.                                      |
| README tables                             | `npm test --prefix actions/image-release-notes`                  | Each input in `action.yml` and `publish/action.yml` has the same name, requirement, default, and description in the README tables. Each output in `action.yml` has the same name and description. The test does not read outputs in `publish/action.yml`, which has none now.                                                                            | The prose of the README outside the tables.                                                  |
| Script and table of verify-image          | `npm test --prefix actions/verify-image`                         | The script rejects a reference with no digest, another owner, or an unknown name before it downloads anything. It builds the `cosign verify` command with the identity from the table. It rejects a cosign download with a wrong digest. The table matches the workflows that sign images.                                                               | That a real cosign accepts a real signature. The next row shows this.                        |
| Verify-image on real images               | Open a PR that changes `actions/verify-image/**`.                | The action passes for a signed `kairos-fedora` image and a signed `devcontainer-base` image. It fails for an unsigned `devcontainer-base` digest.                                                                                                                                                                                                        | Images that the job does not name. The check runs only when the path filter matches.         |
| Shell scripts                             | `just shellcheck-lint`                                           | The scripts have no ShellCheck findings.                                                                                                                                                                                                                                                                                                                 | ShellCheck does not find logic errors.                                                       |
| Action inputs in the workflows            | `just actionlint-lint`                                           | Each workflow step that uses the action gives all required inputs and only the inputs that `action.yml` defines.                                                                                                                                                                                                                                         | The action runs correctly with these inputs.                                                 |
| Formatting                                | `just check-format`                                              | Prettier accepts the files.                                                                                                                                                                                                                                                                                                                              | ASD-STE100 wording.                                                                          |
| Release readiness                         | `just release-please-validate actions/image-release-notes`       | The commit that Release Please selects passes ShellCheck and the unit tests.                                                                                                                                                                                                                                                                             | A merge is safe. This check runs after the merge.                                            |
| Renovate configuration                    | `just renovate-lint`                                             | `renovate.json` is valid. Each regex custom manager matches a file.                                                                                                                                                                                                                                                                                      | That Renovate sends the updates.                                                             |
| Renovate regex manager                    | `npm test --prefix actions/image-release-notes`                  | The `managerFilePatterns` and `matchStrings` in `renovate.json` find the `SYFT_IMAGE` and `CYCLONEDX_IMAGE` lines in `release-notes.sh`.                                                                                                                                                                                                                 | That Renovate behaves the same. The test uses the JavaScript regex engine.                   |
| The action on a real image                | Manual. Open a PR that changes `actions/image-release-notes/**`. | The action runs end to end on a real image: Syft, the notes, and the artifact upload.                                                                                                                                                                                                                                                                    | The contents of the notes. The check runs only when the path filter matches.                 |

Behavior that no job covers:

- No test checks the output of the real Syft, `dnf`, CycloneDX CLI, or GitHub CLI.
  The tests of `release-notes.sh` and `publish.sh` use stubs.
  The image workflows run `action.yml` on a real image, but they do not check the notes.
- No test in `actions/image-release-notes` runs the steps of `action.yml` or `publish/action.yml`.
  `action-wiring.test.mjs` checks how the scripts receive the action inputs and the previous release tag. It runs no step.
  Only a release of `devcontainer-base` runs `publish/action.yml`.
- No test runs the `publish` action against a draft release.
- No test checks that `.github/workflows/image-devcontainer-base.yml` creates a draft and publishes it after the `publish` action.

## Manual QA

Do these checks when automation cannot decide.

1. Run the unit tests.

   ```sh
   npm ci --prefix actions/image-release-notes --ignore-scripts
   npm test --prefix actions/image-release-notes
   ```

2. Run ShellCheck on the scripts.

   ```sh
   just shellcheck-lint
   ```

3. Generate the notes for a small image.
   This needs a Docker daemon.
   It pulls the pinned Syft image.

   ```sh
   just release-notes qa-smoke alpine:latest
   ```

   Read `build/release/qa-smoke-notes.md`.
   It must have the `Image Components` table.
   Delete `build/release` after the check.

4. If you change the Containerfile handling, run a real Containerfile.

   ```sh
   just release-notes-devcontainer-base <image>
   ```

   The table must show the base image row first.
   It must show one row for each `COPY --from` image.

5. If you change the change table, supply the SBOM of an earlier release as the `previous` argument of `just release-notes`.
   Check one added package, one removed package, and one changed package.
6. If you change `previous-sbom.sh` or `publish/publish.sh`, test with a repository that has draft and published releases.
   Use a scratch repository or a fork, and set `GH_REPO` to it.
   Never run the script against `marinatedconcrete/config`.
   The script runs `gh release upload --clobber` and `gh release edit` on the repository that `gh` selects.
   Run the script again with the same tag.
   The release body must hold one notes section and one SBOM asset.
   Publish the release.
   Run the script again with the same tag.
   On a repository with immutable releases, the run must write the notes and keep the SBOM.
7. If you change `action.yml`, open a PR that matches a path filter of an image workflow.
   Read the job summary and the uploaded artifact in that run.

## Known gaps

- Make the image workflows assert the notes, not only create them.
