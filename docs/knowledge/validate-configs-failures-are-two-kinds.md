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
The exit code does not show the cause. Each failure has one of two kinds.

## Kind 1: the run environment

The failure has no cause in the commit diff. The same head passes in a second
`Run checks` run, or after a re-run. Issue #1613 tracks this kind.

Examples:

- Run 52479807701 on head `867a4696` fails `lint` and one shard. Run 52480373075
  on the same head passes all 22 jobs 4 minutes later. The diff changes only
  `scripts/` and `kustomization/` Node files.
- Run 52479732652 on head `1ab62fdd` fails `lint` and one shard. This head is
  the parent of `867a4696`.
- Run 52219638298 on head `bbd94d3a` fails `lint`. The head changes only three
  generated kube-vip manifests. The next head passes.

## Kind 2: the branch content

The branch diff makes the failure real. `check-format` and the step tests show
this kind. Issue #1601 tracks one recurring shard of this kind.

Examples:

- Run 52251267441 on head `5c12b308` fails `check-format`. Prettier warns on
  `docs/qa/kustomization-components.md`. The next head `ad1eca62` fixes the file
  and passes.
- Run 52048022939 on head `3c70421` fails `check-format` because a path policy
  rule is missing.
- The `forgejo-runner-operator` shard fails `Validate configs` in 7 runs from
  2026-12-27 to 2026-12-29. Five of these runs also fail `check-format` on the
  same head. Issue #1601 tracks the shard.

## What to do with a red Validate configs step

1. Look at the annotation. Record the exit code and the job name.
2. Read the files that the head changes. Decide whether the diff can make the
   failed check fail. Run the matching check on the branch when the diff touches
   it: `just check-format` for `check-format`, `just lint` for `lint`.
3. If the diff has no cause, treat the failure as kind 1. Re-run the run. A pass
   on the re-run confirms kind 1. Do not chase a code fix.
4. If the diff has a cause, fix the branch content. Do not re-run to hide it.

Do not re-run a red run more than once. A repeat failure on the same head with
no diff cause is evidence for #1613, and a maintainer triages that issue.

## Why the two kinds look alike

Both kinds show the same step and the same annotation shape. Kind 1 comes from
the container start or the exec inside it, and the commit content plays no part.
Kind 2 comes from the branch itself, and a re-run fails again. The re-run result
is the cheapest way to tell the kinds apart.
