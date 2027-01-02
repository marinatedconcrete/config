---
title: Index of the knowledge entries for marinatedconcrete/config
type: reference
layer: project
state: draft
tags: [repo:marinatedconcrete/config, index]
source: docs/knowledge/
scope:
  paths: [docs/knowledge/**]
  labels: [area/docs]
  lanes: []
---

# Knowledge entries

Each file in this directory is one knowledge entry for agents. The format is the [Hive knowledge entry format](https://github.com/hivecommons/hive/blob/v5/src/docs/knowledge-entries.md). This index has `state: draft`, so Hive does not put it in the primer.

- [breaking-change-reaches-every-touched-package.md](breaking-change-reaches-every-touched-package.md): A `!` or `BREAKING CHANGE:` in a squash commit makes a major release of each package that the commit touches. How to prevent it and how to recover.
- [component-tests-on-github-runners.md](component-tests-on-github-runners.md): Remove the host Mosquitto AppArmor profile in each job that runs component tests on a GitHub runner.
- [devcontainer-git-worktrees.md](devcontainer-git-worktrees.md): Git and the recipes that use git fail in a devcontainer that you open on a git worktree.
- [github-actions-egress-firewall-tls.md](github-actions-egress-firewall-tls.md): The native egress firewall terminates TLS. Clients cannot validate the origin certificate with their standard trust stores.
- [kcov-shell-coverage.md](kcov-shell-coverage.md): kcov drops script lines after a quoted string inside `"$(...)"`. Put a `jq` program in a `.jq` file.
- [minikube-pinned-kubernetes-version.md](minikube-pinned-kubernetes-version.md): Each `minikube start` with the pinned Kubernetes version needs `--force`.
- [pull-request-states-are-not-flow-problems.md](pull-request-states-are-not-flow-problems.md): Open release pull requests from `app/formwork-remover`, `renovate/stability-days` holds, `CHANGES_REQUESTED`, and `BLOCKED` are normal states, not flow problems.
- [release-commit-types.md](release-commit-types.md): The commit types that make a Release Please release, and when to split a pull request.
- [test-strength-review-bar.md](test-strength-review-bar.md): Reviewers reject a test that still passes when the code under test is broken.
- [validate-configs-failures-are-two-kinds.md](validate-configs-failures-are-two-kinds.md): A red `Validate configs` step is either a run-environment failure that a re-run confirms as intermittent, or a real failure in the branch content. Read the job log first, then the re-run result. When both leave the cause open, record the cause as unknown.
- [workflow-concurrency-for-writers.md](workflow-concurrency-for-writers.md): A job that writes shared state queues its runs and writes only for the head of `main`.
