# Check image workflow runs against path filters

This runbook records which image workflow runs read no changed input.
It also records the fix status of each repeat class.
Issue #1506 holds this record. Issue #1530 is closed.

A component workflow run that reads no changed input costs one
`ubuntu-26.04` runner for about 8 to 30 minutes. Re-read this table
before you file a new CI issue. Compare the new case with a row here
first. Add the evidence to the closest row. Open a new row only when
no row fits.

## How to check a run

1. Get the files of the push commit.

   ```sh
   gh api repos/marinatedconcrete/config/commits/<sha> --jq '.files[].filename'
   ```

2. Get the `paths:` lists of the workflow on the same commit.

   ```sh
   gh api repos/marinatedconcrete/config/contents/<workflow-path>?ref=<sha> \
     --jq '.content' | base64 -d | sed -n '/^on:/,/jobs:/p'
   ```

3. Compare. A run is a repeat when no changed file matches any
   entry in both `push` and `pull_request` `paths:` lists. Then the
   run reads no Kairos, image, or action input.

## Repeat classes and fix status

Verified at `origin/main` `7a7b8f7` (2026-12-23).

| Class | Trigger entry | Fix status |
| --- | --- | --- |
| `justfile` entry | `.github/workflows/image-kairos-fedora.yml` lists `justfile`, which no Kairos script reads | Open in #1506. Parked for the owner. |
| `.devcontainer/Containerfile` entry | Same workflow lists `.devcontainer/Containerfile`, which shares no input with the Kairos image | Open in #1506. Parked for the owner. |
| `actions/image-release-notes/**` entry | The Kairos filter matches `actions/image-release-notes/CHANGELOG.md` on release PRs, which change no image input | Open in #1506. Parked for the owner. |
| Release Please wave at `c7aacd6` | A lock-file-only merge started `Build Kairos-Fedora` (run 51072476108, 11 min), `Build GitHub Runner CI Image` (5 min), and `Build Devcontainer Base Image` (30 min). No image, workflow, or release-notes action file changed. | Same #1506 filter cause. The lock-file push is a new repeat instance of the entry classes. |

Notes:

- The image workflows have no `workflow_call`-only gap for these cases. The 2026-12-23 release-wave PRs (`3fa3b5d`, `0628e3b`, `a0ddfe2`, `4a5f3f7`, `ae21818`, `ac72dad`) started no image build run, even where `actions/image-release-notes/CHANGELOG.md` changed. The wave pushes, not the PR events, started the `c7aacd6` runs.
- `.github/workflows/ci.yml` runs on every push with no `paths:` filter. Open PRs #1181 and #1184 carry the change-based gating design. Do not file a duplicate for that gap.
- Do not recommend a `paths:` negation for `#1506` option A without first checking the Action version in use. Path-filter negation needs the workflow-parsing Action at v4 or newer. Confirm the version in each workflow `uses:` line first.

## After a fix lands

1. Confirm the entry rows are removed from the workflow `paths:` lists.
2. Open a pull request that changes only `justfile`. Confirm that no
   image build run starts. Revert the change.
3. Close #1506 only when the maintainer confirms the fix.
