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

1. Build the full file diff of the event, not just the commit list.
   For a push to an existing branch, diff the `before` commit against
   the `after` commit of the push event. For a pull request, diff the
   merge base of the base and head branches against the head commit.
   A commit-list API on the head commit shows only the commits the
   branch carried and can hide a file an earlier push already changed.

   ```sh
   gh api repos/marinatedconcrete/config/compare/<before>...<after> \
     --jq '.files[].filename'
   ```

2. Get the `paths:` lists of the workflow on the same commit.

   ```sh
   gh api repos/marinatedconcrete/config/contents/<workflow-path>?ref=<sha> \
     --jq '.content' | base64 -d | sed -n '/^on:/,/jobs:/p'
   ```

3. Identify the pattern that matches the event. GitHub evaluates
   `on.push.paths` and `on.pull_request.paths` before any step runs, so
   one matching file is enough to start the run.

4. For each matching file, check whether the workflow or its scripts
   use it. A match and an unused input can occur together. The Kairos
   workflow matches a `justfile` change, yet no Kairos script reads the
   `justfile`. A file the workflow does use is a real input, and a run
   it starts is not a repeat.

A run is a repeat when at least one file of the event diff matches a
`paths:` entry and no changed input is a file the workflow or its
scripts use. A changed file that matches no entry does not block the
classification. The `justfile` example in #1506 shows both facts at
once: `a04f12b` changed `justfile` and an unrelated UniFi
test. Only `justfile` matches a `paths:` entry, and no Kairos script
reads it.

## Repeat classes and fix status

Verified at `origin/main` `7a7b8f7` (2026-12-23).

| Class                                  | Trigger entry                                                                                                                                                                                                                        | Fix status                           |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| `justfile` entry                       | `.github/workflows/image-kairos-fedora.yml` lists `justfile`, which no Kairos script reads                                                                                                                                           | Open in #1506. Parked for the owner. |
| `.devcontainer/Containerfile` entry    | Same workflow lists `.devcontainer/Containerfile`, which shares no input with the Kairos image                                                                                                                                       | Open in #1506. Parked for the owner. |
| `actions/image-release-notes/**` entry | The Kairos filter matches `actions/image-release-notes/CHANGELOG.md` on release PRs. The workflow uses that action, so the entry guards a real input. The waste is the run's size: a notes-only change rebuilds and boots the image. | Open in #1506. Parked for the owner. |

Notes:

- The image workflows have no `workflow_call`-only gap for these cases. The 2026-12-23 release-wave PRs (`3fa3b5d`, `0628e3b`, `a0ddfe2`, `4a5f3f7`, `ae21818`, `ac72dad`) started no image build run, even where `actions/image-release-notes/CHANGELOG.md` changed. The wave pushes, not the PR events, started the `c7aacd6` runs.
- The lock-file merge at `c7aacd6` is not a confirmed repeat. It changed `actions/image-release-notes/package-lock.json`, which matches `actions/image-release-notes/**` in `Build Kairos-Fedora` (run 51072476108), `Build GitHub Runner CI Image` (51072476101), and `Build Devcontainer Base Image` (51072476271). All three workflows run `./actions/image-release-notes`, so a lock-file change can affect a job. The changed dependency `vscode-languageserver-types` is a transitive lock entry: the action's `package.json` lists one dependency, `dockerfile-ast` 0.7.1, and no workflow installs the action's packages. Run 51072476108 passed with only `build-container`. No step log mentions the dependency. The case stays out of the confirmed repeats until evidence shows the dependency cannot affect the jobs.
- `.github/workflows/ci.yml` runs on every push with no `paths:` filter. Open PRs #1181 and #1184 carry the change-based gating design. Do not file a duplicate for that gap.
- No workflow in this repo uses `paths:` negation or `paths-ignore` today, so a `paths:` negation for #1506 option A is untested here. GitHub evaluates the filters itself, so no Action version controls that behavior. GitHub decides each file against the `paths:` list in order, so a later positive pattern includes a file that a negation excluded. List the negation after the positive pattern it qualifies, first `images/kairos-fedora/**`, then `'!images/kairos-fedora/CHANGELOG.md'`. Follow the [GitHub path filter rules](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onpushpull_requestpull_request_targetpathspaths-ignore).

## After a fix lands

1. Confirm the entry rows are removed from the workflow `paths:` lists.
2. Open a pull request that changes only `justfile`. Confirm that no
   image build run starts. Revert the change.
3. Close #1506 only when the maintainer confirms the fix.
