---
title: A Validate configs failure has two kinds
type: howto
layer: project
state: draft
tags: [repo:marinatedconcrete/config, ci, flaky-test]
source: docs/knowledge/
scope:
  paths: [docs/knowledge/**]
  labels: [area/docs, area/ci]
  lanes: []
---

# A Validate configs failure has two kinds

The `Validate configs` step in `.github/workflows/ci.yml` runs `devcontainers/ci`.
The step starts a container from `ghcr.io/marinatedconcrete/config-devcontainer`.
Both the `kustomization-test` matrix jobs and the `lint` job use this step.
When the step fails, the annotation shows `Dev container exec failed` with an exit code.
The exit code does not show the cause. Read the job log and find the cause before
you sort the failure. The log can also show an unknown cause.

## Kind 1: the run environment

The failure has no cause in the commit diff, and the log shows an environment
failure. The same head passes in a second `Run checks` run, or after a re-run.
A successful retry proves the failure is intermittent. It does not prove the
cause: a timing error in the branch can also pass on retry. Issue #1613 tracks
this kind.

Examples:

- Run 52479807701 on head `867a4696` fails `lint` and one shard. Run 52480373075
  on the same head passes all jobs 4 minutes later. The diff changes only
  `scripts/` and `kustomization/` Node files.
- Run 52479732652 on head `1ab62fdd` fails `lint` and one shard. This head is
  the parent of `867a4696`. No second run on this head confirms the kind yet.
- Run 52219638298 on head `bbd94d3a` fails `lint`. The head changes only three
  generated kube-vip manifests. The next head `ab4e4a66` passes.

## Kind 2: the branch content

The branch diff makes the failure real, and the job log shows the cause.
Issue #1601 tracks one recurring shard that often fails in this window. Check
the shard log before you sort a shard failure into this kind. A shard failure
with no cause in the log is kind 1 or unknown.

Examples:

- Run 52251267441 on head `5c12b308` fails `check-format` on a Prettier warning
  for `docs/qa/kustomization-components.md`. The next head `ad1eca62` fixes the
  file and passes. The same run also fails the `forgejo-runner-operator` shard
  on a Git 404 error while Kustomize fetches the cert-manager CertificateRequest
  CRD. The diff has no cause for that fetch. Keep the two failures separate.
  The 404 is a kind 1 or unknown candidate, not a branch-content cause.
- Run 52048022939 on head `3c70421` fails `check-format`, and the same run
  cancels the shards. Check the run before you sort a failure: one run can hold
  both kinds and cancelled jobs at the same time. The path policy check runs
  under `just lint`, not under `just check-format`, so a path policy rule is
  not the cause. The same head passes `lint`. Compare the head with its merge
  base to read the full branch diff, not the last commit alone. The last
  commit touches only `justfile-modules` files and `.github/policies/paths.json`,
  but the branch also touches the root `README.md`, the release plan files,
  and `justfile`. The log names the file, but the diff gives no clear cause.

## Unknown cause

The job log is gone or expired, or the log shows no cause in the diff or in the
branch. Do not sort this failure into kind 1 or kind 2. Say the cause is unknown.
Do not chase a code fix and do not file the failure as #1613 without evidence.

## What to do with a red Validate configs step

1. Look at the annotation. Record the exit code and the job name.
2. Read the job log first. Find the failing command and the error line. Read the
   files that the head changes. Decide whether the diff can make the failed check
   fail. Run the matching check on the branch when the diff touches it:
   `just check-format` for `check-format`, `just lint` for `lint`.
3. If the diff has a cause and the log or the check shows it, fix the branch
   content. Do not re-run to hide it.
4. If the diff has no cause, the log must still show an environment failure for
   kind 1: a container start or exec error with no branch link. Only then re-run
   the run. A pass on the re-run confirms the failure is intermittent. It does
   not name the cause.
5. If the log is unavailable, or the log and the diff show no cause, record the
   cause as unknown. Do not assign kind 1 or kind 2 on the re-run result alone.

Do not re-run a red run more than once. A repeat failure on the same head with
no diff cause is evidence for #1613, and a maintainer triages that issue.

## Why the two kinds look alike

Both kinds show the same step and the same annotation shape. Kind 1 comes from
the container start or the exec inside it, and the commit content plays no part.
Kind 2 comes from the branch itself. A re-run can pass even on a branch cause:
a timing error in the branch can also pass on the second run. The job log is
the first test. The re-run result is the second test. When both leave the cause
open, keep the cause unknown.
