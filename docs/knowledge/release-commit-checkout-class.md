---
title: A release commit and its release pull request test the whole CI matrix on one path edit
type: reference
layer: project
state: draft
tags:
  [repo:marinatedconcrete/config, release-please, ci, forgejo-runner-operator]
source: marinatedconcrete/config#1601, runs 52070538736 and 52070540463 (2026-12-27)
scope:
  paths: [docs/knowledge/**]
  labels: [area/docs]
  lanes: []
---

The `Run checks` workflow has one push trigger with no filters. Each push starts a build, one format check, nineteen component tests, and the lint job. This is the widest check in the repository. The image workflows list changed paths, and `Run checks` lists none.

A release commit triggers this workflow. The `formwork-remover` App pushes each release commit to the Release Please branch of its package. The run tests the whole matrix on the tree at that commit. The commit usually changes one manifest or one CHANGELOG file. None of the matrix entries depend on it.

## Evidence

On 2026-12-27, two release commits ran the full matrix with a two-file diff each:

- Commit `0a395d3` (`chore(main): release vscode-ssh-server 0.2.0`) changes `.release-please-manifest.json` and `images/vscode-ssh-server/CHANGELOG.md`. The run fails `kustomization-test (forgejo-runner-operator)` after 1m15s and cancels the other shards.
- Commit `841d633` (`chore(main): release kustomize-unifi-network-application 2.0.3`) changes the same two file types for Unifi. The run fails the same shard after 1m0s and cancels the others.

Neither commit edits a file under `kustomization/`. The failure is not a change in these commits. Both jobs failed while loading cert-manager v1.21.3 CRD resources from `raw.githubusercontent.com`. The first job names `cert-manager.io_clusterissuers.yaml`. The second job names `cert-manager.io_certificaterequests.yaml`. Both URLs are pinned in `kustomization/tests/forgejo-runner-operator/kustomization.yml`. Issue #1601 records the same check failing on release pull requests. The 404 during the Git fallback does not establish why the load failed. The underlying cause stays open.

The shared forgejo-runner-operator Renovate group (`renovate.json`) updates the operator image, the connection-manager image, and both CRD references in one pull request. One upstream version therefore moves three files under `kustomization/` at the same time. A red `kustomization-test (forgejo-runner-operator)` shard on any commit that carries one of these updates is therefore not evidence about the commit that ran the check.

## What this means for a red run

Read the changed paths of the commit before you read a red shard on a release commit. A release commit changes no component file. Then read the failing URL in the job log before you select a repair. A failed remote resource can come from the pinned URL, the host behind it, or a transient fetch error. The fix belongs in one repair on the base, not in the release commit.

A remote-resource failure also fails each open release pull request that carries the resource. This inflates the open pull request count with red checks. The count is not a flow problem. See [pull-request-states-are-not-flow-problems.md](pull-request-states-are-not-flow-problems.md).

## What this entry does not do

It does not propose a change to the push trigger. Open pull requests #1181 and #1184 carry path filtering and concurrency changes for `Run checks`, and issue #1075 tracks the approved direction for this area. A maintainer decision covers that change. This entry records the observed cost class only.
