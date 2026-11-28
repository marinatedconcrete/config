---
title: Some open pull request states in this repository are normal and are not flow problems
type: reference
layer: project
state: approved
tags: [repo:marinatedconcrete/config, flow, review, release-please, renovate]
source: Maintainer decision (2026-11-28), marinatedconcrete/config#1204, marinatedconcrete/config#1189
scope:
  paths: ["**"]
  labels: [agent/guide]
  lanes: [guide]
---

Exclude these states when you count defects or report a shortage of reviewers. Count each open release pull request as held work. Also count each pull request with a pending `renovate/stability-days` status as held work.

## Release pull requests stay open on purpose

The GitHub App `formwork-remover` opens the release pull requests of Release Please. To find a release pull request, use its author. `gh pr list --json author` shows `app/formwork-remover`, and the REST API shows `formwork-remover[bot]`.

The App also pushes commits to other branches. Use the author of the pull request, not the author of a commit. [Recognize a release pull request](../../skills/release-please-pr.md#recognize-a-release-pull-request) gives the other properties. The same App creates the tags and the releases of the Release Please packages. See [Tokens and secrets](../security/SECURITY-AI.md#tokens-and-secrets).

The maintainers merge a release pull request when they decide to make that release, not after each change. An open release pull request is not a flow problem, at any age. `release-please-config.json` sets `separate-pull-requests` to `true`, so each package has its own release pull request.

Do not recommend that the maintainers group, merge, or approve the release pull requests to lower the count. Do not recommend a change to `separate-pull-requests`.

## `renovate/stability-days` pending is an intended hold

Renovate sets the `renovate/stability-days` status to pending until the update is older than its `minimumReleaseAge`. A Renovate pull request with this status is not ready, and it is not stuck. After that time, Renovate sets the status to passing.

## `CHANGES_REQUESTED` waits for the author or the reviewer

A pull request with the review decision `CHANGES_REQUESTED` waits for its author or its reviewer to act next. It does not show that the repository needs more reviewers. If the author did not push after the request, the author must act next.

A new push does not remove a request for changes. On a push, the ruleset dismisses only the approvals. A change request stays active until its reviewer approves the changes, or until a person with write access dismisses the review. A review with only comments does not clear it. If two reviewers request changes, the pull request shows `CHANGES_REQUESTED` until both requests are cleared. Thus a pull request that the author already changed can show `CHANGES_REQUESTED`.

## `BLOCKED` shows a rule that is not met

GitHub shows `BLOCKED` while a pull request does not meet a rule on `main`. Examples are a missing approval from a code owner and a review thread that is not resolved. [Rules on main](../security/SECURITY-AI.md#rules-on-main) lists the rules. [CODEOWNERS](../../.github/CODEOWNERS) names two code owners, `sdwilsh` and `robarnold`. `BLOCKED` alone is not a defect.
